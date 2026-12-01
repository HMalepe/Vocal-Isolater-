# Phase 6 — Upload + job API in Next.js

Implement routes from docs/ARCHITECTURE.md §4 (except payments/share): `/api/uploads/sign`, `/api/jobs` (calls `create_job_and_debit` then signed POST to Modal; on Modal failure refund + 503), `/api/jobs/[id]`, `/api/jobs/[id]/cancel`, `/api/jobs/[id]/zip` (streamed ZIP).

- zod validation using packages/shared schemas. Credit cost calculator shared between client & server (server is authoritative).
- Rate limiting (10/min/user on job create).
- Client hooks: `useUpload` (direct PUT with progress %, abort), `useJob(id)` (Realtime subscription + 3s polling fallback + reconnect).
- Integration tests for each route incl. 401, 402 insufficient credits, 403 other user's job.

**Done when:** from a bare test page I can upload, create a job, watch live status to done, and download the ZIP. Tests green.
