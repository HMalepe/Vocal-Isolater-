# QA Checklist — pre-launch

## Core flow

- [x] Drop file → job runs → player → download, under 90s on GPU. _(verified against fake worker; real GPU run pending)_
- [ ] Each mode (Vocals / Instrumental / Both / 4-stem / 6-stem) produces correct stems.
- [ ] Polish Off/Light/Studio audibly differ; Studio output ≈ −14 LUFS.
- [ ] Lead/backing labels correct on 3 test songs.
- [x] Cancel mid-job stops the GPU call; failed job shows a clear error. _(cancel API verified; Modal-side cancel needs a real deploy)_
- [x] Refreshing during processing resumes progress view.

## Player

- [x] All lanes stay in sync after 3 min of play + seeks (no drift). _(virtual-clock oracle test + real-browser clock check; iOS Safari not tested)_
- [x] Shortcuts work; focus visible; screen reader announces play state.
- [ ] Works on iOS Safari (AudioContext unlock on first tap) and Android Chrome.

## Security

- [x] Worker rejects requests without a valid signature.
- [x] Non-audio file renamed `.mp3` is rejected.
- [x] `WORKER_SECRET` absent from client bundle (`grep` build output).

## Performance / polish

- [x] Lighthouse workspace page ≥ 95 a11y (mobile). _(a11y 100; perf 100 desktop / 90 mobile)_
- [x] No layout shift on result reveal. No console errors.
- [x] Every empty/error state designed. 375px layout perfect.
- [ ] Jobs older than 30 days are deleted; volume usage drops.

## Hardening (automated)

- [x] axe (WCAG 2 A/AA + best-practice) passes on home, options, error, progress, failed, not-found, player (stems / A/B / dialog), library (empty / populated / error), 404 — desktop and mobile (`apps/web/e2e/a11y.spec.ts`).
- [x] Strict CSP + security headers in production; full upload → play flow verified under CSP with zero violations.
- [x] Dead jobs (killed container) are reported as failed/TIMEOUT instead of hanging forever; pipeline stops between stages past its time budget.
- [x] Structured JSON logs with `job_id` (web routes + worker); no secrets or URLs logged.
- [ ] Real-device checks still owed: iOS Safari audio unlock, Android Chrome, screen reader pass (VoiceOver/NVDA).
