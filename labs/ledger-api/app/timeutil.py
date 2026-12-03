"""Time: one clock for the whole app (the tests swap it), UTC timestamps in storage, and calendar dates in a merchant's
own time zone for anything a merchant thinks of as "a day" (billing periods, proration)."""
import calendar
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from app.errors import BadRequest


def _system_clock() -> datetime:
    return datetime.now(timezone.utc)


_clock = _system_clock


def set_clock(clock) -> None:
    """Install a function returning an aware datetime, or None for the real clock."""
    global _clock
    _clock = clock or _system_clock


def now() -> datetime:
    return _clock()


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_ts(value: str, name: str) -> datetime:
    """'2026-12-01T18:30:00-08:00' (any offset, or Z) -> an aware datetime in UTC."""
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (AttributeError, ValueError):
        dt = None
    if dt is None or dt.tzinfo is None:
        raise BadRequest(f"{name} must be a timestamp with an offset, like 2026-12-01T18:30:00-08:00, got {value!r}")
    return dt.astimezone(timezone.utc)


def parse_day(value: str, name: str) -> date:
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise BadRequest(f"{name} must be a date like 2026-12-01, got {value!r}")


def local_date(dt: datetime, tz: str) -> date:
    """The calendar day `dt` falls on for someone in time zone `tz`."""
    return dt.astimezone(ZoneInfo(tz)).date()


def add_month(d: date) -> date:
    """The same day next month, or that month's last day (Jan 31 -> Feb 28)."""
    year, month = (d.year + 1, 1) if d.month == 12 else (d.year, d.month + 1)
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))
