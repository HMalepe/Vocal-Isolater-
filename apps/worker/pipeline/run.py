"""Orchestrator: ingest → separate → polish? → split? → encode, with weighted progress."""

import json
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

from . import stages
from .errors import PipelineError, StageTimeout
from .options import JobOptions
from .progress import ProgressTracker

log = logging.getLogger("stemcraft.pipeline")


@dataclass
class PipelineResult:
    stems: list[dict]
    input_meta: dict
    bpm: float | None
    key: str | None
    timings: dict[str, float] = field(default_factory=dict)

    def to_json(self) -> dict:
        return {
            "stems": [{**s, "path": str(s["path"]), "peaks_path": str(s.get("peaks_path", ""))} for s in self.stems],
            "input_meta": self.input_meta,
            "bpm": self.bpm,
            "key": self.key,
            "timings": self.timings,
        }


def plan(options: JobOptions) -> list[str]:
    s = ["ingest", "separate"]
    if options.polish != "off":
        s.append("polish")
    if options.split_lead:
        s.append("split")
    if options.split_drums:
        s.append("drumsplit")
    s.append("encode")
    return s


def run_pipeline(
    input_path: Path,
    workdir: Path,
    options: JobOptions,
    on_progress: Callable[[str, int], None] = lambda status, pct: None,
    job_id: str = "-",
    budget_s: float = 840.0,
    clock: Callable[[], float] = time.monotonic,
) -> PipelineResult:
    workdir.mkdir(parents=True, exist_ok=True)
    stage_list = plan(options)
    tracker = ProgressTracker(stage_list, on_progress)
    timings: dict[str, float] = {}

    started = clock()

    def timed(name: str, fn, *a):
        if clock() - started > budget_s:  # Modal kills the function at 900s; fail cleanly before that
            raise StageTimeout(f"stopped before '{name}': over the {budget_s:.0f}s time budget", stage=name)
        tracker.begin(name)
        t0 = time.perf_counter()
        try:
            out = fn(*a)
        except PipelineError as e:
            e.stage = e.stage or name
            log.error(json.dumps({"job_id": job_id, "stage": name, "code": e.code, "error": str(e)}))
            raise
        timings[name] = round(time.perf_counter() - t0, 2)
        tracker.update(name, 1.0)
        log.info(json.dumps({"job_id": job_id, "stage": name, "seconds": timings[name]}))
        return out

    ing = timed("ingest", stages.ingest, input_path, workdir, options)
    input_meta = json.loads((workdir / "ingest" / "input_meta.json").read_text())
    sep = timed("separate", stages.separate, ing["normalized"], workdir, options)

    vocals = sep["vocals"]
    final: dict[str, Path] = {"original": ing["original"]}
    if options.polish != "off":
        vocals = timed("polish", stages.polish, vocals, workdir, options)
        final["vocals_polished"] = vocals
    want_vocals = options.mode in ("vocals", "both") or options.split_lead
    if want_vocals and options.polish == "off":
        final["vocals"] = sep["vocals"]
    elif options.polish != "off" and options.mode in ("vocals", "both"):
        final["vocals"] = sep["vocals"]  # raw vocal kept alongside the polished one for A/B
    if options.mode in ("instrumental", "both"):
        final["instrumental"] = sep["instrumental"]
    if options.split_lead:
        final.update(timed("split", stages.split_lead, vocals, workdir, options))
    if options.stems > 2:
        for k in ("drums", "bass", "other", "guitar", "piano"):
            if k in sep:
                final[k] = sep[k]
    if options.split_drums:
        final.update(timed("drumsplit", stages.split_drums, sep["drums"], workdir, options))

    analysis_src = sep.get("instrumental", ing["normalized"])
    tracker.begin("encode")
    t0 = time.perf_counter()
    metrics = stages.analyse(analysis_src)
    encoded = stages.encode(final, workdir / "out")
    timings["encode"] = round(time.perf_counter() - t0, 2)
    tracker.done()
    return PipelineResult(encoded, input_meta, metrics["bpm"], metrics["key"], timings)
