# Phase 8 — The StemPlayer (make this world-class)

Build the StemPlayer exactly per DESIGN_SYSTEM.md §Signature components 4:

- Web Audio engine class (`lib/audio/engine.ts`): single AudioContext, decode stems progressively (show lanes from precomputed peaks JSON immediately; enable playback per lane as buffers arrive), per-lane GainNode, master gain, sample-accurate synced start/seek/loop, iOS unlock on first gesture. Unit-test the engine's time math.
- Waveform lanes rendered from peaks (canvas, devicePixelRatio aware, colour per stem, played portion in gradient), shared playhead, click-seek, drag-loop region, zoom.
- Per-lane solo/mute/volume/download menu (MP3/WAV). "Download all" ZIP.
- A/B mode toggle: single big waveform, keys 1–6 switch source instantly at same position with a 15ms crossfade (no click).
- Transport bar sticky at bottom (glass), mono time code, keyboard shortcuts with a `?` shortcuts overlay.
- Result header: song name, chips for options used, BPM & key, processing time.
- Accessibility: all controls labelled, slider keyboard steps, announcements via aria-live.

**Done when:** I can play 3+ minutes with seeks/loops and lanes never drift (add a drift test that compares engine time vs context time). Works on iOS Safari. Show me a screen recording via Playwright video.
