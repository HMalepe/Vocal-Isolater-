# Phase 10 — Landing page, library, sharing, legal

- Landing `/`: hero with audio-reactive canvas gradient waveform + working DropZone above the fold, "hear the difference" before/after demo player (use the clip I'll put in `apps/web/public/demo/`; if absent, build with a placeholder slot and tell me), feature grid, how it works (3 steps), pricing, FAQ (accordion), final CTA. SEO: metadata, OG image generated with `next/og`, sitemap, robots, JSON-LD SoftwareApplication.
- `/library`: grid of past jobs (mini waveform from peaks, date, chips, status), search & filter, delete, empty state with CTA. Pagination/infinite scroll.
- Share links: `/api/share` + public `/s/[slug]` read-only player (expiring, opt-in, owner can revoke).
- Legal pages: terms (user warrants rights to uploaded audio, no streaming-site ripping), privacy (POPIA-aware: what we store, retention, deletion), takedown/DMCA process with contact form.
- Cron: expire jobs & storage, reset free quotas.

**Done when:** Lighthouse mobile ≥95 perf & a11y on landing; library and share work; legal pages linked in footer.
