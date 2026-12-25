import io
import json
import logging
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pipeline import run as run_mod
from pipeline import stages
from pipeline.errors import StageTimeout
from pipeline.options import JobOptions
from service.api import STALE_ACTIVE_S, STALE_QUEUED_S, Deps, create_app
from service.logging_setup import JsonFormatter
from service.security import sign
from service.store import JobStore, MemoryStatus

SECRET = "s3cret"


class Rig:
    def __init__(self, tmp: Path) -> None:
        self.store, self.status = JobStore(tmp / "jobs"), MemoryStatus()
        self.t = time.time()
        self.client = TestClient(
            create_app(
                Deps(SECRET, self.store, self.status, spawn=lambda j: "fc-1", cancel=lambda c: None, now=lambda: self.t)
            )
        )

    def req(self, method: str, path: str, **kw):
        return self.client.request(method, path, headers=sign(SECRET, method, path), **kw)

    def new_job(self) -> str:
        r = self.req("POST", "/jobs", files={"file": ("a.mp3", io.BytesIO(b"abc"))}, data={"options": "{}"})
        return r.json()["jobId"]


@pytest.fixture
def rig(tmp_path: Path) -> Rig:
    return Rig(tmp_path)


def test_dead_processing_job_is_reported_failed_not_stuck(rig: Rig) -> None:
    job = rig.new_job()
    rig.status.set(job, {"status": "separating", "progress": 40, "updated_at": rig.t})
    assert rig.req("GET", f"/jobs/{job}").json()["status"] == "separating"  # healthy
    rig.t += STALE_ACTIVE_S + 1  # container was killed; no more updates
    j = rig.req("GET", f"/jobs/{job}").json()
    assert (j["status"], j["error_code"]) == ("failed", "TIMEOUT")
    assert "too long" in j["error_message"]
    assert rig.store.read_meta(job)["status"] == "failed"  # persisted, so the library agrees
    rig.t += 10
    assert rig.req("GET", f"/jobs/{job}").json()["status"] == "failed"  # stays failed


def test_queued_jobs_get_a_longer_grace_period(rig: Rig) -> None:
    job = rig.new_job()
    rig.t += STALE_ACTIVE_S + 60  # would kill an active job, but queued may wait for a cold GPU
    assert rig.req("GET", f"/jobs/{job}").json()["status"] == "queued"
    rig.t += STALE_QUEUED_S
    assert rig.req("GET", f"/jobs/{job}").json()["status"] == "failed"


def test_finished_jobs_are_never_marked_stale(rig: Rig) -> None:
    job = rig.new_job()
    meta = rig.store.read_meta(job)
    meta["status"] = "done"
    rig.store.write_meta(job, meta)
    rig.status.set(job, {"status": "done", "progress": 100, "updated_at": rig.t})
    rig.t += 10 * 86400
    assert rig.req("GET", f"/jobs/{job}").json()["status"] == "done"


def test_pipeline_stops_between_stages_when_over_budget(
    monkeypatch: pytest.MonkeyPatch, clip: Path, tmp_path: Path
) -> None:
    ticks = iter([0.0, 0.0, 999.0, 999.0, 999.0])  # start, ingest check ok, then budget blown
    monkeypatch.setattr(stages, "run_model", lambda *a, **k: pytest.fail("separation must not start"))
    with pytest.raises(StageTimeout) as e:
        run_mod.run_pipeline(clip, tmp_path, JobOptions(), budget_s=840, clock=lambda: next(ticks))
    assert e.value.code == "TIMEOUT"
    assert e.value.stage == "separate"
    assert "shorter track" in e.value.user_message


def test_json_formatter_merges_structured_messages_and_keeps_job_id() -> None:
    fmt = JsonFormatter()
    rec = logging.LogRecord(
        "stemcraft.job", logging.INFO, "f", 1, json.dumps({"job_id": "abc", "event": "done"}), None, None
    )
    out = json.loads(fmt.format(rec))
    assert out["job_id"] == "abc" and out["event"] == "done" and out["level"] == "info"
    plain = json.loads(fmt.format(logging.LogRecord("x", logging.WARNING, "f", 1, "hello", None, None)))
    assert plain["msg"] == "hello" and plain["level"] == "warning"


def test_pipeline_done_is_never_published_before_results_are_saved(rig: Rig, tmp_path: Path) -> None:
    """Regression: a poll between 'pipeline finished' and 'stems saved' must not see done."""
    from service.jobrunner import ThrottledStatus

    job = rig.new_job()
    report = ThrottledStatus(rig.status, job, {})
    report("done", 100)  # what run_pipeline emits as its last callback
    live = rig.status.get(job)
    assert (live["status"], live["progress"]) == ("encoding", 99)
    j = rig.req("GET", f"/jobs/{job}").json()
    assert j["status"] == "encoding" and j["stems"] == []

    # even if something else wrote done early, the API trusts the saved results, not the live flag
    rig.status.set(job, {"status": "done", "progress": 100, "updated_at": rig.t})
    assert rig.req("GET", f"/jobs/{job}").json()["status"] == "encoding"


def test_run_job_records_device_and_publishes_done_only_after_meta(rig: Rig) -> None:
    from service.jobrunner import run_job
    from tests.test_service import fake_pipeline

    job = rig.new_job()
    run_job(
        rig.store, rig.status, job, pipeline_fn=fake_pipeline({"vocals": b"V"}), extra_meta={"device": "NVIDIA A10G"}
    )
    j = rig.req("GET", f"/jobs/{job}").json()
    assert j["status"] == "done" and j["device"] == "NVIDIA A10G" and j["bpm"] == 120.0 and len(j["stems"]) == 2


def test_speed_knobs_reach_the_separator(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    import sys
    import types

    from pipeline import separator as sepmod
    from pipeline.models import VOCALS_2STEM

    seen: dict = {}

    class FakeSeparator:
        def __init__(self, **kw) -> None:
            seen.update(kw)

        def load_model(self, model_filename: str) -> None:
            seen["model"] = model_filename

    fake = types.ModuleType("audio_separator.separator")
    fake.Separator = FakeSeparator  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "audio_separator.separator", fake)
    monkeypatch.setattr(sepmod, "AUTOCAST", True)
    monkeypatch.setattr(sepmod, "OVERLAP", 2)
    sepmod._cache.clear()
    sepmod._get(VOCALS_2STEM, tmp_path)
    assert seen["use_autocast"] is True
    assert seen["mdxc_params"]["overlap"] == 2
    assert seen["model"] == VOCALS_2STEM.filename
    sepmod._cache.clear()


def test_reused_separator_writes_into_the_new_jobs_folder(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    """Regression: a warm container reuses the cached separator for the next job."""
    import sys
    import types

    from pipeline import separator as sepmod
    from pipeline.models import VOCALS_2STEM

    class Inner:
        output_dir = None

    class FakeSeparator:
        def __init__(self, output_dir: str, **kw) -> None:
            self.output_dir = output_dir
            self.model_instance = Inner()
            self.model_instance.output_dir = output_dir  # copied at construction, like the real library

        def load_model(self, model_filename: str) -> None:
            pass

    fake = types.ModuleType("audio_separator.separator")
    fake.Separator = FakeSeparator  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "audio_separator.separator", fake)
    sepmod._cache.clear()
    first, second = tmp_path / "job1", tmp_path / "job2"
    sepmod._get(VOCALS_2STEM, first)
    reused = sepmod._get(VOCALS_2STEM, second)
    assert reused.output_dir == str(second)
    assert reused.model_instance.output_dir == str(second)  # the one that actually writes files
    sepmod._cache.clear()
