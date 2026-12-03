"""Orders: booking (with a slot or a hold), reading, cancelling, assigning a driver and driver-app status updates."""
from app import cache
from app.core import clock, flags, logs
from app.core.errors import BadRequest, NotFound, RetryLater
from app.domain import drivers, pricing, slots, status
from app.store import drivers as driver_store
from app.store import orders as store
from app.store import tenants
from app.util import ids, phone
from app.workers import queue

log = logs.get("orders")


def _get(conn, tenant: dict, ref: str) -> dict:
    order = store.by_ref(conn, tenant["id"], ref)
    if order is None:
        raise NotFound(f"order {ref} not found")
    return order


def _slot_changed(tenant_id: int, slot: dict) -> None:
    """A booking or a cancellation changed how many places the slot has left: drop the cached availability."""
    cache.delete(slots.availability_key(tenant_id, slot["depot_id"], slot["day"]))


def view(conn, order: dict) -> dict:
    driver = driver_store.by_id(conn, order["driver_id"]) if order["driver_id"] else None
    return {
        "ref": order["ref"],
        "status": order["status"],
        "slot": {"id": order["slot_id"], "depot_id": order["depot_id"], "date": order["day"], "start": order["start_local"], "end": order["end_local"]},
        "customer": {"name": order["customer_name"], "phone": order["customer_phone"], "address": order["address"]},
        "items": order["items"],
        "bulky": order["bulky"],
        "driver": {"id": driver["id"], "name": driver["name"]} if driver else None,
        "price": {"currency": "USD", "total_cents": order["price_cents"], "lines": order["price_lines"]},
        "tracking_code": order["tracking_code"],
        "created_at": order["created_at"],
        "updated_at": order["updated_at"],
    }


def create(conn, tenant: dict, body: dict, idempotency_key: str | None = None) -> tuple[dict, bool]:
    """Book an order. Returns (order, created): a repeated Idempotency-Key returns the first order, created=False."""
    if idempotency_key:
        existing = store.idempotent_order(conn, tenant["id"], idempotency_key)
        if existing:
            log.info("idempotent replay key=%s order=%s", idempotency_key, existing)
            return view(conn, store.by_id(conn, existing)), False
    if body.get("hold_token"):
        slot = slots.consume_hold(conn, tenant, body["hold_token"])
    elif body.get("slot_id"):
        slot = slots.get(conn, tenant, body["slot_id"])
        slots.require_place(conn, slot)
    else:
        raise BadRequest("give a slot_id or a hold_token")
    depot = tenants.depot(conn, tenant["id"], slot["depot_id"])
    price = pricing.quote(tenant, depot, slot, body["lat"], body["lng"], body.get("bulky_items", 0))
    now = clock.now_iso()
    ref = ids.order_ref(tenant["ref_prefix"], store.count_for_tenant(conn, tenant["id"]) + 1)
    order_id = store.insert(conn, {
        "tenant_id": tenant["id"], "ref": ref, "slot_id": slot["id"], "status": "scheduled",
        "customer_name": body["customer_name"], "customer_phone": phone.normalize(body["customer_phone"]), "address": body["address"],
        "lat": body["lat"], "lng": body["lng"], "items": body.get("items", 1), "bulky": body.get("bulky_items", 0),
        "price_cents": price["total_cents"], "price_lines": price["lines"], "tracking_code": ids.tracking_code(ref),
        "created_at": now, "updated_at": now,
    })
    store.add_event(conn, order_id, "scheduled", now, f"booked into slot {slot['id']}")
    if idempotency_key:
        store.save_idempotency(conn, tenant["id"], idempotency_key, order_id)
    _slot_changed(tenant["id"], slot)
    queue.enqueue(conn, "notify", {"order_id": order_id, "template": "order_confirmed"})
    if flags.enabled("auto_assign", tenant):
        queue.enqueue(conn, "assign_driver", {"order_id": order_id})
    log.info("order %s booked slot=%s tenant=%s total=%s", ref, slot["id"], tenant["id"], price["total_cents"])
    return view(conn, store.by_id(conn, order_id)), True


def get(conn, tenant: dict, ref: str) -> dict:
    order = _get(conn, tenant, ref)
    return view(conn, order) | {"events": store.events(conn, order["id"])}


def search(conn, tenant: dict, day: str | None, state: str | None, limit: int) -> list[dict]:
    if state and state not in status.STATUSES:
        raise BadRequest(f"unknown status {state!r}")
    if not 1 <= limit <= 200:
        raise BadRequest("limit must be between 1 and 200")
    return [view(conn, o) for o in store.search(conn, tenant["id"], day, state, limit)]


def cancel(conn, tenant: dict, ref: str, reason: str | None = None) -> dict:
    order = _get(conn, tenant, ref)
    status.require(order["status"], "cancelled")
    start_utc, _ = slots.window_utc(conn, _slot_of(order))
    refund, policy = pricing.cancellation_refund(order["price_cents"], start_utc)
    store.set_status(conn, order["id"], "cancelled", clock.now_iso(), reason or "cancelled by the customer")
    _slot_changed(tenant["id"], _slot_of(order))
    queue.enqueue(conn, "notify", {"order_id": order["id"], "template": "cancelled"})
    log.info("order %s cancelled from=%s refund=%s", ref, order["status"], refund)
    return view(conn, store.by_id(conn, order["id"])) | {"refund_cents": refund, "refund_policy": policy}


def _slot_of(order: dict) -> dict:
    """The slot fields an order row already carries (it is joined with its slot)."""
    return {"id": order["slot_id"], "tenant_id": order["tenant_id"], "depot_id": order["depot_id"], "day": order["day"],
            "start_local": order["start_local"], "end_local": order["end_local"]}


def set_status(conn, tenant: dict, ref: str, new: str, note: str | None = None) -> dict:
    """Driver-app updates: out_for_delivery, delivered, failed."""
    if new not in status.DRIVER_SETTABLE:
        raise BadRequest(f"status must be one of {sorted(status.DRIVER_SETTABLE)}")
    order = _get(conn, tenant, ref)
    status.require(order["status"], new)
    store.set_status(conn, order["id"], new, clock.now_iso(), note)
    if new == "out_for_delivery" and flags.enabled("eta_sms", tenant):
        queue.enqueue(conn, "notify", {"order_id": order["id"], "template": "out_for_delivery"})
    elif new == "delivered":
        queue.enqueue(conn, "notify", {"order_id": order["id"], "template": "delivered"})
    log.info("order %s %s -> %s", ref, order["status"], new)
    return view(conn, store.by_id(conn, order["id"]))


def assign(conn, order_id: int) -> str:
    """Give a scheduled order a driver (the assign_driver job). Returns what happened, for the job log."""
    order = store.by_id(conn, order_id)
    if order is None or order["status"] != "scheduled":
        return f"skipped: order is {order['status'] if order else 'gone'}"
    slot = _slot_of(order)
    start_utc, end_utc = slots.window_utc(conn, slot)
    driver, reason = drivers.pick(conn, slot["depot_id"], slot["day"], start_utc, end_utc)
    if driver is None:
        raise RetryLater(f"{reason} for {order['ref']} (slot {slot['id']}, {slot['day']} {slot['start_local']}-{slot['end_local']})")
    status.require(order["status"], "assigned")
    now = clock.now_iso()
    store.set_driver(conn, order_id, driver["id"], now)
    store.set_status(conn, order_id, "assigned", now, f"driver {driver['id']}")
    return f"{order['ref']} -> driver {driver['id']}"

