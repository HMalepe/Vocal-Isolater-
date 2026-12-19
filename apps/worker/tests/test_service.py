import io
import json
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pipeline.errors import InvalidAudio
from pipeline.run import PipelineResult
from service.api import Deps, create_app
from service.jobrunner import ThrottledStatus, run_job
from service.security import sign, verify
from service.store import JobStore, MemoryStatus

SECRET = "s3cret"


class Harness:
    def __init__(self, tmp: Path) -> None:
        self.store = JobStore(tmp / "jobs")
        self.status = MemoryStatus()
        self.spawned: list[str] = []
        self.cancelled: list[str] = []
        self.client = TestClient(
            create_app(
                Deps(
                    SECRET,
                    self.store,
                    self.status,
                    spawn=lambda j: (self.spawned.append(j), f"fc-{j[:4]}")[1],
                    cancel=self.cancelled.append,
                )
            )
        )

    def req(self, method: str, path: str, **kw):
        headers = {**sign(SECRET, method, path.split("?")[0]), **kw.pop("headers", {})}
        return self.client.request(method, path, headers=headers, **kw)

    def upload(self, name: str = "song.mp3", data: bytes = b"abc", options: dict | None = None):
        return self.req(
            "POST", "/jobs", files={"file": (name, io.BytesIO(data))}, data={"options": json.dumps(options or {})}
        )


@pytest.fixture
def h(tmp_path: Path) -> Harness:
    return Harness(tmp_path)


# --- security ---
def test_signature_roundtrip_and_tamper() -> None:
    hdr = sign(SECRET, "GET", "/jobs", 1000)
    assert verify(SECRET, "GET", "/jobs", hdr["x-timestamp"], hdr["x-signature"], now=1010)
    assert not verify(SECRET, "POST", "/jobs", hdr["x-timestamp"], hdr["x-signature"], now=1010)  # method bound
    assert not verify(SECRET, "GET", "/jobs/x", hdr["x-timestamp"], hdr["x-signature"], now=1010)  # path bound
    assert not verify("other", "GET", "/jobs", hdr["x-timestamp"], hdr["x-signature"], now=1010)
    assert not verify(SECRET, "GET", "/jobs", hdr["x-timestamp"], hdr["x-signature"], now=1000 + 301)  # replay window
    assert not verify("", "GET", "/jobs", "1", "x")


def test_unsigned_and_badly_signed_requests_are_401(h: Harness) -> None:
    assert h.client.get("/jobs").status_code == 401
    bad = {"x-timestamp": str(int(time.time())), "x-signature": "0" * 64}
    assert h.client.get("/jobs", headers=bad).status_code == 401
    assert h.client.get("/healthz").status_code == 200


# --- create / read ---
def test_create_job_stores_file_spawns_and_returns_202(h: Harness) -> None:
    r = h.upload(options={"polish": "studio"})
    assert r.status_code == 202
    job_id = r.json()["jobId"]
    assert h.spawned == [job_id]
    meta = h.store.read_meta(job_id)
    assert meta["options"]["polish"] == "studio" and meta["status"] == "queued"
    assert (h.store.dir(job_id) / "input.mp3").read_bytes() == b"abc"
    assert h.status.get(job_id)["call_id"].startswith("fc-")
    got = h.req("GET", f"/jobs/{job_id}").json()
    assert got["status"] == "queued" and got["filename"] == "song.mp3"


@pytest.mark.parametrize(
    "name,data,opts,code",
    [
        ("song.exe", b"x", {}, 415),
        ("song.mp3", b"", {}, 422),
        ("song.mp3", b"x", {"polish": "extreme"}, 422),
        ("song.mp3", b"x", {"bogus": 1}, 422),
    ],
)
def test_create_job_validation(h: Harness, name, data, opts, code) -> None:
    assert h.upload(name, data, opts).status_code == code
    assert h.spawned == []


def test_upload_size_limit(h: Harness, monkeypatch: pytest.MonkeyPatch) -> None:
    import service.api as api

    monkeypatch.setattr(api, "MAX_UPLOAD_BYTES", 10)
    assert h.upload(data=b"x" * 11).status_code == 413
    assert list(h.store.root.iterdir()) == []  # partial upload cleaned up


def test_unknown_and_malformed_job_ids_404(h: Harness) -> None:
    assert h.req("GET", "/jobs/" + "0" * 32).status_code == 404
    assert h.req("GET", "/jobs/../etc").status_code in (404, 422)
    assert h.req("GET", "/jobs/not-hex").status_code == 404


# --- run + serve results ---
def fake_pipeline(result_files: dict[str, bytes], fail: Exception | None = None):
    def fn(input_path, work, options, on_progress, job_id):
        on_progress("separating", 40)
        if fail:
            raise fail
        (work / "out" / "stems").mkdir(parents=True)
        (work / "out" / "peaks").mkdir(parents=True)
        stems = []
        for kind, blob in result_files.items():
            for fmt in ("mp3", "wav"):
                p = work / "out" / "stems" / f"{kind}.{fmt}"
                p.write_bytes(blob)
                stems.append({"kind": kind, "format": fmt, "path": p, "duration_s": 1.0})
            (work / "out" / "peaks" / f"{kind}.json").write_text("[[0,0]]")
        return PipelineResult(stems, {"duration": 1.0}, 120.0, "A minor", {"ingest": 0.1})

    return fn


