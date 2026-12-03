"""A small in-process cache for daily activity responses (dashboards ask for the same week over and over).

Keys are (team_id, user_id, start, end). Entries live TTL seconds; a sync drops every entry for that user so new data
shows up straight away.
"""
import time

TTL = 300
clock = time.monotonic  # replaced in tests

_entries: dict[tuple, tuple[float, object]] = {}  # key -> (expires at, value)


def get(key: tuple):
    hit = _entries.get(key)
    if hit is None or hit[0] <= clock():
        return None
    return hit[1]


def put(key: tuple, value) -> None:
    _entries[key] = (clock() + TTL, value)


def invalidate_user(team_id: int, user_id: int) -> int:
    """Drop every cached range for one user of one team. Returns how many entries were dropped."""
    stale = [k for k in _entries if k[:2] == (team_id, user_id)]
    for k in stale:
        del _entries[k]
    return len(stale)


def clear() -> None:
    _entries.clear()
