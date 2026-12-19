# Stemcraft worker

Modal GPU worker. See `docs/AUDIO_PIPELINE.md`. Targets: `make test | lint | serve | deploy | eval`.

## Local development without a GPU

`WORKER_SECRET=<same as apps/web/.env.local> .venv/bin/python scripts/local_server.py` runs the real
HTTP API with a fake pipeline (ffmpeg filters instead of models), on http://127.0.0.1:8787.
Point `apps/web/.env.local` at it: `MODAL_BASE_URL=http://127.0.0.1:8787`.
