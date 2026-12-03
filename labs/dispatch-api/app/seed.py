"""Demo data for the running server, rebuilt on every start. The lab clock starts at 2026-12-03T15:00:00Z
(Thursday Dec 3: 09:00 in Chicago, 07:00 in Los Angeles).

Two tenants share the API. Fernway Market (grocery, pk_test_fernway) runs depots Brookside and Lakeview in Chicago;
Oakline Furniture (pk_test_oakline) runs Harbor in Long Beach, Los Angeles time, and its contract turns weekend surge
pricing off. Slots exist for Dec 3-5, drivers have shifts each day, and a few orders are still waiting for a driver
and a confirmation text (their jobs are queued: POST /v1/admin/jobs/run). All names, numbers and keys are made up.
"""
import hashlib

from app import cache
from app.core import clock, logs
from app.core.config import get_settings
from app.domain import notifications, pricing
from app.store import db, drivers, orders, slots, tenants
from app.util import ids
from app.workers import queue

log = logs.get("seed")

DAYS = ["2026-12-03", "2026-12-04", "2026-12-05"]
WINDOWS = {"Brookside": [("08:00", "10:00"), ("10:00", "12:00"), ("12:00", "14:00"), ("14:00", "16:00")],
           "Lakeview": [("08:00", "10:00"), ("10:00", "12:00"), ("12:00", "14:00"), ("14:00", "16:00")],
           "Harbor": [("10:00", "14:00"), ("14:00", "18:00"), ("18:00", "20:00")]}
CAPACITY = {"Brookside": 6, "Lakeview": 4, "Harbor": 3}
CUSTOMERS = ["Hana Lee", "Omar Haddad", "Priscilla Nwosu", "Tom Becker", "Lucia Ferraro", "Mateo Silva", "Grace Kim",
             "Ivan Petrov", "Nadia Rahman", "Owen Brooks", "Sofia Marin", "Yusuf Demir", "Elena Novak", "Jonah Weiss",
             "Keiko Tanaka", "Ravi Iyer", "Maya Cohen", "Felix Wagner", "Ines Duarte", "Arjun Mehta", "Chloe Martin",
             "Diego Ramos", "Zara Ahmed", "Noah Fischer", "Lena Hoffmann", "Sam Taylor", "Wren Castillo"]
STREETS = ["Larch St", "Quill Ave", "Tamsin Ct", "Oriel Rd", "Fennick Pl", "Marrow St"]


def _n(*parts) -> int:
    return int(hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()[:8], 16)


def _order(conn, tenant: dict, slot_id: int, status: str, driver_id: int | None = None) -> dict:
    """Insert one order as if it had been booked earlier (and assigned, delivered, ... as `status` says)."""
    slot = slots.get(conn, tenant["id"], slot_id)
    depot = tenants.depot(conn, tenant["id"], slot["depot_id"])
    n = orders.count_for_tenant(conn, tenant["id"]) + 1
    ref = ids.order_ref(tenant["ref_prefix"], n)
    lat = round(depot["lat"] + (_n(ref, "lat") % 600 - 300) / 10000, 4)
    lng = round(depot["lng"] + (_n(ref, "lng") % 600 - 300) / 10000, 4)
    bulky = (_n(ref, "bulky") % 3) if tenant["ref_prefix"] == "OK" else 0
    price = pricing.quote(tenant, depot, slot, lat, lng, bulky)
    area = "773" if tenant["ref_prefix"] == "FW" else "562"
    i = n + (0 if tenant["ref_prefix"] == "FW" else 40)
    now = clock.now_iso()
    order_id = orders.insert(conn, {
        "tenant_id": tenant["id"], "ref": ref, "slot_id": slot_id, "status": "scheduled", "customer_name": CUSTOMERS[i % len(CUSTOMERS)],
        "customer_phone": f"+1{area}5550{100 + i % 100:03d}"[:12], "address": f"{100 + 7 * n} {STREETS[n % len(STREETS)]}",
        "lat": lat, "lng": lng, "items": 1 + _n(ref, "items") % 8, "bulky": bulky, "price_cents": price["total_cents"],
        "price_lines": price["lines"], "tracking_code": ids.tracking_code(ref), "created_at": "2026-12-01T18:00:00Z",
        "updated_at": "2026-12-01T18:00:00Z",
    })
    orders.add_event(conn, order_id, "scheduled", "2026-12-01T18:00:00Z", f"booked into slot {slot_id}")
    if driver_id:
        orders.set_driver(conn, order_id, driver_id, now)
        orders.set_status(conn, order_id, "assigned", "2026-12-02T02:00:00Z", f"driver {driver_id}")
    for step in {"out_for_delivery": ["out_for_delivery"], "delivered": ["out_for_delivery", "delivered"],
                 "cancelled": ["cancelled"]}.get(status, []):
        orders.set_status(conn, order_id, step, now)
    if status != "pending":
        notifications.send_for_order(conn, order_id, "order_confirmed")
    return {"id": order_id, "ref": ref}


