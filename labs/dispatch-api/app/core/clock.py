"""The lab clock. Time is frozen (default 2026-12-03T15:00:00Z) so the demo data never goes stale and every run is
the same. Move it with POST /v1/admin/clock. The value is kept in the lab_state table so the worker command-line
(python -m app.workers.run_once) sees the same time as the server.
"""
from datetime import datetime, timedelta, timezone

from app.core.config import get_settings

_now: datetime | None = None


def parse(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(timezone.utc)


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def now() -> datetime:
    global _now
    if _now is None:
        _now = parse(get_settings().lab_now)
    return _now


def now_iso() -> str:
    return iso(now())


def set_now(dt: datetime) -> None:
    global _now
    _now = dt


def advance(minutes: float) -> datetime:
    set_now(now() + timedelta(minutes=minutes))
    return now()


def reset() -> None:
    global _now
    _now = None


def load(conn) -> None:
    """Pick up the clock another process saved (the server or the worker command)."""
    row = conn.execute("SELECT value FROM lab_state WHERE key = 'now'").fetchone()
    if row:
        set_now(parse(row["value"]))


def save(conn) -> None:
    conn.execute("INSERT OR REPLACE INTO lab_state (key, value) VALUES ('now', ?)", (now_iso(),))
