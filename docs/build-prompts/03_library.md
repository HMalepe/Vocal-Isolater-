# Phase 3 (revised) — Library & job history

Personal edition: no database. Read docs/ARCHITECTURE.md. Build the `/library` page and `/job/[id]` route UI shell against the worker's `GET /jobs` and `GET /jobs/{id}` (use a typed mock client until the worker exists): grid of past jobs (mini waveform, date, option chips, delete), designed empty/loading/error states.
**Done when:** page renders from mocks at 375px and 1440px, typecheck/lint/tests pass.
