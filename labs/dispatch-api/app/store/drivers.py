"""Drivers and shifts. SQL only."""
from app.store.db import one, rows


def insert(conn, tenant_id: int, depot_id: int, name: str, phone: str, tz: str) -> int:
    return conn.execute(
        "INSERT INTO drivers (tenant_id, depot_id, name, phone, timezone) VALUES (?, ?, ?, ?, ?)", (tenant_id, depot_id, name, phone, tz)
    ).lastrowid


def insert_shift(conn, driver_id: int, day: str, start: str, end: str) -> int:
    return conn.execute(
        "INSERT INTO shifts (driver_id, day, start_local, end_local) VALUES (?, ?, ?, ?)", (driver_id, day, start, end)
    ).lastrowid


def get(conn, tenant_id: int, driver_id: int) -> dict | None:
    return one(conn.execute("SELECT * FROM drivers WHERE id = ? AND tenant_id = ?", (driver_id, tenant_id)))


def by_id(conn, driver_id: int) -> dict | None:
    """Unscoped: for background jobs that already hold a tenant-checked order."""
    return one(conn.execute("SELECT * FROM drivers WHERE id = ?", (driver_id,)))


def for_tenant(conn, tenant_id: int) -> list[dict]:
    return rows(conn.execute("SELECT * FROM drivers WHERE tenant_id = ? ORDER BY id", (tenant_id,)))


def active_for_depot(conn, depot_id: int) -> list[dict]:
    return rows(conn.execute("SELECT * FROM drivers WHERE depot_id = ? AND active = 1 ORDER BY id", (depot_id,)))


def shift_for(conn, driver_id: int, day: str) -> dict | None:
    return one(conn.execute("SELECT * FROM shifts WHERE driver_id = ? AND day = ?", (driver_id, day)))


def on_shift(conn, tenant_id: int, day: str) -> list[dict]:
    """Drivers of the tenant with a shift that day, with their depot and shift times."""
    return rows(conn.execute(
        """SELECT d.id, d.name, d.phone, d.depot_id, p.name AS depot, s.start_local, s.end_local
           FROM drivers d JOIN shifts s ON s.driver_id = d.id JOIN depots p ON p.id = d.depot_id
           WHERE d.tenant_id = ? AND s.day = ? AND d.active = 1 ORDER BY d.id""",
        (tenant_id, day),
    ))
