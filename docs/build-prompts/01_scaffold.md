# Phase 1 — Scaffold the monorepo

Read CLAUDE.md and every file in docs/ fully before doing anything. Then summarise back to me in ≤10 bullets what we're building and the stack, and flag anything in the docs that is contradictory or risky.

Then scaffold:

- pnpm workspace monorepo: `apps/web` (Next.js 15 App Router, TS strict, Tailwind v4, shadcn/ui init, Framer Motion, ESLint + Prettier), `apps/worker` (Python 3.11, `uv` or pip-tools, `modal`, `audio-separator`, `pydantic`, `pytest`, `ruff`), `packages/shared` (TS types + zod schemas for JobOptions, JobStatus, StemKind exactly per docs/ARCHITECTURE.md), `supabase/` (Supabase CLI init).
- `.env.example` in each app with every key from ARCHITECTURE.md §8. `.gitignore` covering env files, jobs, model caches.
- Root scripts: `pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`. Worker `Makefile` with `test`, `lint`, `serve`, `deploy`, `eval`.
- GitHub Actions CI: lint + typecheck + tests for web and worker.
- git init, first commit.

**Done when:** `pnpm dev` serves a blank Next page, `pnpm typecheck && pnpm lint` pass, `make test` passes in worker (one placeholder test), CI file valid. Show me the outputs.
