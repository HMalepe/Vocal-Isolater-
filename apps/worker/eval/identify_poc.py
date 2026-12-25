"""Step 1 of docs/INSTRUMENT_TIMELINE.docx: can CLAP name the instruments in separated stems?

Throwaway proof, not shipped code. For each song it cuts an excerpt, separates 6 stems
(htdemucs_6s), scores 5 s windows of every non-vocal stem with CLAP against that stem's labels,
merges neighbouring windows into segments, and compares the named instruments with the
line-up you wrote down. It also scores the *full mix* against all labels as a baseline.

    uv sync --group ml --group identify
    .venv/bin/python eval/identify_poc.py eval/songs.csv        # see eval/songs.example.csv
"""

import argparse
import csv
import json
import subprocess
import sys
import tempfile
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# NOT laion/larger_clap_music (the model first named in the spec): its hosted weights give identical scores
# for every input (checked with a hash-verified download on two transformers versions). Apache-2.0, works:
CLAP_ID = "laion/larger_clap_general"
SR = 48_000  # CLAP's sample rate

# Starting label set from the spec. Check "log drum" on real amapiano: it may land in drums/other.
LABELS: dict[str, list[str]] = {
    "drums": ["drum kit", "drum machine", "shaker", "congas"],
    "bass": ["electric bass", "synth bass", "double bass", "log drum"],
    "guitar": ["acoustic guitar", "clean electric guitar", "distorted electric guitar", "slide guitar"],
    "piano": ["acoustic piano", "electric piano"],
    "other": ["strings", "brass", "saxophone", "flute", "synth pad", "synth lead", "organ"],
}
ALL_LABELS = [lab for labs in LABELS.values() for lab in labs]


# ---- pure helpers (unit-tested, no model needed) ---------------------------------------------
@dataclass
class Segment:
    stem: str
    label: str
    start_s: float
    end_s: float
    score: float

    def to_json(self) -> dict:
        return {
            "stem": self.stem,
            "label": self.label,
            "startS": self.start_s,
            "endS": self.end_s,
            "score": round(self.score, 3),
        }


def windows(y: np.ndarray, sr: int, win_s: float = 5.0) -> list[tuple[float, np.ndarray]]:
    """Non-overlapping windows; a short tail (< half a window) is dropped."""
    n = int(win_s * sr)
    out = []
    for i in range(0, len(y), n):
        chunk = y[i : i + n]
        if len(chunk) >= n // 2:
            out.append((i / sr, chunk))
    return out


def is_silent(chunk: np.ndarray, floor_db: float = -50.0) -> bool:
    rms = float(np.sqrt(np.mean(np.square(chunk)))) if len(chunk) else 0.0
    return rms < 10 ** (floor_db / 20)


def merge_segments(wins: list[tuple[float, float, str, float]], stem: str) -> list[Segment]:
    """(start, end, label, score) windows in time order → segments; only touching same-label windows merge."""
    segs: list[Segment] = []
    counts: list[int] = []
    for start, end, label, score in wins:
        if segs and segs[-1].label == label and abs(segs[-1].end_s - start) < 1e-6:
            n = counts[-1]
            segs[-1].score = (segs[-1].score * n + score) / (n + 1)
            segs[-1].end_s = end
            counts[-1] = n + 1
        else:
            segs.append(Segment(stem, label, start, end, score))
            counts.append(1)
    return segs


def detected_labels(segs: list[Segment], min_seconds: float) -> set[str]:
    """Labels heard for at least `min_seconds` in total (ignores one-window flickers)."""
    total: dict[str, float] = defaultdict(float)
    for s in segs:
        total[s.label] += s.end_s - s.start_s
    return {lab for lab, t in total.items() if t >= min_seconds}


def score_song(expected: set[str], detected: set[str]) -> dict:
    return {
        "hits": sorted(expected & detected),
        "misses": sorted(expected - detected),
        "false_alarms": sorted(detected - expected),
    }


def summarise(results: list[dict]) -> dict:
    hits = sum(len(r["hits"]) for r in results)
    miss = sum(len(r["misses"]) for r in results)
    fa = sum(len(r["false_alarms"]) for r in results)
    return {
        "hits": hits,
        "misses": miss,
        "false_alarms": fa,
        "precision": hits / (hits + fa) if hits + fa else 0.0,  # of the instruments it NAMED, how many were right
        "recall": hits / (hits + miss) if hits + miss else 0.0,
    }  # of the real instruments, how many it found


# ---- model-dependent parts -------------------------------------------------------------------
def _emb(x):
    """transformers 4.x returns a tensor, 5.x an output object whose pooler_output is the projected embedding."""
    return x if hasattr(x, "norm") else x.pooler_output


