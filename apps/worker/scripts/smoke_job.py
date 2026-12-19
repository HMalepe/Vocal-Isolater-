"""Smoke test against a deployed worker: upload a file, poll to done, download a stem.

    MODAL_BASE_URL=https://<workspace>--stemcraft-web.modal.run WORKER_SECRET=... \
        python scripts/smoke_job.py song.mp3 [--polish studio]
"""

import argparse
import json
import os
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from service.security import sign  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("file", type=Path)
    ap.add_argument("--polish", default="off")
    a = ap.parse_args()
    base = os.environ["MODAL_BASE_URL"].rstrip("/")
    secret = os.environ["WORKER_SECRET"]
    prefix = urlparse(base).path.rstrip("/")

    def call(method: str, path: str, **kw) -> httpx.Response:
        return httpx.request(method, base + path, headers=sign(secret, method, prefix + path), timeout=120, **kw)

    t0 = time.time()
    with a.file.open("rb") as f:
        r = call("POST", "/jobs", files={"file": (a.file.name, f)}, data={"options": json.dumps({"polish": a.polish})})
    r.raise_for_status()
    job_id = r.json()["jobId"]
    print("job", job_id)
    last = ""
    while True:
        j = call("GET", f"/jobs/{job_id}").json()
        line = f"{j['status']} {j.get('progress', 0)}%"
        if line != last:
            print(f"[{time.time() - t0:6.1f}s] {line}")
            last = line
        if j["status"] in ("done", "failed", "canceled"):
            break
        time.sleep(2)
    if j["status"] != "done":
        print("FAILED:", j.get("error_code"), j.get("error_message"))
        return 1
    print(f"done in {time.time() - t0:.1f}s · BPM {j.get('bpm')} · key {j.get('key')}")
    print(f"device: {j.get('device', 'unknown')} · stage timings (s): {j.get('timings')}")
    stem = next(s for s in j["stems"] if s["kind"] == "vocals" and s["format"] == "mp3")
    data = call("GET", stem["url"]).content
    Path("smoke_vocals.mp3").write_bytes(data)
    print(f"downloaded vocals.mp3 ({len(data) / 1e6:.1f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
