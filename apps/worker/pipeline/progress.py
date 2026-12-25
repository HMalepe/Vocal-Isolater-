"""Weighted stage progress → a single 0-100 number (docs/AUDIO_PIPELINE.md)."""

from collections.abc import Callable
from dataclasses import dataclass

# (status name used by the job lifecycle, weight)
WEIGHTS: dict[str, int] = {"ingest": 5, "separate": 50, "polish": 20, "split": 15, "drumsplit": 20, "encode": 10}
STATUS = {
    "ingest": "downloading",
    "separate": "separating",
    "polish": "polishing",
    "split": "splitting",
    "drumsplit": "drumsplit",
    "encode": "encoding",
}

ProgressFn = Callable[[str, int], None]  # (status, overall_percent)


@dataclass
class ProgressTracker:
    """Active stages share 100 points in proportion to their weights."""

    stages: list[str]
    emit: ProgressFn

    def __post_init__(self) -> None:
        total = sum(WEIGHTS[s] for s in self.stages)
        self._start: dict[str, float] = {}
        self._span: dict[str, float] = {}
        acc = 0.0
        for s in self.stages:
            self._start[s] = acc
            self._span[s] = 100 * WEIGHTS[s] / total
            acc += self._span[s]

    def begin(self, stage: str) -> None:
        self.emit(STATUS[stage], round(self._start[stage]))

    def update(self, stage: str, fraction: float) -> None:
        fraction = min(max(fraction, 0.0), 1.0)
        self.emit(STATUS[stage], round(self._start[stage] + self._span[stage] * fraction))

    def done(self) -> None:
        self.emit("done", 100)
