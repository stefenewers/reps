"""SQLite connection and schema. One file in the lab folder (or PULSE_DB, which the tests set)."""
import os
import sqlite3
from pathlib import Path

LAB_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB = LAB_DIR / "pulse.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    api_key TEXT NOT NULL UNIQUE,
    webhook_url TEXT,
    webhook_secret TEXT
);
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER NOT NULL REFERENCES teams(id),
    client_user_id TEXT NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (team_id, client_user_id)
);
CREATE TABLE IF NOT EXISTS connections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    provider TEXT NOT NULL,
    access_token TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    last_synced TEXT,
    UNIQUE (user_id, provider)
);
-- Raw samples as the provider sent them, normalized to SI units: timestamps in UTC, distance in metres.
CREATE TABLE IF NOT EXISTS samples (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    provider TEXT NOT NULL,
    ts TEXT NOT NULL,
    steps INTEGER NOT NULL,
    distance_m REAL NOT NULL,
    calories REAL NOT NULL,
    heart_rate REAL,
    UNIQUE (user_id, provider, ts)
);
"""


def db_path() -> Path:
    return Path(os.environ.get("PULSE_DB", DEFAULT_DB))


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(db_path())
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    return conn


def get_conn():
    """FastAPI dependency: one connection per request, committed and closed afterwards."""
    conn = connect()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()
