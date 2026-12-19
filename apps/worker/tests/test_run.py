"""Orchestrator behaviour with the model layer stubbed (fast)."""

from pathlib import Path

import pytest
import soundfile as sf

from pipeline import run as run_mod
from pipeline import stages
from pipeline.errors import InvalidAudio
from pipeline.options import JobOptions


@pytest.fixture
def stub_models(monkeypatch: pytest.MonkeyPatch, clip: Path):
    calls: list[str] = []
    data, sr = sf.read(str(clip), dtype="float32")

    def fake_run_model(model, input_path, outdir):
        calls.append(model.filename)
        outdir.mkdir(parents=True, exist_ok=True)
        out = {}
        for role in model.roles.values():
            p = outdir / f"{role}.wav"
            sf.write(str(p), data * 0.5, sr, subtype="FLOAT")
            out[role] = p
        return out

    monkeypatch.setattr(stages, "run_model", fake_run_model)
    return calls


def kinds(result) -> set[str]:
    return {s["kind"] for s in result.stems}


def test_plan_orders_active_stages() -> None:
    assert run_mod.plan(JobOptions()) == ["ingest", "separate", "encode"]
    assert run_mod.plan(JobOptions(polish="studio", split_lead=True)) == [
        "ingest",
        "separate",
        "polish",
        "split",
        "encode",
    ]


def test_default_both_outputs(stub_models, clip: Path, tmp_path: Path) -> None:
    events: list[tuple[str, int]] = []
    r = run_mod.run_pipeline(clip, tmp_path, JobOptions(), lambda s, p: events.append((s, p)))
    assert kinds(r) == {"original", "vocals", "instrumental"}
    assert events[-1] == ("done", 100)
    assert [p for _, p in events] == sorted(p for _, p in events)
    assert len(stub_models) == 1


def test_studio_polish_and_split_chain_models_once_each(stub_models, clip: Path, tmp_path: Path) -> None:
    r = run_mod.run_pipeline(clip, tmp_path, JobOptions(polish="studio", split_lead=True))
    assert {"vocals", "vocals_polished", "lead", "backing", "instrumental"} <= kinds(r)
    assert len(stub_models) == len(set(stub_models)) == 4  # no model is ever run twice


def test_instrumental_only(stub_models, clip: Path, tmp_path: Path) -> None:
    r = run_mod.run_pipeline(clip, tmp_path, JobOptions(mode="instrumental"))
    assert kinds(r) == {"original", "instrumental"}


def test_six_stems_adds_instrument_stems_and_mix(stub_models, clip: Path, tmp_path: Path) -> None:
    r = run_mod.run_pipeline(clip, tmp_path, JobOptions(stems=6))
    assert {"drums", "bass", "other", "guitar", "piano", "instrumental", "vocals"} <= kinds(r)


def test_invalid_audio_surfaces_typed_error(stub_models, tmp_path: Path) -> None:
    bad = tmp_path / "x.mp3"
    bad.write_text("nope")
    with pytest.raises(InvalidAudio) as e:
        run_mod.run_pipeline(bad, tmp_path / "w", JobOptions())
    assert e.value.code == "INVALID_AUDIO"
