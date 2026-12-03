"""Tenants (the companies that use the API), their depots and lab state. SQL only: no rules."""
import json

from app.store.db import one, rows


def by_key(conn, api_key: str) -> dict | None:
    t = one(conn.execute("SELECT id, name, ref_prefix, sms_sender, flags FROM tenants WHERE api_key = ?", (api_key,)))
    if t:
        t["flags"] = json.loads(t["flags"] or "{}")
    return t


def get(conn, tenant_id: int) -> dict | None:
    t = one(conn.execute("SELECT id, name, ref_prefix, sms_sender, flags FROM tenants WHERE id = ?", (tenant_id,)))
    if t:
        t["flags"] = json.loads(t["flags"] or "{}")
    return t


def insert(conn, name: str, api_key: str, ref_prefix: str, sms_sender: str, flags: dict | None = None) -> int:
    return conn.execute(
        "INSERT INTO tenants (name, api_key, ref_prefix, sms_sender, flags) VALUES (?, ?, ?, ?, ?)",
        (name, api_key, ref_prefix, sms_sender, json.dumps(flags or {})),
    ).lastrowid


def insert_depot(conn, tenant_id: int, name: str, tz: str, lat: float, lng: float) -> int:
    return conn.execute(
        "INSERT INTO depots (tenant_id, name, timezone, lat, lng) VALUES (?, ?, ?, ?, ?)", (tenant_id, name, tz, lat, lng)
    ).lastrowid


def depot(conn, tenant_id: int, depot_id: int) -> dict | None:
    return one(conn.execute("SELECT * FROM depots WHERE id = ? AND tenant_id = ?", (depot_id, tenant_id)))


def depots(conn, tenant_id: int) -> list[dict]:
    return rows(conn.execute("SELECT * FROM depots WHERE tenant_id = ? ORDER BY id", (tenant_id,)))


def lab_get(conn, key: str) -> str | None:
    r = conn.execute("SELECT value FROM lab_state WHERE key = ?", (key,)).fetchone()
    return r["value"] if r else None


def lab_set(conn, key: str, value: str) -> None:
    conn.execute("INSERT OR REPLACE INTO lab_state (key, value) VALUES (?, ?)", (key, value))
