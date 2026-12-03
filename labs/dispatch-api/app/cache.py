"""A small in-process TTL cache for read-heavy endpoints (slot availability, the on-shift roster).

Entries live DISPATCH_CACHE_TTL_SECONDS (default 60) of real time, per server process. Keys are tuples built with
key(); whoever changes the underlying data must delete the matching key, or readers see stale data until it expires.
"""
import threading
import time

from app.core import logs
from app.core.config import get_settings

log = logs.get("cache")
_lock = threading.Lock()
_store: dict[tuple, tuple[float, object]] = {}
stats = {"hits": 0, "misses": 0, "deletes": 0}


def key(*parts) -> tuple:
    return tuple(str(p) for p in parts)


def get(k: tuple):
    with _lock:
        entry = _store.get(k)
        if entry is None or entry[0] <= time.monotonic():
            _store.pop(k, None)
            stats["misses"] += 1
            return None
        stats["hits"] += 1
        return entry[1]


def set(k: tuple, value, ttl: float | None = None) -> None:
    ttl = get_settings().cache_ttl_seconds if ttl is None else ttl
    with _lock:
        _store[k] = (time.monotonic() + ttl, value)


def delete(k: tuple) -> bool:
    with _lock:
        found = _store.pop(k, None) is not None
        stats["deletes"] += 1
    log.debug("cache delete %s found=%s", k, found)
    return found


def get_or_set(k: tuple, build):
    value = get(k)
    if value is None:
        value = build()
        set(k, value)
    return value


def clear() -> None:
    with _lock:
        _store.clear()
