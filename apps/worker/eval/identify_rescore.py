"""Re-score saved CLAP window scores with different rules, without re-running separation or CLAP.

.venv/bin/python eval/identify_rescore.py eval/out/identify_windows.jsonl            # sweep
.venv/bin/python eval/identify_rescore.py <jsonl> --top-k 2 --min-score 0.5 --min-cos 0.28 --detail
"""

import argparse
import itertools
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from identify_poc import merge_segments, score_song, summarise  # noqa: E402


def select(window: dict, labels: list[str], top_k: int, min_score: float, min_cos: float, second_min_score: float):
    """Labels a window names. The best label needs min_score; extra labels (up to top_k) need second_min_score."""
    order = sorted(range(len(labels)), key=lambda i: -window["probs"][i])[:top_k]
    out = []
    for rank, i in enumerate(order):
        need = min_score if rank == 0 else second_min_score
        if window["probs"][i] >= need and window["cos"][i] >= min_cos:
            out.append((labels[i], window["probs"][i]))
    return out


def detect(windows: list[dict], labels: list[str], total_gap: float, **rule) -> set[str]:
    per_label: dict[str, list[tuple[float, float, str, float]]] = {}
    for w in windows:
        for lab, p in select(w, labels, **rule):
            per_label.setdefault(lab, []).append((w["t"], w["end"], lab, p))
    named = set()
    for lab, wins in per_label.items():
        segs = merge_segments(sorted(wins), "x")
        if sum(s.end_s - s.start_s for s in segs) >= total_gap:
            named.add(lab)
    return named


def evaluate(records: list[dict], min_seconds: float, **rule) -> tuple[dict, dict, list[dict]]:
    stem_res, mix_res, per_song = [], [], []
    for r in records:
        exp = set(r["expected"])
        det = set()
        for stem, wins in r["stems"].items():
            det |= detect(wins, r["labels"][stem], min_seconds, **rule)
        det_mix = detect(r["mix"], r["all_labels"], min_seconds, **{**rule, "top_k": 1})
        a, b = score_song(exp, det), score_song(exp, det_mix)
        stem_res.append(a)
        mix_res.append(b)
        per_song.append({"song": r["song"], "stem": a, "mix": b})
    return summarise(stem_res), summarise(mix_res), per_song


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("jsonl", type=Path)
    ap.add_argument("--top-k", type=int)
    ap.add_argument("--min-score", type=float)
    ap.add_argument("--second-min-score", type=float, default=0.3)
    ap.add_argument("--min-cos", type=float)
    ap.add_argument("--min-seconds", type=float, default=10)
    ap.add_argument("--detail", action="store_true")
    a = ap.parse_args()
    recs = [json.loads(line) for line in a.jsonl.open()]
    print(f"{len(recs)} songs\n")
    if a.top_k is not None:
        rule = {
            "top_k": a.top_k,
            "min_score": a.min_score or 0.5,
            "min_cos": a.min_cos if a.min_cos is not None else 0.28,
            "second_min_score": a.second_min_score,
        }
        s, m, per = evaluate(recs, a.min_seconds, **rule)
        print(
            f"rule {rule}\n  per-stem: precision {s['precision']:.0%} recall {s['recall']:.0%} (hits {s['hits']} miss {s['misses']} FA {s['false_alarms']})"
            f"\n  full mix: precision {m['precision']:.0%} recall {m['recall']:.0%}"
        )
        if a.detail:
            for p in per:
                print(
                    f"\n{p['song']}\n  hits {p['stem']['hits']}\n  misses {p['stem']['misses']}\n  false alarms {p['stem']['false_alarms']}"
                )
        return
    print(
        f"{'top_k':>5} {'min_score':>9} {'2nd':>5} {'min_cos':>7} | {'precision':>9} {'recall':>7} {'F1':>5} | mix prec/recall"
    )
    rows = []
    for top_k, ms, sec, mc in itertools.product([1, 2], [0.4, 0.5, 0.6], [0.2, 0.3, 0.4], [0.0, 0.2, 0.28, 0.35]):
        if top_k == 1 and sec != 0.3:
            continue  # 2nd-label threshold is irrelevant for top_k=1
        s, m, _ = evaluate(recs, a.min_seconds, top_k=top_k, min_score=ms, min_cos=mc, second_min_score=sec)
        f1 = 2 * s["precision"] * s["recall"] / (s["precision"] + s["recall"]) if s["precision"] + s["recall"] else 0
        rows.append((f1, top_k, ms, sec, mc, s, m))
    for f1, top_k, ms, sec, mc, s, m in sorted(rows, key=lambda r: -r[0])[:12]:
        print(
            f"{top_k:>5} {ms:>9} {sec if top_k > 1 else '-':>5} {mc:>7} | {s['precision']:>9.0%} {s['recall']:>7.0%} {f1:>5.2f} | {m['precision']:.0%}/{m['recall']:.0%}"
        )


if __name__ == "__main__":
    main()