class Clap:
    def __init__(self, model_id: str = CLAP_ID) -> None:
        import torch
        from transformers import ClapModel, ClapProcessor

        self.torch = torch
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = ClapModel.from_pretrained(model_id).to(self.device).eval()
        self.proc = ClapProcessor.from_pretrained(model_id)
        self._text: dict[tuple[str, ...], torch.Tensor] = {}
        probe = self.text(["drum kit", "organ", "white noise", "a person speaking"]).cpu().numpy()
        if embeddings_collapsed(probe):
            raise RuntimeError(
                f"{model_id} gives the same embedding for different prompts: refusing to score with a broken model"
            )

    def text(self, labels: list[str]):
        key = tuple(labels)
        if key not in self._text:
            with self.torch.no_grad():
                t = self.proc(text=[f"This is a sound of {lab}." for lab in labels], return_tensors="pt", padding=True)
                t = {k: v.to(self.device) for k, v in t.items()}
                f = _emb(self.model.get_text_features(**t))
            self._text[key] = self.torch.nn.functional.normalize(f, dim=-1)
        return self._text[key]

    def score(self, chunks: list[np.ndarray], labels: list[str]) -> np.ndarray:
        """(n_windows, n_labels) softmax scores, plus raw cosine in `last_cos`."""
        with self.torch.no_grad():
            a = self.proc.feature_extractor(
                chunks, sampling_rate=SR, return_tensors="pt"
            )  # stable across transformers versions
            a = {k: v.to(self.device) for k, v in a.items()}
            af = self.torch.nn.functional.normalize(_emb(self.model.get_audio_features(**a)), dim=-1)
            cos = af @ self.text(labels).T
            self.last_cos = cos.cpu().numpy()
            return (self.model.logit_scale_a.exp() * cos).softmax(dim=-1).cpu().numpy()


def embeddings_collapsed(text_emb: np.ndarray, limit: float = 0.98) -> bool:
    """True if different prompts get (almost) the same embedding: the model is broken, scores would be noise."""
    n = text_emb / np.linalg.norm(text_emb, axis=1, keepdims=True)
    off = (n @ n.T)[np.triu_indices(len(n), 1)]
    return bool(len(off) and off.max() >= limit)


def to_mono_48k(path: Path) -> np.ndarray:
    import librosa

    y, sr = sf.read(str(path), dtype="float32", always_2d=True)
    y = y.mean(axis=1)
    return librosa.resample(y, orig_sr=sr, target_sr=SR) if sr != SR else y


def label_windows(clap: Clap, y: np.ndarray, labels: list[str], min_score: float, min_cos: float):
    """→ [(start, end, label, score)] for non-silent windows that clear both thresholds, + diagnostics."""
    wins = [(t, c) for t, c in windows(y, SR) if not is_silent(c)]
    if not wins:
        return [], {"windows": 0, "kept": 0, "mean_cos": None, "dump": []}
    probs = clap.score([c for _, c in wins], labels)
    cos = clap.last_cos
    out, raw, dump = [], [], []
    for i, (t, c) in enumerate(wins):
        dump.append({"t": float(t), "end": float(t + len(c) / SR), "probs": probs[i].tolist(), "cos": cos[i].tolist()})
        j = int(np.argmax(probs[i]))
        top2 = np.argsort(-probs[i])[:2]
        raw.append(
            f"{t:5.0f}s  top {labels[top2[0]]:<24} p={probs[i][top2[0]]:.2f} cos={cos[i][top2[0]]:.2f}"
            + (f" | 2nd {labels[top2[1]]} p={probs[i][top2[1]]:.2f}" if len(top2) > 1 else "")
        )
        if probs[i][j] >= min_score and cos[i][j] >= min_cos:  # CLAP always ranks something first: drop weak
            out.append((t, t + len(c) / SR, labels[j], float(probs[i][j])))
    return out, {
        "windows": len(wins),
        "kept": len(out),
        "mean_cos": float(cos.max(axis=1).mean()),
        "raw": raw,
        "dump": dump,
    }


