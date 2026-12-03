"""Dates and time zones. Samples are stored in UTC; customers ask for days in their user's local time zone."""
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.errors import BadRequest


def parse_day(value: str, name: str) -> date:
    """'2026-12-01' -> date. Anything else is a 400 that names the parameter."""
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise BadRequest(f"{name} must be a date like 2026-12-01, got {value!r}")


def check_timezone(name: str) -> str:
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise BadRequest(f"unknown timezone {name!r}")
    return name


def parse_ts(ts: str) -> datetime:
    """A stored UTC timestamp ('2026-12-01T23:30:00Z') -> an aware datetime."""
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def local_day(ts: str, tz: str) -> str:
    """The calendar day (YYYY-MM-DD) a UTC timestamp falls on for someone living in `tz`."""
    return parse_ts(ts).astimezone(ZoneInfo(tz)).date().isoformat()


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def to_iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
