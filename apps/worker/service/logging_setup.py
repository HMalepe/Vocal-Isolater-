"""Structured JSON logs: one object per line, job_id on every job-related line."""

import json
import logging
import sys
import time


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        msg = record.getMessage()
        base: dict = {"ts": round(time.time(), 3), "level": record.levelname.lower(), "logger": record.name}
        try:
            parsed = json.loads(msg)
            if isinstance(parsed, dict):  # callers log json.dumps({...}); merge instead of nesting
                base.update(parsed)
            else:
                base["msg"] = msg
        except ValueError:
            base["msg"] = msg
        if record.exc_info:
            base["exc"] = self.formatException(record.exc_info)
        return json.dumps(base, default=str)


def configure(level: int = logging.INFO) -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers[:] = [handler]
    root.setLevel(level)
    for noisy in ("audio_separator", "httpx", "numba", "matplotlib"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