def excerpt(src: Path, start: float, seconds: float, dst: Path) -> Path:
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-ss",
            str(start),
            "-t",
            str(seconds),
            "-i",
            str(src),
            "-ac",
            "2",
            "-ar",
            "44100",
            "-c:a",
            "pcm_f32le",
            str(dst),
        ],
        check=True,
    )
    return dst


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "songs",
        type=Path,
        help="CSV with columns: file,start_s,expected  (expected = labels joined by ';', may be empty)",
    )
    ap.add_argument("--seconds", type=float, default=90, help="excerpt length per song")
    ap.add_argument("--min-score", type=float, default=0.5, help="softmax share a window's top label must reach")
    ap.add_argument(
        "--min-cos",
        type=float,
        default=0.28,
        help="raw cosine floor (CLAP only ranks, so low absolute scores are noise)",
    )
    ap.add_argument("--mix-min-score", type=float, default=0.2, help="same, for the all-label full-mix baseline")
    ap.add_argument("--min-seconds", type=float, default=10, help="a label must be heard this long in total to count")
    ap.add_argument("--resume", action="store_true", help="skip songs already saved in <out>/identify_windows.jsonl")
    ap.add_argument("--model", default=CLAP_ID, help="Hugging Face CLAP model id")
    ap.add_argument("--out", type=Path, default=Path("eval/out"))
    ap.add_argument(
        "--verbose", action="store_true", help="print every window's top-2 labels, softmax and raw cosine (for tuning)"
    )
    a = ap.parse_args()

    from pipeline.models import DEMUCS_6
    from pipeline.separator import run_model

    clap = Clap(a.model)
    a.out.mkdir(parents=True, exist_ok=True)
    rows = list(csv.DictReader(a.songs.open()))
    ckpt = a.out / "identify_windows.jsonl"
    done = {json.loads(line)["song"] for line in ckpt.open()} if a.resume and ckpt.exists() else set()
    per_song, per_song_mix, report = [], [], []
    all_segments: dict[str, list[dict]] = {}
    for row in rows:
        src = Path(row["file"])
        if src.name in done:
            print(f"skip {src.name} (already in checkpoint)")
            continue
        expected = {e.strip() for e in (row.get("expected") or "").split(";") if e.strip()}
        unknown = expected - set(ALL_LABELS)
        if unknown:
            sys.exit(f"{src.name}: unknown expected label(s) {sorted(unknown)}; allowed: {ALL_LABELS}")
        with tempfile.TemporaryDirectory() as td:
            wav = excerpt(src, float(row.get("start_s") or 0), a.seconds, Path(td) / "ex.wav")
            stems = run_model(DEMUCS_6, wav, Path(td) / "stems")
            segs: list[Segment] = []
            diag = {}
            for stem, labels in LABELS.items():
                wins, diag[stem] = label_windows(clap, to_mono_48k(stems[stem]), labels, a.min_score, a.min_cos)
                segs += merge_segments(wins, stem)
            mix_wins, mix_diag = label_windows(clap, to_mono_48k(wav), ALL_LABELS, a.mix_min_score, a.min_cos)
            mix_segs = merge_segments(mix_wins, "mix")
        det, det_mix = detected_labels(segs, a.min_seconds), detected_labels(mix_segs, a.min_seconds)
        all_segments[src.name] = [s.to_json() for s in segs]
        with ckpt.open(
            "a"
        ) as f:  # raw window scores: lets eval/identify_rescore.py try other rules without re-running models
            f.write(
                json.dumps(
                    {
                        "song": src.name,
                        "expected": sorted(expected),
                        "labels": LABELS,
                        "all_labels": ALL_LABELS,
                        "stems": {k: d["dump"] for k, d in diag.items()},
                        "mix": mix_diag["dump"],
                    }
                )
                + "\n"
            )
        line = f"\n## {src.name}\n- per-stem named: {sorted(det) or 'nothing'}\n- full-mix baseline named: {sorted(det_mix) or 'nothing'}"
        if expected:
            r, rm = score_song(expected, det), score_song(expected, det_mix)
            per_song.append(r)
            per_song_mix.append(rm)
            line += f"\n- expected: {sorted(expected)}\n- per-stem: hits {r['hits']} · misses {r['misses']} · false alarms {r['false_alarms']}"
            line += f"\n- full mix: hits {rm['hits']} · misses {rm['misses']} · false alarms {rm['false_alarms']}"
        if a.verbose:
            for k, d in diag.items():
                line += (
                    f"\n  [{k}] mean best cosine {d['mean_cos']}"
                    if d["mean_cos"] is not None
                    else f"\n  [{k}] all windows silent"
                )
                line += "".join(f"\n    {x}" for x in d.get("raw", []))
        line += "\n- windows kept / scored: " + ", ".join(f"{k} {d['kept']}/{d['windows']}" for k, d in diag.items())
        for s in sorted(segs, key=lambda s: (s.stem, s.start_s)):
            line += f"\n  - {s.stem:<6} {s.label:<24} {s.start_s:5.0f}-{s.end_s:<4.0f}s  score {s.score:.2f}"
        print(line)
        report.append(line)
    if per_song:
        tot, mix = summarise(per_song), summarise(per_song_mix)
        verdict = (
            f"\n# Summary over {len(per_song)} songs\n"
            f"- per-stem: precision {tot['precision']:.0%} (of instruments named, share correct) · recall {tot['recall']:.0%} · "
            f"hits {tot['hits']} misses {tot['misses']} false alarms {tot['false_alarms']}\n"
            f"- full mix: precision {mix['precision']:.0%} · recall {mix['recall']:.0%}\n"
            f"- spec bar: ≥70% of named instruments right → {'PASS' if tot['precision'] >= 0.7 else 'NOT YET'}"
        )
        print(verdict)
        report.append(verdict)
    (a.out / "identify_report.md").write_text("\n".join(report))
    (a.out / "identify_segments.json").write_text(json.dumps(all_segments, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