def test_run_job_success_then_serve_stems_and_zip(h: Harness) -> None:
    job_id = h.upload().json()["jobId"]
    run_job(h.store, h.status, job_id, pipeline_fn=fake_pipeline({"vocals": b"VOC", "instrumental": b"INS"}))
    j = h.req("GET", f"/jobs/{job_id}").json()
    assert j["status"] == "done" and j["progress"] == 100 and j["bpm"] == 120.0 and j["key"] == "A minor"
    assert {(s["kind"], s["format"]) for s in j["stems"]} >= {("vocals", "mp3"), ("instrumental", "wav")}
    assert not (h.store.dir(job_id) / "work").exists()  # scratch cleaned up
    r = h.req("GET", f"/jobs/{job_id}/stems/vocals.mp3")
    assert r.content == b"VOC" and r.headers["content-type"] == "audio/mpeg"
    assert h.req("GET", f"/jobs/{job_id}/peaks/vocals").json() == [[0, 0]]
    z = h.req("GET", f"/jobs/{job_id}/zip?format=mp3")
    assert z.status_code == 200 and z.content[:2] == b"PK"
    assert h.req("GET", f"/jobs/{job_id}/stems/..%2Fmeta.json").status_code in (404, 422)
    assert h.req("GET", f"/jobs/{job_id}/stems/meta.json").status_code == 404


def test_range_request_supported_for_seeking(h: Harness) -> None:
    job_id = h.upload().json()["jobId"]
    run_job(h.store, h.status, job_id, pipeline_fn=fake_pipeline({"vocals": b"0123456789"}))
    r = h.req("GET", f"/jobs/{job_id}/stems/vocals.mp3", headers={"range": "bytes=2-4"})
    assert r.status_code == 206 and r.content == b"234"


def test_pipeline_error_marks_failed_with_friendly_message(h: Harness) -> None:
    job_id = h.upload().json()["jobId"]
    run_job(h.store, h.status, job_id, pipeline_fn=fake_pipeline({}, fail=InvalidAudio("bad")))
    j = h.req("GET", f"/jobs/{job_id}").json()
    assert j["status"] == "failed" and j["error_code"] == "INVALID_AUDIO"
    assert "MP3, WAV or FLAC" in j["error_message"]


def test_unexpected_crash_never_leaves_job_stuck(h: Harness) -> None:
    job_id = h.upload().json()["jobId"]
    run_job(h.store, h.status, job_id, pipeline_fn=fake_pipeline({}, fail=RuntimeError("cuda oom")))
    j = h.req("GET", f"/jobs/{job_id}").json()
    assert j["status"] == "failed" and j["error_code"] == "UNKNOWN"
    assert "cuda" not in j["error_message"]  # internals not leaked to the UI


def test_cancel_and_delete(h: Harness) -> None:
    job_id = h.upload().json()["jobId"]
    assert h.req("POST", f"/jobs/{job_id}/cancel").json() == {"status": "canceled"}
    assert h.cancelled and h.store.read_meta(job_id)["status"] == "canceled"
    assert h.req("DELETE", f"/jobs/{job_id}").status_code == 204
    assert h.req("GET", f"/jobs/{job_id}").status_code == 404


def test_list_jobs_newest_first(h: Harness) -> None:
    a = h.upload().json()["jobId"]
    time.sleep(0.01)
    b = h.upload().json()["jobId"]
    assert [j["id"] for j in h.req("GET", "/jobs").json()["jobs"]] == [b, a]


# --- housekeeping ---
def test_purge_removes_only_old_jobs(h: Harness) -> None:
    old = h.upload().json()["jobId"]
    new = h.upload().json()["jobId"]
    meta = h.store.read_meta(old)
    meta["created_at"] = time.time() - 31 * 86400
    h.store.write_meta(old, meta)
    assert h.store.purge_older_than() == [old]
    assert h.store.exists(new) and not h.store.exists(old)


def test_status_writes_throttled_to_one_per_second() -> None:
    backend, now = MemoryStatus(), [0.0]
    writes: list[int] = []
    orig = backend.set
    backend.set = lambda j, v: (writes.append(v["progress"]), orig(j, v))[1]  # type: ignore[method-assign]
    t = ThrottledStatus(backend, "j", {}, clock=lambda: now[0])
    for i, ts in enumerate([0.0, 0.2, 0.5, 1.1, 1.3, 2.2]):
        now[0] = ts
        t("separating", i)
    t("failed", 100)  # terminal states are always written
    assert writes == [0, 3, 5, 100]


# --- CORS for direct browser uploads ---
def cors_client(tmp_path: Path, origins: tuple[str, ...]) -> TestClient:
    return TestClient(
        create_app(
            Deps(
                SECRET,
                JobStore(tmp_path / "j"),
                MemoryStatus(),
                spawn=lambda j: "fc",
                cancel=lambda c: None,
                allowed_origins=origins,
            )
        )
    )


def test_preflight_allowed_only_for_configured_origin(tmp_path: Path) -> None:
    c = cors_client(tmp_path, ("https://stems.example.com",))
    ok = c.options(
        "/jobs",
        headers={
            "origin": "https://stems.example.com",
            "access-control-request-method": "POST",
            "access-control-request-headers": "x-signature,x-timestamp",
        },
    )
    assert ok.status_code == 200 and ok.headers["access-control-allow-origin"] == "https://stems.example.com"
    bad = c.options("/jobs", headers={"origin": "https://evil.example", "access-control-request-method": "POST"})
    assert "access-control-allow-origin" not in bad.headers


def test_cors_does_not_bypass_signature(tmp_path: Path) -> None:
    c = cors_client(tmp_path, ("https://stems.example.com",))
    r = c.post("/jobs", headers={"origin": "https://stems.example.com"}, files={"file": ("a.mp3", io.BytesIO(b"x"))})
    assert r.status_code == 401


def test_cors_disabled_by_default(tmp_path: Path) -> None:
    c = cors_client(tmp_path, ())
    r = c.options("/jobs", headers={"origin": "https://x.example", "access-control-request-method": "POST"})
    assert "access-control-allow-origin" not in r.headers
