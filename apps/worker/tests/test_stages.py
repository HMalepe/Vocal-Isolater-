from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

from pipeline import audio, stages
from pipeline.errors import InvalidAudio, ModelError, TooLong
from pipeline.models import DEMUCS_6, KARAOKE, label_of
from pipeline.options import JobOptions
from pipeline.separator import map_outputs

OPTS = JobOptions()


def test_label_parsing() -> None:
    assert label_of("clip10s_(Vocals)_model_bs_roformer_ep_317_sdr_12.9755.wav") == "vocals"
    assert label_of("clip10s_(No Reverb)_UVR-DeEcho-DeReverb.wav") == "no reverb"
    assert label_of("plain.wav") is None


def test_map_outputs_moves_and_names_by_role(tmp_path: Path) -> None:
    scratch, out = tmp_path / "raw", tmp_path / "out"
    scratch.mkdir()
    names = []
    for label in ["Vocals", "Drums", "Bass", "Other", "Guitar", "Piano"]:
        n = f"song_({label})_htdemucs_6s.wav"
        (scratch / n).write_bytes(b"x")
        names.append(n)
    out.mkdir()
    roles = map_outputs(DEMUCS_6, names, scratch, out)
    assert set(roles) == {"vocals", "drums", "bass", "other", "guitar", "piano"}
    assert all(p.exists() and p.parent == out for p in roles.values())


def test_map_outputs_rejects_unknown_label(tmp_path: Path) -> None:
    (tmp_path / "s_(Weird)_m.wav").write_bytes(b"x")
    with pytest.raises(ModelError):
        map_outputs(KARAOKE, ["s_(Weird)_m.wav"], tmp_path, tmp_path)


def test_ingest_normalises_to_44k_stereo_float(clip: Path, tmp_path: Path) -> None:
    out = stages.ingest(clip, tmp_path, OPTS)
    info = sf.info(str(out["normalized"]))
    assert (info.samplerate, info.channels, info.subtype) == (44100, 2, "FLOAT")
    assert out["original"].suffix == ".mp3"


def test_ingest_rejects_non_audio_renamed_mp3(tmp_path: Path) -> None:
    fake = tmp_path / "evil.mp3"
    fake.write_text("this is not audio at all")
    with pytest.raises(InvalidAudio):
        stages.ingest(fake, tmp_path / "w", OPTS)


def test_ingest_rejects_too_long(clip: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(stages, "MAX_DURATION_S", 5)
    with pytest.raises(TooLong):
        stages.ingest(clip, tmp_path, OPTS)


def test_peaks_shape_and_range(clip: Path) -> None:
    p = audio.peaks(clip)
    assert len(p) == 2000
    assert all(lo <= hi and -1.0 <= lo and hi <= 1.0 for lo, hi in p)


def test_key_estimation_recovers_a_minor() -> None:
    # A natural minor scale emphasis: A C E strongest
    chroma = np.full(12, 0.1)
    chroma[[9, 0, 4]] = [1.0, 0.8, 0.9]
    assert stages.estimate_key(chroma) == "A minor"


def test_analyse_finds_tempo_near_120(clip: Path) -> None:
    m = stages.analyse(clip)
    # kick every 0.5s = 120 BPM; accept octave errors common to beat trackers
    assert any(abs(m["bpm"] - t) < 4 for t in (60, 120, 240))
    assert isinstance(m["key"], str)


def test_encode_writes_wav24_mp3_and_peaks(clip: Path, tmp_path: Path) -> None:
    res = stages.encode({"vocals": clip, "original": clip}, tmp_path)
    kinds = {(r["kind"], r["format"]) for r in res}
    assert kinds == {("vocals", "wav"), ("vocals", "mp3"), ("original", "mp3")}
    assert sf.info(str(tmp_path / "stems" / "vocals.wav")).subtype == "PCM_24"
    assert (tmp_path / "peaks" / "vocals.json").exists()


def test_loudnorm_hits_target(clip: Path, tmp_path: Path) -> None:
    out = audio.loudnorm(clip, tmp_path / "n.wav", -14.0)
    assert abs(audio.measure_lufs(out) - (-14.0)) < 1.5
