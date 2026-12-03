"""Local times and days. Slots and shifts are written in local wall-clock time ("10:00") for a calendar day in the
depot's or driver's time zone; everything stored or compared is UTC."""
from datetime import date, datetime, time, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.core.errors import BadRequest


def parse_day(value: str, name: str = "date") -> date:
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise BadRequest(f"{name} must be a date like 2026-12-04, got {value!r}")


def check_timezone(name: str) -> str:
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise BadRequest(f"unknown timezone {name!r}")
    return name


def local_to_utc(day: str, hhmm: str, tz: str) -> datetime:
    """('2026-12-04', '18:00', 'America/Los_Angeles') -> 2026-12-05 02:00 UTC."""
    local = datetime.combine(date.fromisoformat(day), time.fromisoformat(hhmm), tzinfo=ZoneInfo(tz))
    return local.astimezone(timezone.utc)


def window_utc(day: str, start: str, end: str, tz: str) -> tuple[datetime, datetime]:
    return local_to_utc(day, start, tz), local_to_utc(day, end, tz)


def local_day(dt: datetime, tz: str) -> str:
    """The calendar day (YYYY-MM-DD) an instant falls on for someone in `tz`."""
    return dt.astimezone(ZoneInfo(tz)).date().isoformat()


def local_hhmm(dt: datetime, tz: str) -> str:
    return dt.astimezone(ZoneInfo(tz)).strftime("%H:%M")


def is_weekend(day: str) -> bool:
    return date.fromisoformat(day).weekday() >= 5


def pretty_day(day: str) -> str:
    """'2026-12-04' -> 'Fri Dec 4' (for text messages)."""
    d = date.fromisoformat(day)
    return f"{d.strftime('%a %b')} {d.day}"
