# PRD — Stemcraft (personal edition)

## 1. What it is

A personal, single-user web tool that isolates vocals and instrumentals (and optionally more stems) from a song, using the best open models, with a pro A/B waveform player and instant downloads. **No accounts, sign-in, credits, payments, or marketing site.** One owner, a handful of jobs a week.

## 2. Features

**P0**

- Upload (drag-drop / file picker): MP3, WAV, FLAC, M4A, OGG; up to 15 min / 100 MB.
- Modes: Vocals only, Instrumental only, Both (default).
- Polish presets: Off / Light (de-reverb) / Studio (de-reverb + denoise + −14 LUFS) — see AUDIO_PIPELINE.md.
- Lead / backing vocal split toggle.
- Live progress by stage (polling job status).
- Pro A/B player: stacked waveform lanes, instant switching preserving playhead, solo/mute, loop, shortcuts.
- Downloads: MP3 320 / WAV 24-bit per stem, plus "Download all" ZIP.
- Library of past jobs (stored on the Modal volume, auto-deleted after 30 days).
  **P1 (built, unverified on a GPU):** **Split drums** — optional kick / snare / toms / hi-hat / ride / crash stems from the drum stem (4 or 6 stems only). See `docs/AUDIO_PIPELINE.md` stage 3b.
  **P1 (proposed, not built):** **Instrument timeline** — opt-in "Name instruments" toggle (6-stem mode only) that names the instruments in each non-vocal stem and shows when they enter and drop out; tapping a segment seeks and solos that stem. Spec: `docs/INSTRUMENT_TIMELINE.docx`. Gated on a step-1 accuracy proof (`apps/worker/eval/identify_poc.py`).
  **P1:** 4/6-stem modes, BPM + key detection, Max-quality ensemble, pitch/tempo preview.
  **Out of scope:** accounts, credits, payments, public share links, landing/pricing/legal pages, downloading from YouTube/streaming.

## 3. Access control (no sign-in)

The Next.js server holds `WORKER_SECRET`; browsers never talk to the GPU worker directly. If the site is public on the internet, anyone could spend your GPU money, so set **`SITE_PASSWORD`** (a browser Basic-auth prompt on the whole site; works on any Vercel plan — Vercel's own password protection is a paid feature) or keep it local (`pnpm dev`). This is a shared password, not an account system.

## 4. Success

Time-to-first-stem < 60s on A10G; failure rate low enough that you never think about it.