def seed() -> None:
    """Drop the database and rebuild the demo world."""
    path = get_settings().db_path
    if path.exists():
        path.unlink()
    cache.clear()
    clock.reset()
    conn = db.connect()
    try:
        fw = tenants.get(conn, tenants.insert(conn, "Fernway Market", "pk_test_fernway", "FW", "Fernway"))
        ok = tenants.get(conn, tenants.insert(conn, "Oakline Furniture", "pk_test_oakline", "OK", "Oakline", {"surge_pricing": False}))
        depot = {
            "Brookside": tenants.insert_depot(conn, fw["id"], "Brookside", "America/Chicago", 41.8507, -87.6694),
            "Lakeview": tenants.insert_depot(conn, fw["id"], "Lakeview", "America/Chicago", 41.9392, -87.6589),
            "Harbor": tenants.insert_depot(conn, ok["id"], "Harbor", "America/Los_Angeles", 33.7712, -118.2105),
        }
        owner = {"Brookside": fw, "Lakeview": fw, "Harbor": ok}
        tz = {"Brookside": "America/Chicago", "Lakeview": "America/Chicago", "Harbor": "America/Los_Angeles"}
        crew = [("Brookside", "Ana Ruiz", "+13125550141", "08:00", "16:00"), ("Brookside", "Ben Okoro", "+13125550142", "08:00", "16:00"),
                ("Lakeview", "Carla Mendes", "+13125550143", "08:00", "16:00"), ("Harbor", "Dev Patel", "+15625550181", "09:00", "17:00"),
                ("Harbor", "Erin Walsh", "+15625550182", "14:00", "21:00")]
        for where, name, number, start, end in crew:
            driver_id = drivers.insert(conn, owner[where]["id"], depot[where], name, number, tz[where])
            for day in DAYS:
                drivers.insert_shift(conn, driver_id, day, start, end)
        slot = {}  # (depot name, day, start) -> slot id
        for day in DAYS:
            for where in ("Brookside", "Lakeview", "Harbor"):
                for start, end in WINDOWS[where]:
                    slot[(where, day, start)] = slots.insert(conn, owner[where]["id"], depot[where], day, start, end, CAPACITY[where])
        ana, ben, carla, dev, erin = 1, 2, 3, 4, 5
        b3, b4, h4 = (lambda s: slot[("Brookside", "2026-12-03", s)]), (lambda s: slot[("Brookside", "2026-12-04", s)]), (lambda s: slot[("Harbor", "2026-12-04", s)])
        # Today, Dec 3: Ana's first round is on the road.
        _order(conn, fw, b3("08:00"), "out_for_delivery", ana)
        _order(conn, fw, b3("08:00"), "delivered", ana)
        _order(conn, fw, b3("10:00"), "assigned", ben)
        _order(conn, fw, b3("12:00"), "assigned", ben)
        # Tomorrow, Dec 4, Brookside: Ana has 6 live stops and one cancelled; Ben has 7. Vans take DISPATCH_MAX_STOPS (8).
        for s in ["08:00", "08:00", "10:00", "10:00", "14:00", "14:00"]:
            _order(conn, fw, b4(s), "assigned", ana)
        _order(conn, fw, b4("12:00"), "cancelled", ana)
        for s in ["08:00", "08:00", "08:00", "10:00", "10:00", "10:00", "14:00"]:
            _order(conn, fw, b4(s), "assigned", ben)
        for _ in range(2):
            _order(conn, fw, slot[("Lakeview", "2026-12-04", "08:00")], "assigned", carla)
        # Oakline, Harbor.
        _order(conn, ok, slot[("Harbor", "2026-12-03", "10:00")], "assigned", dev)
        _order(conn, ok, h4("10:00"), "assigned", dev)
        _order(conn, ok, h4("10:00"), "assigned", dev)
        _order(conn, ok, h4("14:00"), "assigned", erin)
        # Booked last night, still waiting for the worker: a confirmation text and a driver each.
        waiting = [_order(conn, fw, b4("12:00"), "pending"), _order(conn, fw, b4("12:00"), "pending"), _order(conn, ok, h4("18:00"), "pending")]
        for o in waiting:
            queue.enqueue(conn, "notify", {"order_id": o["id"], "template": "order_confirmed"})
            queue.enqueue(conn, "assign_driver", {"order_id": o["id"]})
        conn.commit()
    finally:
        conn.close()
    log.info("demo data ready: tenants fernway (pk_test_fernway) and oakline (pk_test_oakline); lab clock %s", clock.now_iso())
