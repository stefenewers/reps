import pytest
from fastapi.testclient import TestClient

from app import db, repository, webhooks
from app.main import app
from app.providers import fitlink
from app.providers.fake_fitlink import FakeFitlink

NORTHWIND = {"x-api-key": "pk_test_northwind"}
ACME = {"x-api-key": "pk_test_acme"}


class Clock:
    def __init__(self, t=1_800_000_000.0):
        self.t = t

    def __call__(self):
        return self.t


@pytest.fixture
def clock():
    return Clock()


@pytest.fixture
def fake(clock):
    f = FakeFitlink(clock=clock)
    fitlink.set_transport(f)
    return f


@pytest.fixture
def deliveries():
    """Captures webhook deliveries. Set `deliveries.status` to choose what the customer's endpoint answers."""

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
def client(tmp_path, monkeypatch, fake, deliveries):
    """A TestClient on a fresh database with two teams and no users (the demo seed is off)."""
    monkeypatch.setenv("PULSE_DB", str(tmp_path / "test.db"))
    monkeypatch.setenv("PULSE_SEED", "0")
    conn = db.connect()
    repository.insert_team(conn, "Northwind Health", "pk_test_northwind", "https://example.test/hooks", "whsec_test_northwind")
    repository.insert_team(conn, "Acme Fitness", "pk_test_acme", "https://example.test/acme")
    conn.commit()
    conn.close()
    with TestClient(app) as c:
        yield c


@pytest.fixture
def make_user(client):
    def _make(client_user_id="u1", tz="UTC", headers=NORTHWIND):
        r = client.post("/v1/users", json={"client_user_id": client_user_id, "timezone": tz}, headers=headers)
        assert r.status_code == 201, r.text
        return r.json()

    return _make


def sample(ts, steps=1000, metres=780.0, unit="m", calories=45.0, heart_rate=70):
    """One sample in Fitlink's wire format."""
    value = metres if unit == "m" else metres / 1000
    return {"timestamp": ts, "steps": steps, "distance": {"value": value, "unit": unit}, "calories": calories, "heart_rate": heart_rate}


@pytest.fixture
def connected(client, fake, make_user):
    """A Northwind user connected to Fitlink with the given provider samples, synced once."""

    def _connect(samples, client_user_id="u1", tz="UTC", sync=True):
        user = make_user(client_user_id, tz)
        fake.add_subject(client_user_id, samples)
        tokens = fake.issue_tokens(client_user_id)
        r = client.post(f"/v1/users/{user['id']}/connections/fitlink", json={"access_token": tokens["access_token"], "refresh_token": tokens["refresh_token"]}, headers=NORTHWIND)
        assert r.status_code == 201, r.text
        if sync:
            r = client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND)
            assert r.status_code == 200, r.text
        return user

    return _connect
