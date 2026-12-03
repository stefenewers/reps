"""Orders, their status history and idempotency keys. SQL only: the rules are in app/domain/orders.py."""
import json

from app.store.db import one, rows

COLS = "o.*, s.day, s.start_local, s.end_local, s.depot_id"


def _decode(o: dict | None) -> dict | None:
    if o:
        o["price_lines"] = json.loads(o["price_lines"])
    return o


def insert(conn, o: dict) -> int:
    return conn.execute(
        """INSERT INTO orders (tenant_id, ref, slot_id, status, customer_name, customer_phone, address, lat, lng, items,
           bulky, driver_id, price_cents, price_lines, tracking_code, created_at, updated_at)
           VALUES (:tenant_id, :ref, :slot_id, :status, :customer_name, :customer_phone, :address, :lat, :lng, :items,
           :bulky, :driver_id, :price_cents, :price_lines, :tracking_code, :created_at, :updated_at)""",
        o | {"price_lines": json.dumps(o["price_lines"]), "driver_id": o.get("driver_id")},
    ).lastrowid


def count_for_tenant(conn, tenant_id: int) -> int:
    return conn.execute("SELECT COUNT(*) FROM orders WHERE tenant_id = ?", (tenant_id,)).fetchone()[0]


def by_ref(conn, tenant_id: int, ref: str) -> dict | None:
    return _decode(one(conn.execute(f"SELECT {COLS} FROM orders o JOIN slots s ON s.id = o.slot_id WHERE o.ref = ? AND o.tenant_id = ?", (ref, tenant_id))))


def by_id(conn, order_id: int) -> dict | None:
    return _decode(one(conn.execute(f"SELECT {COLS} FROM orders o JOIN slots s ON s.id = o.slot_id WHERE o.id = ?", (order_id,))))


def by_tracking(conn, code: str) -> dict | None:
    return _decode(one(conn.execute(f"SELECT {COLS} FROM orders o JOIN slots s ON s.id = o.slot_id WHERE o.tracking_code = ?", (code,))))


def search(conn, tenant_id: int, day: str | None, status: str | None, limit: int) -> list[dict]:
    sql, args = f"SELECT {COLS} FROM orders o JOIN slots s ON s.id = o.slot_id WHERE o.tenant_id = ?", [tenant_id]
    if day:
        sql, args = sql + " AND s.day = ?", args + [day]
    if status:
        sql, args = sql + " AND o.status = ?", args + [status]
    return [_decode(r) for r in rows(conn.execute(sql + " ORDER BY o.id LIMIT ?", (*args, limit)))]


def set_status(conn, order_id: int, status: str, at: str, note: str | None = None) -> None:
    conn.execute("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?", (status, at, order_id))
    conn.execute("INSERT INTO order_events (order_id, status, at, note) VALUES (?, ?, ?, ?)", (order_id, status, at, note))


def set_driver(conn, order_id: int, driver_id: int | None, at: str) -> None:
    conn.execute("UPDATE orders SET driver_id = ?, updated_at = ? WHERE id = ?", (driver_id, at, order_id))


def add_event(conn, order_id: int, status: str, at: str, note: str | None = None) -> None:
    conn.execute("INSERT INTO order_events (order_id, status, at, note) VALUES (?, ?, ?, ?)", (order_id, status, at, note))


def events(conn, order_id: int) -> list[dict]:
    return rows(conn.execute("SELECT status, at, note FROM order_events WHERE order_id = ? ORDER BY id", (order_id,)))


def stops_for_driver(conn, driver_id: int, day: str) -> list[dict]:
    """The driver's stops that day, cancelled ones included (the driver app greys them out)."""
    return [_decode(r) for r in rows(conn.execute(
        f"SELECT {COLS} FROM orders o JOIN slots s ON s.id = o.slot_id WHERE o.driver_id = ? AND s.day = ? ORDER BY s.start_local, o.id",
        (driver_id, day),
    ))]


def live_stops_for_driver(conn, driver_id: int, day: str) -> int:
    """How many stops the driver really has that day: cancelled orders keep their driver_id for history but free the van."""
    return conn.execute(
        "SELECT COUNT(*) FROM orders o JOIN slots s ON s.id = o.slot_id WHERE o.driver_id = ? AND s.day = ? AND o.status != 'cancelled'",
        (driver_id, day),
    ).fetchone()[0]


def idempotent_order(conn, tenant_id: int, key: str) -> int | None:
    r = conn.execute("SELECT order_id FROM idempotency WHERE tenant_id = ? AND key = ?", (tenant_id, key)).fetchone()
    return r["order_id"] if r else None


def save_idempotency(conn, tenant_id: int, key: str, order_id: int) -> None:
    conn.execute("INSERT INTO idempotency (tenant_id, key, order_id) VALUES (?, ?, ?)", (tenant_id, key, order_id))
