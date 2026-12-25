# Training instrument-by-instrument separation: scoping

**Status:** plan only, nothing trained. Facts below are marked **verified** (checked at the source on 2026-12-25), **measured** (by us) or **unverified**.

## 1. What the owner asked for

Separate vocals, then "match the instrumental against a database of instrument sounds and train on them" to isolate each instrument.
Two different problems hide in that sentence:

- **Recognise** which instruments are present. Needs a classifier, not a separator.
- **Isolate** each one as its own audio. Needs a separation model trained on (mixture → stem) pairs. Collections of single notes cannot teach this by themselves.

## 2. What already exists (verified in the 169-model `audio-separator` list)

| Need                                        | Available                                  | Status in Stemcraft                             |
| ------------------------------------------- | ------------------------------------------ | ----------------------------------------------- |
| vocals / instrumental                       | BS-Roformer, Mel-Roformer…                 | in use                                          |
| drums, bass, guitar, piano, other           | `htdemucs_6s`                              | in use (piano is weak)                          |
| kick / snare / toms / hi-hat / ride / crash | `MDX23C-DrumSep-aufr33-jarredou`           | **added** (opt-in); checked on a real drum stem |
| wind instruments                            | `17_HP-Wind_Inst-UVR.pth`                  | not wired in, untested                          |
| strings, brass, saxophone, synths, organ    | **nothing** (no model name contains these) | **the real gap**                                |

## 3. Recognition first: the evidence

Measured on 10 synthetic songs (`docs/INSTRUMENT_NAMING_RESULTS.md`): fine-grained naming 58% precision, family-level 86%.
Naming is only worth showing at family level today. Any separator trained for a gap (e.g. strings) also needs this classifier to decide _when to run it_, so it comes first.

## 4. Data options

| Source                                                                                                                        | Facts (verified at source)                                                                                                                                               | Use                                                              | Licence consequence                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| **Own synthetic** (GM soundfont FluidR3_GM via FluidSynth)                                                                    | **MIT** soundfont (its package notice). **Measured: 83× real time on one CPU thread** (66.6 min of audio, stems + mixes, in 48 s). Exact stems for free; ~34 instruments | any number of (mixture, stem) pairs                              | none; but GM sounds are thin, so expect a **domain gap** to real recordings            |
| **Slakh2100**                                                                                                                 | CC BY 4.0, 104.3 GB, 2100 tracks, 145 h, 34 instrument classes, synthesised from Lakh MIDI with sample-based virtual instruments                                         | closest ready-made equivalent of the above                       | attribution only                                                                       |
| **MUSDB18-HQ**                                                                                                                | "other-nc" (non-commercial), 22.7 GB (MUSDB18: 4.7 GB)                                                                                                                   | real recordings, only 4 stems                                    | non-commercial                                                                         |
| **MoisesDB**                                                                                                                  | CC BY-NC-SA 4.0, 240 tracks / 45 artists / 12 genres, two-level stem taxonomy beyond 4 stems                                                                             | real recordings with strings / guitar / piano / wind style stems | non-commercial, share-alike; fine for personal use, a blocker if the tool is ever sold |
| **NSynth**                                                                                                                    | CC BY 4.0 (Google)                                                                                                                                                       | single notes: useful for a _classifier_, **not** for separation  | attribution only                                                                       |
| Rule of thumb for the owner's "download the sounds": single-note libraries → recognition; full multitrack stems → separation. |

## 5. Training tooling

`ZFTurbo/Music-Source-Separation-Training` (README **verified**): training code for `mdx23c`, `htdemucs`, `bs_roformer`, `mel_band_roformer`, i.e. the same families the worker already runs. Its licence and the licence of its pretrained checkpoints are **unverified** (GitHub API rate-limited); check before use.
Text-queried separation (AudioSep style: "separate the strings") would be the closest match to the owner's idea; its quality and licence are **unverified** and it is a candidate for a quick experiment, not a plan.

## 6. Cost and time: what is known and not

- **Not known:** GPU-hours to reach a useful model, and the price of those hours. Published numbers for large separators are large, and I have not verified any, so none are quoted.
- **Measurable cheaply:** run a **1-GPU-hour pilot** on one target (suggest _strings_), measure training throughput (minutes of audio per GPU-minute), then extrapolate with stated assumptions.
- **Known:** data generation is not the bottleneck (83× real time on one CPU thread).

## 7. Phased plan with gates

1. **Recognition at family level on the owner's real songs.** Gate: ≥ 70% of named instruments right on real audio. If it fails, stop here; no separator helps without it.
2. **Wire in what exists** (drum split ✓; wind model: test first). Gate: owner listens and approves.
3. **Pilot separator for one gap**, fine-tuning an existing Roformer/Demucs, data = Slakh2100 (+ own synthetic), evaluate with SDR on held-out _real_ songs (MoisesDB) against the baseline (`htdemucs_6s` "other" stem). Gate: beats baseline by a margin agreed in advance **and** sounds better on 5 real songs.
4. Only then widen to more instruments.

## 8. Risks

- Synthetic-only training transfers poorly to real recordings (known limitation; our own benchmark shows even _naming_ synthetic sounds is imperfect).
- Non-commercial data (MUSDB18, MoisesDB) may restrict what can be done with weights trained on it: check before any commercial use.
- Per-instrument models multiply GPU time per song; the job limit is 900 s and the current 2-stem job already uses ≈ 250 s of it.
- Maintenance: each new model is another thing to host, update and evaluate.
