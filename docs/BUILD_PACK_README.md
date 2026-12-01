# Premium Vocal Isolator — Claude Code Build Pack

Working name: **Stemcraft** (rename anywhere — search/replace `Stemcraft`).

## How to use this pack

1. Create an empty folder, open a terminal in it, run `claude`.
2. Copy `CLAUDE.md` from this pack into the folder root (Claude Code reads it automatically every session).
3. Copy the `docs/` folder into the project root too (the prompts reference these files).
4. Paste the prompts in `prompts/` **one at a time, in order**. Don't paste the next one until the current phase's "Done when" checklist passes.
5. After each phase: `git commit`. If a phase goes sideways, `git reset --hard` and re-paste that prompt.

## Files

| File                     | Purpose                                                          |
| ------------------------ | ---------------------------------------------------------------- |
| `CLAUDE.md`              | Permanent rules for Claude Code: stack, conventions, quality bar |
| `docs/PRD.md`            | What we're building and why: features, tiers, user flows         |
| `docs/ARCHITECTURE.md`   | System design: services, data model, job pipeline, API contracts |
| `docs/DESIGN_SYSTEM.md`  | Visual language: colours, type, motion, components               |
| `docs/AUDIO_PIPELINE.md` | Models, chaining, quality presets, tuning                        |
| `docs/QA_CHECKLIST.md`   | Final acceptance tests before launch                             |
| `prompts/01…12`          | Phased build prompts — paste in order                            |

## Accounts you need before Phase 4

- GitHub, Vercel (frontend), **Modal** (GPU backend, free credits monthly), **Supabase** (auth, DB, storage), **Paystack** (ZAR payments; Stripe also works if you have it), Resend (email, optional), PostHog (analytics, optional).

## Rules of thumb while building

- If Claude Code asks a question, answer it. If it proposes deviating from the docs, make it justify the change.
- Say "show me it running" after every phase. Make it run the dev server/tests rather than claim success.
- Stuck >2 attempts on one bug? Paste `prompts/99_debug_rescue.md`.
