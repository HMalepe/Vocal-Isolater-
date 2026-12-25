"""Run the real worker HTTP API locally with a FAKE pipeline (no GPU, no models).

Stems are made with ffmpeg filters (vocals ≈ band-passed, instrumental ≈ low-passed) so the UI,
player and API can be developed end to end. Progress ticks through the real stage names.

    WORKER_SECRET=<same as apps/web/.env.local> python scripts/local_server.py [--port 8787]
"""

import argparse
import os
import sys
import threading
import time
import uuid
from pathlib import Path

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from pipeline import audio, stages  # noqa: E402
from pipeline.options import JobOptions  # noqa: E402
from pipeline.run import PipelineResult, plan  # noqa: E402
from service.api import Deps, create_app  # noqa: E402
from service.jobrunner import run_job  # noqa: E402
from service.store import JobStore, MemoryStatus  # noqa: E402

FILTERS = {
    "vocals": "highpass=f=200,lowpass=f=5000",
    "instrumental": "lowpass=f=1500",
    "vocals_polished": "highpass=f=250,lowpass=f=5000,volume=1.2",
    "lead": "highpass=f=300,lowpass=f=4000",
    "backing": "highpass=f=200,lowpass=f=2500,volume=0.6",
    "drums": "highpass=f=2000",
    "kick": "lowpass=f=120",
    "snare": "bandpass=f=1800:width_type=h:w=1500",
    "toms": "bandpass=f=250:width_type=h:w=200",
    "hihat": "highpass=f=6000",
    "ride": "bandpass=f=4000:width_type=h:w=2500",
    "crash": "highpass=f=3000,volume=0.6",
    "bass": "lowpass=f=250",
    "other": "bandpass=f=1000:width_type=h:w=800",
    "guitar": "bandpass=f=800:width_type=h:w=600",
    "piano": "bandpass=f=1500:width_type=h:w=1000",
}


def fake_pipeline(input_path, workdir, options: JobOptions, on_progress, job_id="-"):
    stage_list = plan(options)
    ing = stages.ingest(input_path, workdir, options)
    for i, name in enumerate(stage_list[:-1]):
        for step in range(5):
            on_progress(
                {"ingest": "downloading", "separate": "separating", "polish": "polishing", "split": "splitting"}[name],
                int(100 * (i + step / 5) / len(stage_list)),
            )
            time.sleep(0.6)
    kinds = ["vocals", "instrumental"] if options.mode == "both" else [options.mode]
    if options.stems > 2:
        kinds += ["drums", "bass", "other"] + (["guitar", "piano"] if options.stems == 6 else [])
    if options.polish != "off":
        kinds.append("vocals_polished")
    if options.split_lead:
        kinds += ["lead", "backing"]
    if options.split_drums:
        kinds += ["kick", "snare", "hihat"]
    made = {"original": ing["original"]}
    (workdir / "fake").mkdir(exist_ok=True)
    for k in kinds:
        dst = workdir / "fake" / f"{k}.wav"
        audio.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(ing["normalized"]), "-af", FILTERS[k], str(dst)],
            timeout=120,
            stage="encode",
        )
        made[k] = dst
    encoded = stages.encode(made, workdir / "out")
    on_progress("done", 100)
    return PipelineResult(encoded, {"duration": 0.0}, 120.0, "A minor", {"fake": 1.0})


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8787)
    ap.add_argument("--data", type=Path, default=Path("/tmp/stemcraft-local"))
    a = ap.parse_args()
    store, status = JobStore(a.data / "jobs"), MemoryStatus()

    def spawn(job_id: str) -> str:
        threading.Thread(
            target=run_job, args=(store, status, job_id), kwargs={"pipeline_fn": fake_pipeline}, daemon=True
        ).start()
        return f"local-{uuid.uuid4().hex[:8]}"

    app = create_app(
        Deps(
            os.environ["WORKER_SECRET"],
            store,
            status,
            spawn=spawn,
            cancel=lambda _id: None,
            allowed_origins=tuple(
                os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:3100").split(",")
            ),
        )
    )
    uvicorn.run(app, host="127.0.0.1", port=a.port, log_level="warning")


if __name__ == "__main__":
    main()
