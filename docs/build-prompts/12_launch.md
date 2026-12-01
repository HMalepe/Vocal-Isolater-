# Phase 12 — Deploy & launch

- Vercel project for apps/web (monorepo root dir), env vars set for Production/Preview, custom domain + HTTPS.
- Supabase production project: run migrations, set auth redirect URLs, Google OAuth production credentials, storage policies verified.
- Modal production deploy with secrets; set warm container for Pro queue.
- Paystack live keys + webhook URL; run one real R49 purchase then refund.
- Write `docs/RUNBOOK.md`: deploy steps, rollback, rotating secrets, how to swap a model, how to read logs per job id, cost monitoring (Modal GPU spend alerts).
- Final smoke test on production with 3 real songs on mobile + desktop.

**Done when:** production URL live, smoke test passes, RUNBOOK written. Then list the top 10 post-launch improvements ranked by impact/effort.
