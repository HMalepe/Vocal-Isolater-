# Listening eval

Put reference clips (use only audio you own/licensed) in `eval/clips/`, ideally: ballad w/ reverb,
trap w/ heavy 808, rock w/ distorted guitars, amapiano log-drum, gospel choir, acoustic, live recording,
rap w/ ad-libs. `make eval` runs every preset on each clip and writes `eval/out/index.html`
(A/B listening page) and `eval/out/timings.csv`. Clips are git-ignored.

## Instrument-timeline proof (step 1 of docs/INSTRUMENT_TIMELINE.docx)

Throwaway script, not shipped. Needs the heavy ML deps (CPU is fine, ~3 min per song):

```
uv sync --group ml --group identify
cp eval/songs.example.csv eval/songs.csv      # one row per song: file, start_s, expected instruments
.venv/bin/python eval/identify_poc.py eval/songs.csv --verbose
```

`expected` uses only the labels in `LABELS` inside the script, joined by `;` (e.g. `drum machine;synth bass;electric piano`).
Output: per-song hits / misses / false alarms for the per-stem method and for scoring the full mix,
plus a summary (precision = share of _named_ instruments that are right). Report in `eval/out/`.

**Model:** use `laion/larger_clap_general` (the default). `laion/larger_clap_music`, named in the first draft of the spec,
returns identical scores for every input (hash-verified download, two transformers versions): the script's guard refuses to run on it.
`--min-score` (softmax share) and `--min-cos` (raw cosine floor) are starting values; tune them on the real songs.
