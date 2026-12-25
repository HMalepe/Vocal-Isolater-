# Audio Pipeline — Stemcraft

Library: `audio-separator` (wraps UVR models: Roformer, MDX-Net, VR, Demucs). Run `audio-separator --list_models` to confirm current filenames. **Model filenames below must be verified at build time; Claude Code must check, not assume.**

## Stage 0 — Ingest

- `ffprobe` validate (real audio, duration ≤ plan limit). Reject otherwise with `error_code=INVALID_AUDIO|TOO_LONG`.
- Normalise to 44.1 kHz stereo float WAV with ffmpeg. Keep original for "Original" A/B track (transcode to MP3 for preview).

## Stage 1 — Separation

| Mode                         | Model (default)                                                                               | Notes                                           |
| ---------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 2-stem (vocals/instrumental) | BS-Roformer `model_bs_roformer_ep_317_sdr_12.9755.ckpt`                                       | Best vocals SDR in the library                  |
| 4-stem                       | `htdemucs_ft`                                                                                 | vocals/drums/bass/other                         |
| 6-stem                       | `htdemucs_6s`                                                                                 | adds guitar/piano (piano is weak; label "beta") |
| Max quality (P1)             | Ensemble BS-Roformer + Mel-Roformer vocals; average waveforms (`ensemble_algorithm=avg_wave`) | slower                                          |

## Stage 2 — Polish (vocals only)

| Preset                                                                                                | Chain                                                                                                                     |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Off                                                                                                   | —                                                                                                                         |
| Light                                                                                                 | De-echo/de-reverb (`UVR-DeEcho-DeReverb.pth`, take "No Reverb" stem)                                                      |
| Studio                                                                                                | Light → denoise (`UVR-DeNoise-Lite.pth`, take "No Noise") → gentle loudness normalisation to −14 LUFS (ffmpeg `loudnorm`) |
| Never chain the same separation model twice: it thins the vocal (breaths, sibilance, harmonics lost). |

## Stage 3 — Lead / backing split (optional)

Mel-Roformer karaoke model (`mel_band_roformer_karaoke_aufr33_viperx_sdr_10.1956.ckpt`) on the **cleanest** vocal available (after polish). Output naming is model-specific: map stems by inspecting real output names in a test, store mapping in config, add a unit test.

## Stage 4 — Analysis & encoding

- BPM + key: `librosa` beat tracking on instrumental; key via chroma + Krumhansl profile (or `essentia` if it installs cleanly).
- Encode each stem: WAV 24-bit + MP3 320 (ffmpeg). Generate peaks JSON (2000 points, min/max pairs).
- Write to the Volume at `jobs/{job_id}/stems/{kind}.{ext}`; update `meta.json`.

## Implementation rules

- Each stage is a pure function `(input_path, workdir, options) -> dict[str, Path]` with its own unit test on a 10s fixture clip.
- Model registry in `worker/pipeline/models.py` = single place to swap models.
- Separator instances cached per container (load once, reuse).
- Progress: stages weighted (ingest 5, separate 50, polish 20, split 15, encode 10) → `stage_progress`.
- Timeouts per stage; on exception write `failed` + `error_code`.

## Quality evaluation (keep doing this forever)

- Folder `worker/eval/` with 8 reference clips (ballad w/ reverb, trap w/ heavy 808, rock w/ distorted guitars, amapiano log-drum, gospel choir, acoustic, live recording, rap w/ ad-libs). Use only audio you own/licensed.
- `make eval` runs every preset, outputs a static HTML A/B page for listening tests + timings CSV.

## Verified at build time (audio-separator 0.49.1)

All filenames above exist in `--list_models`. Demucs entries must be passed as `htdemucs_ft.yaml` / `htdemucs_6s.yaml`.
Real output labels (`name_(Label)_model.wav`): BS-Roformer and the karaoke model → `Vocals`, `Instrumental`; Mel-Roformer vocals → `vocals`, `other`; Demucs → `Vocals/Drums/Bass/Other(/Guitar/Piano)`; DeEcho-DeReverb → `No Reverb`, `Reverb`;
DeNoise-Lite → `No Noise`, `Noise`. Mapping lives in `apps/worker/pipeline/models.py` and is asserted by `tests/test_model_mapping.py` (slow).
Newer de-reverb / karaoke checkpoints exist (e.g. `dereverb_mel_band_roformer_anvuew_sdr_19.1729.ckpt`); evaluate them with `make eval` before swapping the registry entry.

Karaoke model semantics (`Vocals` = lead, `Instrumental` = backing) are assumed from the model card and must be confirmed by ear on real songs via `make eval`.

## Stage 3b — Drum split (optional, 4 or 6 stems)

`MDX23C-DrumSep-aufr33-jarredou.ckpt` on the drums stem. **Verified on a real drum stem** (40 s excerpt of a hip-hop track):
output labels are `kick, snare, toms, hh, ride, crash` (six, not five); mapped to our kinds `kick, snare, toms, hihat, ride, crash`.
Objective checks: the six parts sum to within 2.1% of the input drum stem; kick has 95% of its energy below 150 Hz
(centroid 83 Hz), snare centroid ≈ 2 kHz, hi-hat has 80% of its energy above 5 kHz. Parts quieter than −50 dBFS are dropped
(measured: toms −53, ride −62, crash −67 dBFS on a track that has none of them; kick −17, snare −34, hi-hat −37).
CPU time is large (≈9 min for 40 s on 4 shared cores); GPU time per song is **not yet measured**, so check it against the 900 s job limit after deploying.
Not verified by ear.
