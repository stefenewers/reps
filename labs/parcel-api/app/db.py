"""SQLite connection and schema. The database is one file in the lab folder (or PARCEL_DB, used by the tests)."""
import os
import sqlite3
from pathlib import Path

LAB_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB = LAB_DIR / "parcels.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS parcels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender TEXT NOT NULL,
    recipient TEXT NOT NULL,
    weight_kg REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'created',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
"""


def db_path() -> Path:
    return Path(os.environ.get("PARCEL_DB", DEFAULT_DB))


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(db_path())
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    return conn


def get_conn():
    """FastAPI dependency: one connection per request, closed afterwards."""
    conn = connect()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()
