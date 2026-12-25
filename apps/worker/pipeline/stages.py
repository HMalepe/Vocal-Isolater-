"""Pipeline stages. Each is (input, workdir, options) -> dict[str, Path] (analyse returns metrics)."""

import json
import shutil
from pathlib import Path

import numpy as np
import soundfile as sf

from . import audio
from .errors import TooLong
from .models import (
    DEMUCS_4,
    DEMUCS_6,
    DENOISE,
    DEREVERB,
    DRUMSEP,
    KARAOKE,
    VOCALS_2STEM,
    VOCALS_MEL,
)
from .options import MAX_DURATION_S, JobOptions
from .separator import run_model


def ingest(input_path: Path, workdir: Path, options: JobOptions) -> dict[str, Path]:
    """Validate with ffprobe, normalise to 44.1 kHz stereo float WAV, make an MP3 preview."""
    info = audio.probe(input_path)
    if info["duration"] > MAX_DURATION_S:
        raise TooLong(
            f"track is {info['duration'] / 60:.1f} min; the limit is {MAX_DURATION_S // 60}",
            stage="ingest",
        )
    out = workdir / "ingest"
    out.mkdir(parents=True, exist_ok=True)
    normalized = out / "normalized.wav"
    audio.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(input_path),
            "-vn",
            "-ac",
            "2",
            "-ar",
            "44100",
            "-c:a",
            "pcm_f32le",
            str(normalized),
        ],
        timeout=300,
        stage="ingest",
    )
    original = audio.to_mp3_320(normalized, out / "original.mp3")
    (out / "input_meta.json").write_text(json.dumps(info))
    return {"normalized": normalized, "original": original}


def _average(a: Path, b: Path, dst: Path) -> Path:
    x, sr = sf.read(str(a), dtype="float32", always_2d=True)
    y, _ = sf.read(str(b), dtype="float32", always_2d=True)
    n = min(len(x), len(y))
    sf.write(str(dst), (x[:n] + y[:n]) / 2, sr, subtype="FLOAT")
    return dst


def _sum_stems(paths: list[Path], dst: Path) -> Path:
    arrs = [sf.read(str(p), dtype="float32", always_2d=True) for p in paths]
    sr = arrs[0][1]
    n = min(len(a) for a, _ in arrs)
    mix = np.sum([a[:n] for a, _ in arrs], axis=0)
    sf.write(str(dst), mix, sr, subtype="FLOAT")
    return dst


def separate(normalized: Path, workdir: Path, options: JobOptions) -> dict[str, Path]:
    """Returns role→file: vocals + instrumental (+ drums/bass/other/guitar/piano for 4/6 stems)."""
    out = workdir / "separate"
    if options.stems == 2:
        primary = run_model(VOCALS_2STEM, normalized, out / "primary")
        if options.quality != "max":
            return primary
        # Ensemble: average two different vocal models (never the same model twice).
        secondary = run_model(VOCALS_MEL, normalized, out / "secondary")
        out.mkdir(parents=True, exist_ok=True)
        return {
            role: _average(primary[role], secondary[role], out / f"{role}.wav") for role in ("vocals", "instrumental")
        }
    model = DEMUCS_4 if options.stems == 4 else DEMUCS_6
    stems = run_model(model, normalized, out / "demucs")
    non_vocal = [p for r, p in stems.items() if r != "vocals"]
    stems["instrumental"] = _sum_stems(non_vocal, out / "instrumental.wav")
    return stems


def polish(vocals: Path, workdir: Path, options: JobOptions) -> Path:
    """Off → input unchanged. Light → de-reverb. Studio → de-reverb → denoise → −14 LUFS."""
    if options.polish == "off":
        return vocals
    out = workdir / "polish"
    current = run_model(DEREVERB, vocals, out / "dereverb")["clean"]
    if options.polish == "light":
        return current
    current = run_model(DENOISE, current, out / "denoise")["clean"]
    return audio.loudnorm(current, out / "vocals_polished.wav")


# A part quieter than this is the model producing "nothing" (e.g. a track with no cymbals): drop it
# rather than show an empty lane. Measured on a real hip-hop drum stem: kick -17, snare -34, hi-hat -37,
# toms -53, ride -62, crash -67 dBFS.
SILENT_PART_DB = -50.0


def split_drums(drums: Path, workdir: Path, options: JobOptions) -> dict[str, Path]:
    """Splits a drum stem into kick / snare / toms / hihat / ride / crash, dropping near-silent parts."""
    parts = run_model(DRUMSEP, drums, workdir / "drumsplit")
    return {kind: p for kind, p in parts.items() if audio.rms_dbfs(p) > SILENT_PART_DB}


def split_lead(vocals: Path, workdir: Path, options: JobOptions) -> dict[str, Path]:
    """Lead/backing split on the cleanest vocal available. Returns {'lead','backing'}."""
    return run_model(KARAOKE, vocals, workdir / "split")


_MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
_MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def estimate_key(chroma_mean: np.ndarray) -> str:
    """Krumhansl–Schmuckler: best correlation over 24 rotated profiles."""
    best, best_name = -2.0, "C major"
    for i in range(12):
        for profile, mode in ((_MAJOR, "major"), (_MINOR, "minor")):
            c = float(np.corrcoef(chroma_mean, np.roll(profile, i))[0, 1])
            if c > best:
                best, best_name = c, f"{_NOTES[i]} {mode}"
    return best_name


def analyse(path: Path, max_seconds: float = 120.0) -> dict:
    """BPM + key from (up to) the first two minutes of the given audio."""
    import librosa

    y, sr = librosa.load(str(path), sr=22050, mono=True, duration=max_seconds)
    tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
    chroma = librosa.feature.chroma_cqt(y=librosa.effects.harmonic(y), sr=sr).mean(axis=1)
    return {"bpm": round(float(np.atleast_1d(tempo)[0]), 1), "key": estimate_key(chroma)}


def encode(stems: dict[str, Path], outdir: Path) -> list[dict]:
    """WAV 24-bit + MP3 320 + peaks JSON for each stem. `original` is MP3-only."""
    (outdir / "stems").mkdir(parents=True, exist_ok=True)
    (outdir / "peaks").mkdir(parents=True, exist_ok=True)
    results: list[dict] = []
    for kind, src in stems.items():
        duration = round(sf.info(str(src)).duration, 3)
        formats = ["mp3"] if kind == "original" else ["wav", "mp3"]
        for fmt in formats:
            dst = outdir / "stems" / f"{kind}.{fmt}"
            if src.suffix == f".{fmt}" and kind == "original":
                shutil.copyfile(src, dst)
            elif fmt == "wav":
                audio.to_wav24(src, dst)
            else:
                audio.to_mp3_320(src, dst)
            results.append({"kind": kind, "format": fmt, "path": dst, "duration_s": duration})
        peaks_path = outdir / "peaks" / f"{kind}.json"
        peaks_path.write_text(json.dumps(audio.peaks(src)))
        for r in results:
            if r["kind"] == kind:
                r["peaks_path"] = peaks_path
    return results
