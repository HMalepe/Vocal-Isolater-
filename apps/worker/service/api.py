"""FastAPI app for the worker (docs/ARCHITECTURE.md). Dependencies are injected so it is testable
without Modal: `spawn(job_id) -> call_id`, `cancel(call_id)`, `refresh()` (volume reload),
`commit()` (volume commit)."""

import json
import re
import tempfile
import time
import uuid
import zipfile
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import ValidationError
from starlette.background import BackgroundTask

from pipeline.options import JobOptions

from .security import verify
from .store import KIND_RE, STEM_FILE_RE, JobStore, StatusBackend

# A live job rewrites its status at least every stage; the Modal function timeout is 15 min, so
# anything silent for longer is dead (container killed / crashed) and must not stay 'processing'.
STALE_ACTIVE_S = 20 * 60
STALE_QUEUED_S = 30 * 60
STALE_MESSAGE = "This job took too long and was stopped. Try again, or try a shorter track."

MAX_UPLOAD_BYTES = 100 * 1024 * 1024
ALLOWED_EXT = {".mp3", ".wav", ".flac", ".m4a", ".ogg"}
CHUNK = 1024 * 1024


@dataclass
class Deps:
    secret: str
    store: JobStore
    status: StatusBackend
    spawn: Callable[[str], str]
    cancel: Callable[[str], None]
    refresh: Callable[[], None] = lambda: None
    commit: Callable[[], None] = lambda: None
    now: Callable[[], float] = time.time
    # Browser origins allowed to call the worker directly (uploads bypass Vercel's 4.5 MB body limit).
    allowed_origins: tuple[str, ...] = ()


