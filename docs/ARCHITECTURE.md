# Architecture — Stemcraft (personal edition)

```
Browser ──▶ Next.js (API routes, holds WORKER_SECRET) ──▶ Modal web app (GPU worker)
                                                            ├─ modal.Volume  uploads/, stems/, meta.json per job
                                                            └─ modal.Dict    live job status + progress
```

No database, no auth provider, no object-storage service.

## Services

- **apps/web:** UI + thin API routes that validate input (zod) and proxy to the worker with an `x-signature` HMAC of the body (`WORKER_SECRET`).
- **apps/worker (Modal):** FastAPI app via `@modal.asgi_app`. A10G function `process_job` (`min_containers=0`, timeout 900). Models cached on a Volume so cold starts don't re-download.

## Worker API

Every request carries `x-timestamp` (unix seconds, ±5 min) and `x-signature = hex(HMAC_SHA256(WORKER_SECRET, "{timestamp}\n{METHOD}\n{path}"))`, where `path` excludes the query string. The body is not signed so uploads can stream (see `apps/worker/service/security.py`).

| Method | Route                     | Purpose                                                                        |
| ------ | ------------------------- | ------------------------------------------------------------------------------ |
| POST   | `/jobs`                   | multipart: file + options JSON → `{jobId}`; stores input, spawns `process_job` |
| GET    | `/jobs/{id}`              | status, stage, progress, options, meta (BPM/key), stem list                    |
| POST   | `/jobs/{id}/cancel`       | terminate the Modal call, mark canceled                                        |
| GET    | `/jobs`                   | list recent jobs (library)                                                     |
| GET    | `/jobs/{id}/stems/{file}` | stream a stem / peaks JSON (Range supported)                                   |
| GET    | `/jobs/{id}/zip`          | stream ZIP of stems                                                            |
| DELETE | `/jobs/{id}`              | delete a job's files                                                           |

Next.js routes mirror these (`/api/jobs…`) and add the signature. Uploads go **browser → worker directly**: `POST /api/uploads/sign` returns the worker URL plus freshly signed headers for one `POST /jobs` (Vercel rejects bodies > 4.5 MB, so uploads can't pass through a Next route). The worker enforces the 100 MB / type / options limits and allows the web origin via CORS (`ALLOWED_ORIGINS`). Everything else (status, stems, zip, cancel, delete) is proxied by Next.js routes that sign server-side.

## Job lifecycle

`queued → downloading → separating → polishing? → splitting? → encoding → done` (or `failed` / `canceled`). Worker updates the `modal.Dict` entry per stage; the UI polls `/api/jobs/:id` every 2s. Peaks (2000 min/max pairs per stem) are precomputed so the player draws instantly.

## Data on the Volume

`/data/jobs/{job_id}/input.ext`, `/data/jobs/{job_id}/meta.json` (options, input_meta, status, timestamps, bpm, key, error), `/data/jobs/{job_id}/stems/{kind}.{wav|mp3}`, `peaks/{kind}.json`. A nightly `modal.Period` function deletes jobs older than 30 days.

## Security

- Worker endpoints reject unsigned/incorrect signatures; Next.js is the only caller.
- ffprobe + magic-byte check before processing; MIME + size limits at the route.
- Protect the deployed site with `SITE_PASSWORD` (HTTP Basic gate in `middleware.ts`) or keep it local — see PRD §3.

## Observability

Structured JSON logs with `job_id` on every line (worker + API). No third-party analytics.

## Env

Web: `MODAL_BASE_URL, WORKER_SECRET`, optional `SITE_PASSWORD`. Worker (Modal secret): `WORKER_SECRET, ALLOWED_ORIGINS`.
