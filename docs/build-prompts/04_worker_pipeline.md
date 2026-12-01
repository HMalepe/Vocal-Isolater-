# Phase 4 — GPU worker: audio pipeline (local first)

Implement docs/AUDIO_PIPELINE.md in apps/worker as a pure Python package `pipeline/` BEFORE touching Modal:

- `models.py` registry. First run `audio-separator --list_models` and verify every filename in the doc exists; if one doesn't, pick the closest current equivalent and tell me.
- Stages as pure functions: `ingest`, `separate`, `polish`, `split_lead`, `analyse` (BPM/key), `encode` (WAV24 + MP3 320 + peaks JSON). Cached Separator instances.
- Stem-name mapping by inspecting actual output filenames — write a test that runs each model on a 10s fixture and asserts the mapping (mark as `slow`).
- `run_pipeline(input, workdir, options, on_progress)` orchestrator with weighted progress and typed errors (`INVALID_AUDIO`, `TOO_LONG`, `MODEL_ERROR`, `TIMEOUT`).
- CLI: `python -m pipeline path/to/song.mp3 --polish studio --split-lead --stems 2` writing outputs to ./out.
- `worker/eval/` harness: runs all presets over clips in `eval/clips/` and builds a static HTML A/B listening page + timings.csv.

**Done when:** unit tests pass, the CLI processes a real song end to end on my machine (CPU ok), and the eval page opens. Show timings per stage.
