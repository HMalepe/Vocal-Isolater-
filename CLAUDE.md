# CLAUDE.md — Stemcraft

## Product in one line

Personal web tool (single user, no login) that isolates vocals (and other stems) from any song using state-of-the-art open models, with studio-grade polish, a pro A/B waveform player, and instant downloads.

## Source of truth

Read before any work: `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `docs/AUDIO_PIPELINE.md`. If a request conflicts with them, say so before writing code.

## Stack (do not change without asking)

- **Frontend:** Next.js 15 (App Router) + TypeScript (strict) + Tailwind CSS v4 + shadcn/ui + Framer Motion. The waveform player is a custom Web Audio engine + canvas (`apps/web/lib/audio`, `components/player`), not wavesurfer.js: one shared AudioContext clock is needed for drift-free lanes. Deployed on Vercel.
- **Backend GPU worker:** Python 3.11 on **Modal** (`modal` SDK), `audio-separator` library, ffmpeg. A10G GPU default.
- **State/Storage:** none beyond Modal: `modal.Volume` holds uploads + stems, `modal.Dict` holds job progress. **No database, no accounts, no sign-in, no credits, no payments** — this is a single-owner personal tool.
- **Validation:** zod (TS), pydantic (Python).
- **Testing:** Vitest + Playwright (web), pytest (worker).
- **Package manager:** pnpm.

## Repo layout

```
/apps/web        Next.js app
/apps/worker     Modal Python worker
/packages/shared shared TS types + zod schemas (job, stem, preset)
/docs            specs (read-only unless asked)
```

## Non-negotiable quality bar

- No placeholder UI, lorem ipsum, or TODOs left in shipped code. Every state designed: empty, loading, progress, success, error, offline.
- Mobile-first; flawless at 375px and 1440px. Lighthouse ≥ 95 performance/accessibility on landing.
- WCAG AA: keyboard navigable, focus rings, aria labels on all player controls, reduced-motion respected.
- All secrets in env vars; never commit `.env*`. Provide `.env.example` for every app.
- Every API input validated with zod/pydantic. Worker endpoints require the `WORKER_SECRET`, sent only from Next.js server routes.
- Typed end to end: shared job/stem types in `packages/shared`.
- Errors: user-friendly copy in UI, structured logs on server (job id in every log line).

## Call-to-action rule

Wherever a result or a job is shown (result page, library cards, notices), the buttons are named exactly **View**, **Download** and **Upload**: View opens the player, Download is a menu with the MP3 / WAV zip, Upload starts a new track. Never "New track" or "Get". Any deliverable page made for this project follows the same rule.

## Working style

- Before coding a phase: summarise the plan in ≤10 bullets, list files to touch, then build.
- After coding: run lint, typecheck, tests, and start the dev server. Report actual output, not assumptions.
- Small commits with conventional messages (`feat:`, `fix:`, `chore:`).
- When unsure about a library API, check its docs/installed source instead of guessing.
- Prefer boring, proven solutions. No new dependencies without a one-line justification.
