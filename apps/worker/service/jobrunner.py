"""Executes one job: reads meta, runs the pipeline, writes status + results. Modal-free."""

import json
import logging
import shutil
import time
from collections.abc import Callable
from pathlib import Path

from pipeline.errors import PipelineError
from pipeline.options import JobOptions
from pipeline.run import run_pipeline

from .store import JobStore, StatusBackend

log = logging.getLogger("stemcraft.job")


class ThrottledStatus:
    """Writes status at most once per second (terminal states always go through)."""

    def __init__(self, backend: StatusBackend, job_id: str, extra: dict, clock: Callable[[], float] = time.monotonic):
        self.backend, self.job_id, self.extra, self.clock = backend, job_id, extra, clock
        self._last = -1e9

    def __call__(self, status: str, progress: int) -> None:
        if status == "done":
            # The pipeline finishing is not the job finishing: stems and results are saved after it
            # returns, and only run_job may publish "done" (otherwise a poll sees done with no stems).
            status, progress = "encoding", min(progress, 99)
        terminal = status in ("failed", "canceled")
        if not terminal and self.clock() - self._last < 1.0:
            return
        self._last = self.clock()
        self.backend.set(self.job_id, {**self.extra, "status": status, "progress": progress, "updated_at": time.time()})


def run_job(
    store: JobStore,
    status: StatusBackend,
    job_id: str,
    commit: Callable[[], None] = lambda: None,
    pipeline_fn=run_pipeline,
    extra_meta: dict | None = None,
) -> None:
    meta = store.read_meta(job_id)
    meta.update(extra_meta or {})  # e.g. which device (GPU/CPU) ran the job
    call_id = (status.get(job_id) or {}).get("call_id")
    extra = {"call_id": call_id} if call_id else {}
    report = ThrottledStatus(status, job_id, extra)
    job_dir = store.dir(job_id)
    work = job_dir / "work"
    t0 = time.time()
    meta.update(status="downloading", started_at=t0)
    store.write_meta(job_id, meta)
    try:
        result = pipeline_fn(job_dir / meta["input"], work, JobOptions(**meta["options"]), report, job_id)
        out = job_dir / "out"
        if out.exists():
            shutil.rmtree(out)
        shutil.copytree(work / "out", out)
        meta.update(
            status="done",
            progress=100,
            finished_at=time.time(),
            bpm=result.bpm,
            key=result.key,
            input_meta=result.input_meta,
            timings=result.timings,
            stems=[
                {"kind": s["kind"], "format": s["format"], "file": Path(s["path"]).name, "duration_s": s["duration_s"]}
                for s in result.stems
            ],
        )
        store.write_meta(job_id, meta)
        status.set(job_id, {**extra, "status": "done", "progress": 100, "updated_at": time.time()})
        log.info(json.dumps({"job_id": job_id, "event": "done", "seconds": round(time.time() - t0, 1)}))
    except PipelineError as e:
        _fail(store, status, job_id, meta, extra, e.code, e.user_message)
    except Exception as e:  # unknown crash: never leave a job stuck in "processing"
        log.exception(json.dumps({"job_id": job_id, "event": "crash"}))
        _fail(store, status, job_id, meta, extra, "UNKNOWN", f"Something went wrong ({type(e).__name__}).")
    finally:
        shutil.rmtree(work, ignore_errors=True)
        commit()


def _fail(
    store: JobStore, status: StatusBackend, job_id: str, meta: dict, extra: dict, code: str, message: str
) -> None:
    meta.update(status="failed", error_code=code, error_message=message, finished_at=time.time())
    store.write_meta(job_id, meta)
    status.set(
        job_id,
        {
            **extra,
            "status": "failed",
            "updated_at": time.time(),
            "progress": meta.get("progress", 0),
            "error_code": code,
            "error_message": message,
        },
    )
