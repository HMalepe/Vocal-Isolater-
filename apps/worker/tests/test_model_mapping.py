"""Slow: runs each real model on the 10s fixture and asserts our role mapping matches real output
names. `uv run pytest -m slow` (downloads weights, minutes on CPU)."""

from pathlib import Path

import pytest

from pipeline import models
from pipeline.separator import run_model

pytestmark = pytest.mark.slow

ALL = [
    models.VOCALS_2STEM,
    models.VOCALS_MEL,
    models.DEMUCS_4,
    models.DEMUCS_6,
    models.DEREVERB,
    models.DENOISE,
    models.KARAOKE,
]


@pytest.mark.parametrize("spec", ALL, ids=lambda s: s.filename)
def test_real_output_names_map_to_declared_roles(spec: models.ModelSpec, clip: Path, tmp_path: Path) -> None:
    roles = run_model(spec, clip, tmp_path)
    assert set(roles) == set(spec.roles.values())
    assert all(p.exists() and p.stat().st_size > 1000 for p in roles.values())
