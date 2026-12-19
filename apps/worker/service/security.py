"""HMAC request signing between the Next.js server and the worker.

signature = hex(HMAC_SHA256(secret, f"{timestamp}\\n{METHOD}\\n{path}")), sent as
`x-timestamp` (unix seconds) + `x-signature`. Requests older/newer than 5 minutes are rejected.
The body is not signed so uploads can stream; TLS protects it in transit.
"""

import hashlib
import hmac
import time

MAX_SKEW_S = 300


def sign(secret: str, method: str, path: str, timestamp: int | None = None) -> dict[str, str]:
    ts = str(timestamp if timestamp is not None else int(time.time()))
    mac = hmac.new(secret.encode(), f"{ts}\n{method.upper()}\n{path}".encode(), hashlib.sha256)
    return {"x-timestamp": ts, "x-signature": mac.hexdigest()}


def verify(
    secret: str, method: str, path: str, timestamp: str | None, signature: str | None, now: float | None = None
) -> bool:
    if not secret or not timestamp or not signature:
        return False
    try:
        ts = int(timestamp)
    except ValueError:
        return False
    if abs((now if now is not None else time.time()) - ts) > MAX_SKEW_S:
        return False
    expected = sign(secret, method, path, ts)["x-signature"]
    return hmac.compare_digest(expected, signature)
