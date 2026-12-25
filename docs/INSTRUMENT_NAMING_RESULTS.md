# Instrument naming: measured results (step 1 of INSTRUMENT_TIMELINE.docx)

**Status:** measured on _synthetic_ music with exact ground truth. Real recordings are untested and will be harder.

## Method

- 10 songs × 60 s, composed from General-MIDI instruments (FluidR3_GM, MIT licence), each instrument rendered alone, then mixed (`apps/worker/eval/synth_bench.py`).
- Chain under test: htdemucs_6s (6 stems) → 5 s windows per non-vocal stem → CLAP `laion/larger_clap_general` (Apache-2.0) scores each window against that stem's labels → label named if heard ≥ 10 s in total.
- Rule: top label per window, softmax share ≥ 0.5 and raw cosine ≥ 0.28 (starting values).
- Not testable with GM sounds, so absent from the benchmark: "log drum", "slide guitar".

## Model finding (important)

`laion/larger_clap_music`, the model named in the first draft of the spec, returns **identical scores for every input** (hash-verified download; fails the same on transformers 4.57 and 5.27; control model `laion/clap-htsat-unfused` works with the same code). `larger_clap_general` works and is the default; `eval/identify_poc.py` refuses to run on a model whose prompts collapse to one embedding.

## Results (10 songs, 44 true instruments)

| Method                                                            | Hits     | Misses | False alarms | Precision | Recall  |
| ----------------------------------------------------------------- | -------- | ------ | ------------ | --------- | ------- |
| **Per-stem** (separate, then name)                                | 28       | 16     | 20           | **58%**   | **64%** |
| Full mix, no separation                                           | —        | —      | —            | 56%       | **11%** |
| Per-stem, look-alikes merged into families (drums / bass / keys)* | 37 of 44 | 7      | 6            | **86%**   | **84%** |

\* The family grouping was chosen _after_ seeing which labels get confused, so treat it as a design hint, not an unbiased score.

Per song (hits / expected, false alarms): s01 2/4 (2), s02 2/4 (4), s03 3/4 (2), s04 4/5 (1), s05 4/5 (2), s06 2/4 (2), s07 2/4 (2), s08 3/5 (1), s09 3/5 (2), s10 3/4 (2).

## What goes wrong

Errors are **systematic and mostly inside look-alike families**:

- _acoustic piano_: 0 of 5 hits, named "electric piano" instead (4 false alarms).
- _double bass_: 0 of 4 hits, named "electric bass" instead.
- _drum kit_ ↔ _drum machine_ flip in both directions.
- _synth pad / synth lead / organ_ are often missed (3 of 7 expected hits found).

## Can tuning fix it? No (tested honestly)

Sweep over top-1 vs top-2 labels and the thresholds, tuned on songs 1–5 and tested on 6–10 (and the reverse):
the tuned rule was **worse** held-out in one direction (F1 0.53 vs 0.59) and identical in the other. Allowing a second label per window drops precision to 42%. The defaults are as good as anything tried; the limit is the model, not the thresholds.

## Against the spec's bar ("≥ 7 in 10 named instruments right")

- Fine-grained labels: **not met** (58% precision), even on easy synthetic audio.
- Family-level labels: met on this data (86%), but see the caveat above.
- Recommendation: if the feature is built, name **families** by default (drums, bass, keys, guitar, strings, brass, woodwind, synth, organ) and show a specific type only as "possible" when its score is high. Re-measure on the owner's real songs before building steps 2–4.

## Not done / unknown

Real recordings; GPU time per song for the naming stage; the owner's 10 real songs (the `eval/identify_poc.py` flow is ready for them).
