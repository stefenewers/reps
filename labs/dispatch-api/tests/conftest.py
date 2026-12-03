import os

import pytest
from fastapi.testclient import TestClient

from app import cache
from app.core import clock
from app.main import app
from app.store import db, drivers, slots, tenants

FERNWAY = {"x-api-key": "pk_test_fernway"}
OAKLINE = {"x-api-key": "pk_test_oakline"}
ADMIN = {"x-admin-key": "adm_test_local"}
TODAY, FRI, SAT = "2026-12-03", "2026-12-04", "2026-12-05"  # the lab clock starts at 2026-12-03T15:00:00Z
BROOKSIDE, HARBOR = 1, 2  # depot ids in the test world: Fernway in Chicago, Oakline in Los Angeles time
NEAR = {BROOKSIDE: (41.8600, -87.6600), HARBOR: (33.7800, -118.2000)}


@pytest.fixture
def client(tmp_path, monkeypatch):
    """A TestClient on a fresh database: two tenants with one depot each, no drivers, slots or orders (no demo seed)."""
    monkeypatch.setenv("DISPATCH_DB", str(tmp_path / "test.db"))
    monkeypatch.setenv("DISPATCH_SEED", "0")
    for name in list(os.environ):
        if name.startswith("DISPATCH_FLAG_"):
            monkeypatch.delenv(name)
    clock.reset()
    cache.clear()
    conn = db.connect()
    fw = tenants.insert(conn, "Fernway Market", "pk_test_fernway", "FW", "Fernway")
    ok = tenants.insert(conn, "Oakline Furniture", "pk_test_oakline", "OK", "Oakline", {"surge_pricing": False})
    tenants.insert_depot(conn, fw, "Brookside", "America/Chicago", 41.8507, -87.6694)
    tenants.insert_depot(conn, ok, "Harbor", "America/Los_Angeles", 33.7712, -118.2105)
    conn.commit()
    conn.close()
    with TestClient(app) as c:
        yield c
    clock.reset()
    cache.clear()


class World:
    """Writes straight to the test database, for the things the API cannot create (slots, drivers, shifts)."""

    def _write(self, fn):
        conn = db.connect()
        try:
            result = fn(conn)
            conn.commit()
            return result
        finally:
            conn.close()

    def slot(self, depot=BROOKSIDE, day=FRI, start="10:00", end="12:00", capacity=4) -> int:
        tenant_id = 1 if depot == BROOKSIDE else 2
        return self._write(lambda c: slots.insert(c, tenant_id, depot, day, start, end, capacity))

    def driver(self, depot=BROOKSIDE, name="Ana Ruiz", phone="+13125550141", shift=("08:00", "16:00"), days=(FRI,)) -> int:
        tenant_id, tz = (1, "America/Chicago") if depot == BROOKSIDE else (2, "America/Los_Angeles")

        def make(c):
            driver_id = drivers.insert(c, tenant_id, depot, name, phone, tz)
            for day in days:
                drivers.insert_shift(c, driver_id, day, *shift)
            return driver_id

        return self._write(make)


@pytest.fixture
def world(client):
    return World()


@pytest.fixture
def book(client):
    """POST /v1/orders with a valid body. Pass slot_id or hold_token; `expect` is the status code to assert."""

    def _book(slot_id=None, headers=FERNWAY, depot=BROOKSIDE, expect=201, extra_headers=None, **fields):
        lat, lng = NEAR[depot]
        body = {"customer_name": "Test Customer", "customer_phone": "+17735550199", "address": "1 Test St", "lat": lat, "lng": lng}
        body |= ({"slot_id": slot_id} if slot_id else {}) | fields
        r = client.post("/v1/orders", json=body, headers=headers | (extra_headers or {}))
        assert r.status_code == expect, r.text
        return r.json()

    return _book


@pytest.fixture
def run_jobs(client):
    """Run the worker once (POST /v1/admin/jobs/run) and return its summary."""

    def _run():
        r = client.post("/v1/admin/jobs/run", headers=ADMIN)
        assert r.status_code == 200, r.text
        return r.json()

    return _run


def jobs(client, status=None):
    return client.get("/v1/admin/jobs", params={"status": status} if status else {}, headers=ADMIN).json()["data"]


def sent(client, headers=FERNWAY):
    return client.get("/v1/notifications", headers=headers).json()["data"]
