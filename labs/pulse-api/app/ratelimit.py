"""Per-API-key rate limiting: at most `limit()` requests per key in each window of WINDOW seconds.

A key's window opens with its first request and lasts WINDOW seconds. Once the key has used up its requests the API
answers 429 with a Retry-After header: the number of seconds until the window resets (RFC 9110), so a client that
waits that long gets through. Ops can change the limit without a deploy: set PULSE_RATE_LIMIT (requests per minute per
key) in the server's environment and restart it.
"""
import math
import os
import time

from app.errors import RateLimited

WINDOW = 60
DEFAULT_LIMIT = 120
clock = time.monotonic  # replaced in tests

_windows: dict[str, list] = {}  # api key -> [window start, requests in this window]


def limit() -> int:
    return int(os.environ.get("PULSE_RATE_LIMIT", DEFAULT_LIMIT))


def check(api_key: str) -> None:
    """Count one request for this key; raise RateLimited if the window is used up."""
    now = clock()
    window = _windows.get(api_key)
    if window is None or now - window[0] >= WINDOW:
        window = _windows[api_key] = [now, 0]
    window[1] += 1
    allowed = limit()
    if window[1] > allowed:
        raise RateLimited(f"rate limit exceeded: {allowed} requests per minute", retry_after=max(1, math.ceil(window[0] + WINDOW - now)))


def reset() -> None:
    _windows.clear()
