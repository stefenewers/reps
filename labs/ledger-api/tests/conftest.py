from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app import db, repository, timeutil, webhooks
from app.main import app
from app.processor import client as tessera
from app.processor.fake import FakeTessera

LUMEN = {"x-api-key": "pk_test_lumen"}  # USD, America/Los_Angeles
KESTREL = {"x-api-key": "pk_test_kestrel"}  # EUR, Europe/Berlin
SECRETS = {"pk_test_lumen": "whsec_lumen_test", "pk_test_kestrel": "whsec_kestrel_test"}


class Clock:
    """The app clock in tests. Each reading moves one second on, unless frozen."""

    def __init__(self, start="2026-12-01T12:00:00Z"):
        self.t = datetime.fromisoformat(start.replace("Z", "+00:00"))
        self.frozen = False

    def __call__(self):
        now = self.t
        if not self.frozen:
            self.t += timedelta(seconds=1)
        return now.astimezone(timezone.utc)


@pytest.fixture
def clock():
    c = Clock()
    timeutil.set_clock(c)
    yield c
    timeutil.set_clock(None)


@pytest.fixture
def processor():
    fake = FakeTessera()
    tessera.set_transport(fake)
    return fake


@pytest.fixture
def deliveries():
    """Captures webhook deliveries. Set `deliveries.status` to choose what the merchant's endpoint answers."""

    class Capture(list):
        status = 200

    sent = Capture()

    def sender(url, body, headers):
        sent.append({"url": url, "body": body, "headers": headers})
        return sent.status

    webhooks.set_sender(sender)
    yield sent
    webhooks.set_sender(webhooks.default_sender)


@pytest.fixture
def client(tmp_path, monkeypatch, clock, processor, deliveries):
    """A TestClient on a fresh database with two merchants and their plans, and no customers (the demo seed is off)."""
    monkeypatch.setenv("LEDGER_DB", str(tmp_path / "test.db"))
    monkeypatch.setenv("LEDGER_SEED", "0")
    conn = db.connect()
    lumen = repository.insert_merchant(conn, "Lumen Forms", "pk_test_lumen", "usd", "America/Los_Angeles", "https://example.test/lumen", SECRETS["pk_test_lumen"])
    kestrel = repository.insert_merchant(conn, "Kestrel Docs", "pk_test_kestrel", "eur", "Europe/Berlin", "https://example.test/kestrel", SECRETS["pk_test_kestrel"])
    for mid in (lumen, kestrel):
        repository.insert_plan(conn, mid, "starter", "Starter", 3000)
        repository.insert_plan(conn, mid, "pro", "Pro", 9000)
    conn.commit()
    conn.close()
    with TestClient(app) as c:
        yield c


@pytest.fixture
def make_customer(client):
    def _make(name="Test Customer", tax_rate_bps=0, card="tok_visa", headers=LUMEN):
        r = client.post("/v1/customers", json={"name": name, "email": "billing@test.example", "tax_rate_bps": tax_rate_bps, "card": card}, headers=headers)
        assert r.status_code == 201, r.text
        return r.json()

    return _make


@pytest.fixture
def make_invoice(client, make_customer):
    """An invoice for a new customer, finalized (open) unless finalize=False. `lines` are (quantity, unit_amount) pairs."""

    def _make(lines=((1, 5000),), tax_rate_bps=0, discount_bps=0, card="tok_visa", headers=LUMEN, finalize=True, name="Test Customer"):
        customer = make_customer(name, tax_rate_bps, card, headers)
        body = {"customer": customer["id"], "discount_bps": discount_bps, "lines": [{"description": f"Item {i}", "quantity": q, "unit_amount": a} for i, (q, a) in enumerate(lines)]}
        r = client.post("/v1/invoices", json=body, headers=headers)
        assert r.status_code == 201, r.text
        if finalize:
            r = client.post(f"/v1/invoices/{r.json()['id']}/finalize", headers=headers)
            assert r.status_code == 200, r.text
        return r.json()

    return _make


@pytest.fixture
def pay(client):
    def _pay(invoice_id, headers=LUMEN, key=None, **extra):
        return client.post("/v1/payments", json={"invoice": invoice_id, **extra}, headers=headers | ({"Idempotency-Key": key} if key else {}))

    return _pay
