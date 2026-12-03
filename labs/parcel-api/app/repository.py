"""The only module that writes SQL. No rules, no HTTP. Values always go in as ? parameters."""
import sqlite3

COLUMNS = "id, sender, recipient, weight_kg, status, created_at"


def _row(row):
    return None if row is None else dict(row)


def insert(conn: sqlite3.Connection, sender: str, recipient: str, weight_kg: float) -> int:
    cur = conn.execute(
        "INSERT INTO parcels (sender, recipient, weight_kg) VALUES (?, ?, ?)",
        (sender, recipient, weight_kg),
    )
    return cur.lastrowid


def get(conn: sqlite3.Connection, parcel_id: int):
    return _row(conn.execute(f"SELECT {COLUMNS} FROM parcels WHERE id = ?", (parcel_id,)).fetchone())


def list_all(conn: sqlite3.Connection, status: str | None = None):
    if status is None:
        rows = conn.execute(f"SELECT {COLUMNS} FROM parcels ORDER BY id DESC").fetchall()
    else:
        rows = conn.execute(f"SELECT {COLUMNS} FROM parcels WHERE status = ? ORDER BY id DESC", (status,)).fetchall()
    return [dict(r) for r in rows]


def set_status(conn: sqlite3.Connection, parcel_id: int, status: str) -> None:
    conn.execute("UPDATE parcels SET status = ? WHERE id = ?", (status, parcel_id))
