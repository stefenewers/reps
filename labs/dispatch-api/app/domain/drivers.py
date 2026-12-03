"""Drivers: who is on shift, who can take a stop, and the dispatcher's on-shift roster.

Shifts are entered per local calendar day in the driver's own time zone ("Erin, Dec 4, 14:00-21:00"). A driver can take
a stop when the whole slot window falls inside that shift and the van has room (DISPATCH_MAX_STOPS stops a day).
"""
from datetime import datetime

from app import cache
from app.core import logs
from app.core.config import get_settings
from app.core.errors import NotFound
from app.store import drivers as store
from app.store import orders as order_store
from app.util import phone, times

log = logs.get("drivers")


def covers(conn, driver: dict, start_utc: datetime, end_utc: datetime) -> bool:
    """True when the driver's shift on the slot's local day covers the whole window."""
    day = times.local_day(start_utc, driver["timezone"])
    shift = store.shift_for(conn, driver["id"], day)
    if shift is None:
        return False
    shift_start, shift_end = times.window_utc(shift["day"], shift["start_local"], shift["end_local"], driver["timezone"])
    return shift_start <= start_utc and end_utc <= shift_end


def has_room(load: int) -> bool:
    """`load` stops already planned that day; is there room for one more?"""
    return load + 1 <= get_settings().max_stops_per_driver


def pick(conn, depot_id: int, day: str, start_utc: datetime, end_utc: datetime) -> tuple[dict | None, str]:
    """The least-loaded driver at the depot who is on shift with room, or (None, reason)."""
    candidates, on_shift = [], 0
    for d in store.active_for_depot(conn, depot_id):
        if not covers(conn, d, start_utc, end_utc):
            continue
        on_shift += 1
        load = order_store.live_stops_for_driver(conn, d["id"], day)
        if has_room(load):
            candidates.append((load, d["id"], d))
    if candidates:
        return min(candidates, key=lambda c: (c[0], c[1]))[2], "ok"
    return None, "no driver on shift" if on_shift == 0 else "no driver with room"


def roster(conn, tenant: dict, day: str) -> list[dict]:
    """Drivers on shift that day, for the dispatcher console. Cached: the console polls it every few seconds."""
    times.parse_day(day)
    k = cache.key("roster", tenant["id"], day)
    return cache.get_or_set(k, lambda: [_roster_row(conn, r, day) for r in store.on_shift(conn, tenant["id"], day)])


def _roster_row(conn, r: dict, day: str) -> dict:
    return {"id": r["id"], "name": r["name"], "phone": r["phone"], "depot": r["depot"], "shift": f"{r['start_local']}-{r['end_local']}",
            "stops": order_store.live_stops_for_driver(conn, r["id"], day)}


def list_for_tenant(conn, tenant: dict) -> list[dict]:
    return [{"id": d["id"], "name": d["name"], "phone": phone.mask(d["phone"]), "depot_id": d["depot_id"], "timezone": d["timezone"],
             "active": bool(d["active"])} for d in store.for_tenant(conn, tenant["id"])]


def get(conn, tenant: dict, driver_id: int) -> dict:
    d = store.get(conn, tenant["id"], driver_id)
    if d is None:
        raise NotFound(f"driver {driver_id} not found")
    return d


def first_name(driver: dict | None) -> str | None:
    return driver["name"].split()[0] if driver else None
