from pathlib import Path

import pytest

FIXTURE = Path(__file__).parent / "fixtures" / "clip10s.wav"


@pytest.fixture
def clip() -> Path:
    return FIXTURE
