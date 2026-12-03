"""Slot availability and holds.

A slot has a capacity (how many stops the depot can run in that window). A place is taken by an order that is not
cancelled, or by an active hold: a checkout that is paying right now holds a place for DISPATCH_HOLD_MINUTES.
Availability is cached per (tenant, depot, day) because checkout pages poll it.
"""
from datetime import timedelta

from app import cache
from app.core import clock, logs
from app.core.config import get_settings
from app.core.errors import Conflict, NotFound
from app.store import slots as store
from app.store import tenants
from app.util import ids, times

log = logs.get("slots")


def availability_key(tenant_id: int, depot_id: int, day: str) -> tuple:
    return cache.key("availability", tenant_id, depot_id, day)


def get(conn, tenant: dict, slot_id: int) -> dict:
    slot = store.get(conn, tenant["id"], slot_id)
    if slot is None:
        raise NotFound(f"slot {slot_id} not found")
    return slot


def remaining(conn, slot: dict) -> int:
    taken = store.count_booked(conn, slot["id"]) + store.count_active_holds(conn, slot["id"], clock.now_iso())
    return max(0, slot["capacity"] - taken)


def require_place(conn, slot: dict) -> None:
    if remaining(conn, slot) <= 0:
        raise Conflict(f"slot {slot['id']} is full")


def window_utc(conn, slot: dict):
    depot = tenants.depot(conn, slot["tenant_id"], slot["depot_id"])
    return times.window_utc(slot["day"], slot["start_local"], slot["end_local"], depot["timezone"])


def availability(conn, tenant: dict, depot_id: int, day: str) -> dict:
    times.parse_day(day)
    depot = tenants.depot(conn, tenant["id"], depot_id)
    if depot is None:
        raise NotFound(f"depot {depot_id} not found")

    def build():
        out = []
        for s in store.for_depot_day(conn, tenant["id"], depot_id, day):
            booked = store.count_booked(conn, s["id"])
            held = store.count_active_holds(conn, s["id"], clock.now_iso())
            out.append({"id": s["id"], "start": s["start_local"], "end": s["end_local"], "capacity": s["capacity"],
                        "booked": booked, "held": held, "remaining": max(0, s["capacity"] - booked - held)})
        return out

    data = cache.get_or_set(availability_key(tenant["id"], depot_id, day), build)
    return {"depot_id": depot_id, "date": day, "timezone": depot["timezone"], "slots": data}


def hold(conn, tenant: dict, slot_id: int) -> dict:
    slot = get(conn, tenant, slot_id)
    require_place(conn, slot)
    token = ids.hold_token()
    expires = clock.iso(clock.now() + timedelta(minutes=get_settings().hold_minutes))
    store.insert_hold(conn, tenant["id"], slot_id, token, expires)
    cache.delete(availability_key(tenant["id"], slot["depot_id"], slot["day"]))
    log.info("hold %s slot=%s expires=%s", token, slot_id, expires)
    return {"token": token, "slot_id": slot_id, "expires_at": expires}


def consume_hold(conn, tenant: dict, token: str) -> dict:
    """Turn a hold into a booking: the place it reserved becomes the order's place. Returns the slot."""
    h = store.hold_by_token(conn, tenant["id"], token)
    if h is None:
        raise NotFound("hold not found")
    if h["released"] or h["expires_at"] <= clock.now_iso():
        raise Conflict("hold has expired or was already used: hold the slot again")
    store.release_hold(conn, h["id"])
    return get(conn, tenant, h["slot_id"])


def release(conn, tenant: dict, token: str) -> None:
    h = store.hold_by_token(conn, tenant["id"], token)
    if h is None:
        raise NotFound("hold not found")
    store.release_hold(conn, h["id"])
    slot = get(conn, tenant, h["slot_id"])
    cache.delete(availability_key(tenant["id"], slot["depot_id"], slot["day"]))


def expire_holds(conn) -> int:
    """Release holds whose time is up (the worker runs this). Returns how many."""
    expired = store.expired_holds(conn, clock.now_iso())
    for h in expired:
        store.release_hold(conn, h["id"])
        slot = store.get(conn, h["tenant_id"], h["slot_id"])
        cache.delete(availability_key(h["tenant_id"], slot["depot_id"], slot["day"]))
    if expired:
        log.info("released %s expired holds", len(expired))
    return len(expired)
