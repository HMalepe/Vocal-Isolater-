# Phase 11 — Hardening

- Sentry (web + worker) with release tagging; PostHog events from ARCHITECTURE.md §7 + funnel dashboard description.
- Security pass: run through docs/QA_CHECKLIST.md Security section and fix everything; add CSP headers, check no service key in client bundle, dependency audit.
- Performance: bundle analysis, lazy-load player & wavesurfer/engine, image optimisation, edge caching for marketing pages.
- Resilience: worker idempotency (re-running a job id doesn't double-upload), stale job sweeper (jobs stuck >20 min → failed + refund).
- Error copy review: every error_code maps to friendly UI text + next step.

**Done when:** every item in docs/QA_CHECKLIST.md is checked off with evidence (test name, screenshot, or command output). Give me the filled checklist.
