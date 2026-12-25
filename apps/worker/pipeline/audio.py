"""ffmpeg / ffprobe helpers, peaks, loudness."""

import json
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

from .errors import InvalidAudio, PipelineError, StageTimeout


def run(cmd: list[str], *, timeout: float, stage: str) -> subprocess.CompletedProcess[str]:
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=True)
    except subprocess.TimeoutExpired as e:
        raise StageTimeout(f"{cmd[0]} timed out", stage=stage) from e
    except subprocess.CalledProcessError as e:
        raise PipelineError(f"{cmd[0]} failed: {e.stderr[-400:]}", stage=stage) from e


def probe(path: Path) -> dict:
    """Return duration/sample_rate/format/size, or raise InvalidAudio for non-audio files."""
    try:
        out = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-print_format",
                "json",
                "-show_format",
                "-show_streams",
                str(path),
            ],
            capture_output=True,
            text=True,
            timeout=30,
            check=True,
        ).stdout
        info = json.loads(out)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired, json.JSONDecodeError) as e:
        raise InvalidAudio("ffprobe could not read the file", stage="ingest") from e
    audio = [s for s in info.get("streams", []) if s.get("codec_type") == "audio"]
    if not audio:
        raise InvalidAudio("no audio stream", stage="ingest")
    try:
        duration = float(info["format"].get("duration") or audio[0].get("duration"))
    except (TypeError, ValueError, KeyError) as e:
        raise InvalidAudio("unknown duration", stage="ingest") from e
    if duration <= 0:
        raise InvalidAudio("empty audio", stage="ingest")
    return {
        "duration": duration,
        "sample_rate": int(audio[0].get("sample_rate", 0) or 0),
        "format": info["format"].get("format_name", "unknown"),
        "size": int(info["format"].get("size", 0) or path.stat().st_size),
    }


def to_wav24(src: Path, dst: Path) -> Path:
    run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(src), "-c:a", "pcm_s24le", str(dst)],
        timeout=300,
        stage="encode",
    )
    return dst


def to_mp3_320(src: Path, dst: Path) -> Path:
    run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(src),
            "-c:a",
            "libmp3lame",
            "-b:a",
            "320k",
            str(dst),
        ],
        timeout=300,
        stage="encode",
    )
    return dst


def loudnorm(src: Path, dst: Path, target_lufs: float = -14.0) -> Path:
    """Single-pass EBU R128 normalisation to the target integrated loudness."""
    run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(src),
            "-af",
            f"loudnorm=I={target_lufs}:TP=-1.0:LRA=11",
            "-ar",
            "44100",
            "-c:a",
            "pcm_f32le",
            str(dst),
        ],
        timeout=300,
        stage="polish",
    )
    return dst


def measure_lufs(path: Path) -> float:
    import pyloudnorm as pyln

    data, sr = sf.read(str(path), always_2d=True)
    return float(pyln.Meter(sr).integrated_loudness(data))


def rms_dbfs(path: Path) -> float:
    data, _ = sf.read(str(path), always_2d=True, dtype="float32")
    return float(20 * np.log10(max(1e-9, np.sqrt(np.mean(np.square(data))))))


def peaks(path: Path, points: int = 2000) -> list[list[float]]:
    """min/max pairs, `points` of them, normalised to the file's own range for display."""
    data, _ = sf.read(str(path), always_2d=True, dtype="float32")
    mono = data.mean(axis=1)
    n = len(mono)
    if n == 0:
        return [[0.0, 0.0]] * points
    edges = np.linspace(0, n, points + 1, dtype=np.int64)
    out: list[list[float]] = []
    for a, b in zip(edges[:-1], edges[1:], strict=True):
        seg = mono[a : max(b, a + 1)]
        out.append([round(float(seg.min()), 4), round(float(seg.max()), 4)])
    return out
