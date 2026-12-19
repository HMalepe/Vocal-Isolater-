# Phase 5 — Deploy the worker to Modal

- `modal_app.py`: image with ffmpeg + deps; `modal.Volume` for model cache (pre-download all registry models in a `setup` function so cold starts don't fetch); `process_job` on A10G, timeout 900s, retries=1 for infra errors only.
- HTTP endpoint (`@modal.fastapi_endpoint`, POST) verifying `x-signature` HMAC-SHA256 with `WORKER_SECRET`; it spawns `process_job.spawn(job_id)` and returns 202 with call id (store `modal_call_id` on job for cancel).
- `process_job`: load job row (service role) → download input from Storage → run_pipeline with progress callback that updates `jobs.status/stage_progress` (throttled to 1 write/sec) → upload stems + peaks → insert stems rows → set bpm/key → `done`. On any error: `failed` + error_code + call `refund_job`.
- Structured JSON logging with job_id. Sentry SDK.
- Cancel endpoint that calls `modal.FunctionCall.from_id(...).cancel()`.

**Done when:** `modal deploy` succeeds; a script `scripts/smoke_job.py` creates a job row for a test file and I watch it reach `done` with stems in Storage. Report cold vs warm timings.
