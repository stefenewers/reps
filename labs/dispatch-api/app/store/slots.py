"""Delivery slots and holds. SQL only: capacity rules live in app/domain/slots.py."""
from app.store.db import one, rows


def insert(conn, tenant_id: int, depot_id: int, day: str, start: str, end: str, capacity: int) -> int:
    return conn.execute(
        "INSERT INTO slots (tenant_id, depot_id, day, start_local, end_local, capacity) VALUES (?, ?, ?, ?, ?, ?)",
        (tenant_id, depot_id, day, start, end, capacity),
    ).lastrowid


def get(conn, tenant_id: int, slot_id: int) -> dict | None:
    return one(conn.execute("SELECT * FROM slots WHERE id = ? AND tenant_id = ?", (slot_id, tenant_id)))


def for_depot_day(conn, tenant_id: int, depot_id: int, day: str) -> list[dict]:
    return rows(conn.execute(
        "SELECT * FROM slots WHERE tenant_id = ? AND depot_id = ? AND day = ? ORDER BY start_local", (tenant_id, depot_id, day)
    ))


def count_booked(conn, slot_id: int) -> int:
    """Orders that take a place in the slot (cancelled ones give it back)."""
    return conn.execute("SELECT COUNT(*) FROM orders WHERE slot_id = ? AND status != 'cancelled'", (slot_id,)).fetchone()[0]


def count_active_holds(conn, slot_id: int, now_iso: str) -> int:
    """Holds that still reserve a place: not released (or used for an order) and not yet expired."""
    return conn.execute(
        "SELECT COUNT(*) FROM holds WHERE slot_id = ? AND released = 0 AND expires_at > ?", (slot_id, now_iso)
    ).fetchone()[0]


def insert_hold(conn, tenant_id: int, slot_id: int, token: str, expires_at: str) -> int:
    return conn.execute(
        "INSERT INTO holds (tenant_id, slot_id, token, expires_at) VALUES (?, ?, ?, ?)", (tenant_id, slot_id, token, expires_at)
    ).lastrowid


def hold_by_token(conn, tenant_id: int, token: str) -> dict | None:
    return one(conn.execute("SELECT * FROM holds WHERE token = ? AND tenant_id = ?", (token, tenant_id)))


def release_hold(conn, hold_id: int) -> None:
    conn.execute("UPDATE holds SET released = 1 WHERE id = ?", (hold_id,))


def expired_holds(conn, now_iso: str) -> list[dict]:
    return rows(conn.execute("SELECT * FROM holds WHERE released = 0 AND expires_at <= ?", (now_iso,)))
