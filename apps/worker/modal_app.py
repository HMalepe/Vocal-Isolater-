"""Modal deployment. `make deploy` → `modal deploy modal_app.py`; first run `make setup`
(`modal run modal_app.py::setup`) to pre-download models into the models volume.

Secret `stemcraft-worker` must contain WORKER_SECRET and ALLOWED_ORIGINS
(comma-separated browser origins, e.g. https://stemcraft.vercel.app).
"""

import modal

app = modal.App("stemcraft")

data_vol = modal.Volume.from_name("stemcraft-data", create_if_missing=True)
models_vol = modal.Volume.from_name("stemcraft-models", create_if_missing=True)
status_dict = modal.Dict.from_name("stemcraft-status", create_if_missing=True)
secret = modal.Secret.from_name("stemcraft-worker")

DATA = "/data"
MODELS = "/models"

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "libsndfile1")
    .pip_install(
        "audio-separator[gpu]>=0.30",
        "librosa>=0.10",
        "soundfile",
        "pyloudnorm",
        "numpy",
        "pydantic>=2.9",
        "fastapi[standard]>=0.115",
    )
    .env({"STEMCRAFT_MODEL_DIR": MODELS})
    .add_local_python_source("pipeline", "service")
)


class _DictStatus:
    """Adapts modal.Dict to the StatusBackend protocol."""

    def get(self, job_id: str):
        return status_dict.get(job_id)

    def set(self, job_id: str, value: dict) -> None:
        status_dict[job_id] = value

    def delete(self, job_id: str) -> None:
        status_dict.pop(job_id, None)


@app.function(image=image, gpu="A10G", volumes={MODELS: models_vol}, timeout=1800)
def setup() -> None:
    """Download every model in the registry so cold starts never fetch weights."""
    from audio_separator.separator import Separator

    from pipeline import models
    from pipeline.separator import MODEL_DIR

    specs = [
        models.VOCALS_2STEM,
        models.VOCALS_MEL,
        models.DEMUCS_4,
        models.DEMUCS_6,
        models.DRUMSEP,
        models.DEREVERB,
        models.DENOISE,
        models.KARAOKE,
    ]
    for spec in specs:
        print("loading", spec.filename)
        Separator(model_file_dir=MODEL_DIR, log_level=30).load_model(model_filename=spec.filename)
    models_vol.commit()


@app.function(
    image=image,
    gpu="A10G",
    timeout=900,
    # run_job catches every pipeline/application error itself, so a retry only fires on
    # infrastructure failures (preemption, OOM-kill) — never on bad input.
    retries=modal.Retries(max_retries=1, initial_delay=2.0),
    volumes={DATA: data_vol, MODELS: models_vol},
    secrets=[secret],
)
def process_job(job_id: str) -> None:
    from service.jobrunner import run_job
    from service.logging_setup import configure
    from service.store import JobStore

    configure()
    import torch

    device = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU (no GPU found!)"
    data_vol.reload()
    run_job(
        JobStore(__import__("pathlib").Path(DATA) / "jobs"),
        _DictStatus(),
        job_id,
        commit=data_vol.commit,
        extra_meta={"device": device},
    )


@app.function(image=image, volumes={DATA: data_vol}, secrets=[secret], min_containers=0)
@modal.concurrent(max_inputs=20)
@modal.asgi_app()
def web():
    import os
    from pathlib import Path

    from service.api import Deps, create_app
    from service.logging_setup import configure
    from service.store import JobStore

    configure()

    def spawn(job_id: str) -> str:
        return process_job.spawn(job_id).object_id

    def cancel(call_id: str) -> None:
        modal.FunctionCall.from_id(call_id).cancel()

    return create_app(
        Deps(
            secret=os.environ["WORKER_SECRET"],
            allowed_origins=tuple(o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()),
            store=JobStore(Path(DATA) / "jobs"),
            status=_DictStatus(),
            spawn=spawn,
            cancel=cancel,
            refresh=data_vol.reload,
            commit=data_vol.commit,
        )
    )


@app.function(image=image, volumes={DATA: data_vol}, schedule=modal.Period(days=1))
def cleanup() -> None:
    """Delete jobs older than 30 days."""
    from pathlib import Path

    from service.store import JobStore

    data_vol.reload()
    removed = JobStore(Path(DATA) / "jobs").purge_older_than()
    data_vol.commit()
    print(f"purged {len(removed)} jobs")