def create_app(deps: Deps) -> FastAPI:
    app = FastAPI(title="Stemcraft worker", docs_url=None, redoc_url=None, openapi_url=None)

    if deps.allowed_origins:
        # Only the signed POST /jobs is meant for browsers; everything else stays server-to-server.
        app.add_middleware(
            CORSMiddleware,
            allow_origins=list(deps.allowed_origins),
            allow_methods=["POST", "OPTIONS"],
            allow_headers=["x-timestamp", "x-signature", "content-type"],
            max_age=600,
        )

    async def auth(request: Request) -> None:
        ok = verify(
            deps.secret,
            request.method,
            request.url.path,
            request.headers.get("x-timestamp"),
            request.headers.get("x-signature"),
        )
        if not ok:
            raise HTTPException(401, "invalid signature")
        deps.refresh()

    guard = [Depends(auth)]

    def public_job(job_id: str) -> dict:
        if not deps.store.exists(job_id):
            raise HTTPException(404, "job not found")
        meta = deps.store.read_meta(job_id)
        live = deps.status.get(job_id) or {}
        status = live.get("status", meta["status"])
        merged = {
            **meta,
            **{k: v for k, v in live.items() if k in ("status", "progress", "error_code", "error_message")},
        }
        if status == "done" and meta["status"] != "done":
            status, merged["progress"] = "encoding", 99  # results not saved yet; never report done early
        merged["status"] = status
        if status not in ("done", "failed", "canceled"):
            last = live.get("updated_at") or meta.get("started_at") or meta["created_at"]
            limit = STALE_QUEUED_S if status == "queued" else STALE_ACTIVE_S
            if deps.now() - last > limit:
                merged.update(status="failed", error_code="TIMEOUT", error_message=STALE_MESSAGE)
                meta.update(status="failed", error_code="TIMEOUT", error_message=STALE_MESSAGE, finished_at=deps.now())
                deps.store.write_meta(job_id, meta)
                deps.status.set(
                    job_id, {**live, "status": "failed", "error_code": "TIMEOUT", "error_message": STALE_MESSAGE}
                )
        stems = [
            {**s, "url": f"/jobs/{job_id}/stems/{s['file']}", "peaks_url": f"/jobs/{job_id}/peaks/{s['kind']}"}
            for s in meta.get("stems", [])
        ]
        merged["stems"] = stems
        return merged

    @app.post("/jobs", status_code=202, dependencies=guard)
    async def create_job(file: Annotated[UploadFile, File()], options: Annotated[str, Form()] = "{}"):
        try:
            opts = JobOptions.model_validate(json.loads(options))
        except (ValueError, ValidationError) as e:
            raise HTTPException(422, f"invalid options: {e}") from e
        ext = Path(file.filename or "").suffix.lower()
        if ext not in ALLOWED_EXT:
            raise HTTPException(415, "That file isn't audio we can read. Try MP3, WAV or FLAC.")
        job_id = uuid.uuid4().hex
        d = deps.store.dir(job_id)
        d.mkdir(parents=True)
        dest = d / f"input{ext}"
        size = 0
        with dest.open("wb") as out:
            while chunk := await file.read(CHUNK):
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    out.close()
                    deps.store.delete(job_id)
                    raise HTTPException(413, "File is over the 100 MB limit.")
                out.write(chunk)
        if size == 0:
            deps.store.delete(job_id)
            raise HTTPException(422, "Empty file.")
        name = re.sub(r"[^\w.\- ]", "_", file.filename or "track")[:120]
        meta = {
            "id": job_id,
            "filename": name,
            "input": dest.name,
            "size": size,
            "options": opts.model_dump(),
            "status": "queued",
            "progress": 0,
            "created_at": time.time(),
            "stems": [],
        }
        deps.store.write_meta(job_id, meta)
        deps.commit()
        deps.status.set(job_id, {"status": "queued", "progress": 0, "updated_at": deps.now()})
        call_id = deps.spawn(job_id)
        deps.status.set(job_id, {"status": "queued", "progress": 0, "call_id": call_id, "updated_at": deps.now()})
        return {"jobId": job_id}

    @app.get("/jobs", dependencies=guard)
    async def list_jobs():
        return {"jobs": [public_job(m["id"]) for m in deps.store.list_jobs()]}

    @app.get("/jobs/{job_id}", dependencies=guard)
    async def get_job(job_id: str):
        return public_job(job_id)

    @app.post("/jobs/{job_id}/cancel", dependencies=guard)
    async def cancel_job(job_id: str):
        job = public_job(job_id)
        if job["status"] in ("done", "failed", "canceled"):
            return {"status": job["status"]}
        live = deps.status.get(job_id) or {}
        if live.get("call_id"):
            deps.cancel(live["call_id"])
        deps.status.set(job_id, {"status": "canceled", "progress": job.get("progress", 0)})
        meta = deps.store.read_meta(job_id)
        meta["status"] = "canceled"
        deps.store.write_meta(job_id, meta)
        deps.commit()
        return {"status": "canceled"}

    @app.delete("/jobs/{job_id}", status_code=204, dependencies=guard)
    async def delete_job(job_id: str):
        public_job(job_id)
        deps.store.delete(job_id)
        deps.status.delete(job_id)
        deps.commit()

    @app.get("/jobs/{job_id}/stems/{name}", dependencies=guard)
    async def stem_file(job_id: str, name: str):
        public_job(job_id)
        if not STEM_FILE_RE.match(name):
            raise HTTPException(404, "not found")
        p = deps.store.dir(job_id) / "out" / "stems" / name
        if not p.exists():
            raise HTTPException(404, "not found")
        media = "audio/wav" if name.endswith(".wav") else "audio/mpeg"
        return FileResponse(
            p, media_type=media, filename=f"{Path(deps.store.read_meta(job_id)['filename']).stem} - {name}"
        )

    @app.get("/jobs/{job_id}/peaks/{kind}", dependencies=guard)
    async def peaks_file(job_id: str, kind: str):
        public_job(job_id)
        if not KIND_RE.match(kind):
            raise HTTPException(404, "not found")
        p = deps.store.dir(job_id) / "out" / "peaks" / f"{kind}.json"
        if not p.exists():
            raise HTTPException(404, "not found")
        return FileResponse(p, media_type="application/json")

    @app.get("/jobs/{job_id}/zip", dependencies=guard)
    async def zip_job(job_id: str, format: str = "mp3"):
        job = public_job(job_id)
        if format not in ("mp3", "wav"):
            raise HTTPException(422, "format must be mp3 or wav")
        files = [deps.store.dir(job_id) / "out" / "stems" / s["file"] for s in job["stems"] if s["format"] == format]
        files = [f for f in files if f.exists()]
        if not files:
            raise HTTPException(404, "no stems")
        tmp = Path(tempfile.mkstemp(suffix=".zip")[1])
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_STORED) as z:  # audio is already compressed
            for f in files:
                z.write(f, f.name)
        stem = Path(job["filename"]).stem
        return FileResponse(
            tmp,
            media_type="application/zip",
            filename=f"{stem} - stems ({format}).zip",
            background=BackgroundTask(tmp.unlink, missing_ok=True),
        )

    @app.get("/healthz")
    async def healthz():
        return {"ok": True}

    return app
