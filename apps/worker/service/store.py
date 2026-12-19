"""Job files on the data volume + live status backends."""

import json
import os
import re
import shutil
import time
from pathlib import Path
from typing import Protocol

STEM_FILE_RE = re.compile(r"^[a-z_]+\.(wav|mp3)$")
KIND_RE = re.compile(r"^[a-z_]+$")
JOB_ID_RE = re.compile(r"^[0-9a-f]{32}$")
RETENTION_DAYS = 30


class StatusBackend(Protocol):
    def get(self, job_id: str) -> dict | None: ...
    def set(self, job_id: str, value: dict) -> None: ...
    def delete(self, job_id: str) -> None: ...


class MemoryStatus:
    """In-process backend for tests / local runs. Production uses modal.Dict."""

    def __init__(self) -> None:
        self._d: dict[str, dict] = {}

    def get(self, job_id: str) -> dict | None:
        return self._d.get(job_id)

    def set(self, job_id: str, value: dict) -> None:
        self._d[job_id] = value

    def delete(self, job_id: str) -> None:
        self._d.pop(job_id, None)


class JobStore:
    def __init__(self, root: Path) -> None:
        self.root = root
        root.mkdir(parents=True, exist_ok=True)

    def dir(self, job_id: str) -> Path:
        if not JOB_ID_RE.match(job_id):
            raise ValueError("bad job id")
        return self.root / job_id

    def exists(self, job_id: str) -> bool:
        return JOB_ID_RE.match(job_id) is not None and (self.dir(job_id) / "meta.json").exists()

    def read_meta(self, job_id: str) -> dict:
        return json.loads((self.dir(job_id) / "meta.json").read_text())

    def write_meta(self, job_id: str, meta: dict) -> None:
        d = self.dir(job_id)
        d.mkdir(parents=True, exist_ok=True)
        tmp = d / "meta.json.tmp"
        tmp.write_text(json.dumps(meta))
        os.replace(tmp, d / "meta.json")  # atomic

    def list_jobs(self, limit: int = 100) -> list[dict]:
        metas = []
        for p in self.root.glob("*/meta.json"):
            try:
                metas.append(json.loads(p.read_text()))
            except (OSError, json.JSONDecodeError):
                continue
        return sorted(metas, key=lambda m: m.get("created_at", 0), reverse=True)[:limit]

    def delete(self, job_id: str) -> None:
        shutil.rmtree(self.dir(job_id), ignore_errors=True)

    def purge_older_than(self, days: int = RETENTION_DAYS, now: float | None = None) -> list[str]:
        cutoff = (now if now is not None else time.time()) - days * 86400
        removed = []
        for m in self.list_jobs(limit=10_000):
            if m.get("created_at", 0) < cutoff:
                self.delete(m["id"])
                removed.append(m["id"])
        return removed
