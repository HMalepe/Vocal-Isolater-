# Architecture — Stemcraft

## 1. Overview

```
Browser (Next.js on Vercel)
  │ 1. request signed upload URL         ┌──────────────────────┐
  ├──────────────────────────────────────▶ Next.js API routes    │
  │ 2. PUT file directly to Supabase      │ (auth, credits, jobs) │
  ├────────────▶ Supabase Storage         └─────────┬────────────┘
  │ 3. POST /api/jobs  ─────────────────────────────┤ 4. debit credits (DB txn)
  │                                                 │ 5. spawn Modal function (HTTP, signed)
  │                                                 ▼
  │                                      Modal GPU worker (Python)
  │                                       - download input
  │                                       - run pipeline stages
  │                                       - upload stems → Storage
  │                                       - update job row per stage
  │ 6. Realtime subscription on jobs row ◀── Supabase Postgres
  └ 7. Player streams signed URLs for stems
```

## 2. Services

- **apps/web (Vercel):** UI, API routes for auth-gated ops (create job, checkout, webhooks). Never runs ML.
- **apps/worker (Modal):** `@app.function(gpu="A10G", timeout=900)` `process_job(job_id)`. Exposed via `@modal.fastapi_endpoint` (POST, HMAC-signed with `WORKER_SECRET`). Models cached in a `modal.Volume` so cold starts don't redownload. `min_containers=0` for cost; Pro queue uses a separate function with `min_containers=1` at launch traffic.
- **Supabase:** Postgres (RLS), Auth, Storage (`uploads` private, `stems` private), Realtime on `jobs`.

## 3. Data model (Postgres)

```sql
profiles(id uuid pk = auth.users.id, display_name text, plan text default 'free',
         credits int default 3, monthly_quota_reset_at timestamptz, created_at)

jobs(id uuid pk, user_id uuid fk, status text check in
     ('queued','downloading','separating','polishing','splitting','encoding','done','failed','canceled'),
     stage_progress int 0-100, options jsonb,  -- {mode, polish, split_lead, stems:2|4|6, quality}
     input_path text, input_meta jsonb,        -- duration, sample_rate, format, size
     error_code text, error_message text, credits_charged int,
     bpm numeric, musical_key text,
     created_at, started_at, finished_at, expires_at)

stems(id uuid pk, job_id fk, kind text  -- original|vocals|vocals_polished|instrumental|lead|backing|drums|bass|other|guitar|piano
      , storage_path text, format text, duration_s numeric, peaks_path text, created_at)

credit_ledger(id, user_id, delta int, reason text  -- signup|purchase|job|refund|subscription
             , ref text, created_at)                -- source of truth; profiles.credits is cached sum

payments(id, user_id, provider text, provider_ref text unique, amount_cents int, currency 'ZAR',
         product text, status text, raw jsonb, created_at)

share_links(id, job_id, slug text unique, expires_at, created_at)
```

- RLS: users read/write only their own rows; worker uses service role key.
- Credit debit happens in a Postgres function `create_job_and_debit(...)` (single transaction, `for update` lock on profile). Failed jobs auto-refund via ledger.
- Cron (Supabase scheduled function): delete expired jobs + storage objects nightly; reset monthly free quota.

## 4. API contracts (Next.js routes)

| Method | Route                    | Body / returns                                                            |
| ------ | ------------------------ | ------------------------------------------------------------------------- |
| POST   | `/api/uploads/sign`      | `{filename, size, mime}` → `{path, signedUrl}` (validates size/type)      |
| POST   | `/api/jobs`              | `{inputPath, options}` → `{jobId}` (402 if insufficient credits)          |
| GET    | `/api/jobs/:id`          | job + stems with fresh signed URLs (1h)                                   |
| POST   | `/api/jobs/:id/cancel`   | cancels Modal call, refunds                                               |
| GET    | `/api/jobs/:id/zip`      | streams ZIP of stems                                                      |
| POST   | `/api/checkout`          | `{product}` → Paystack authorization URL                                  |
| POST   | `/api/webhooks/paystack` | verify `x-paystack-signature` (HMAC SHA512), idempotent on `provider_ref` |
| POST   | `/api/share`             | `{jobId}` → `{url}`                                                       |

Worker endpoint: `POST {MODAL_URL}/process` body `{job_id}` header `x-signature: HMAC_SHA256(body, WORKER_SECRET)`.

## 5. Job lifecycle

`queued → downloading → separating → polishing? → splitting? → encoding → done` (or `failed`).
Worker writes `status` + `stage_progress` at each stage; frontend subscribes via Realtime and falls back to polling every 3s if the socket drops.
Waveform peaks precomputed in worker (JSON, 2000 points per stem) so the player renders instantly without decoding full WAVs.

## 6. Security

- Signed upload URLs scoped to `uploads/{user_id}/{uuid}.{ext}`; MIME + magic-byte check in worker (ffprobe) before processing.
- Rate limit `/api/jobs` (10/min/user) and `/api/uploads/sign` via Upstash or Supabase table.
- Webhook signature verification; never trust client-sent prices.
- Stems served only through short-lived signed URLs.

## 7. Observability

- Structured JSON logs with `job_id` (worker + API). Sentry on web + worker. PostHog events: `upload_started`, `job_created`, `job_done`, `download_clicked`, `checkout_started`, `purchase_completed`.

## 8. Environments

`.env.example` keys: `NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, MODAL_PROCESS_URL, WORKER_SECRET, PAYSTACK_SECRET_KEY, NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY, NEXT_PUBLIC_APP_URL, SENTRY_DSN, NEXT_PUBLIC_POSTHOG_KEY`.
Worker Modal secrets: `SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, WORKER_SECRET`.
