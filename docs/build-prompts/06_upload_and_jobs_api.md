# Phase 6 (revised) — Next.js API routes → worker

Implement `/api/jobs` (POST multipart, GET list), `/api/jobs/[id]` (GET, DELETE), `/api/jobs/[id]/cancel`, `/api/jobs/[id]/stems/[file]`, `/api/jobs/[id]/zip` per docs/ARCHITECTURE.md. Each validates with zod (shared package), streams (never buffers whole files), signs requests to the worker with `WORKER_SECRET`, and returns friendly errors. Env parsed once with zod; secret never reaches the client.
**Done when:** route tests with a mocked worker pass; a real upload against `modal serve` returns a jobId and progress.
