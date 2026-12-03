import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    """A TestClient on a fresh, empty database file per test (never the lab's parcels.db)."""
    monkeypatch.setenv("PARCEL_DB", str(tmp_path / "test.db"))
    with TestClient(app) as c:
        yield c


@pytest.fixture
def make_parcel(client):
    def _make(**overrides):
        body = {"sender": "Ada", "recipient": "Grace", "weight_kg": 2.5}
        body.update(overrides)
        r = client.post("/parcels", json=body)
        assert r.status_code == 201, r.text
        return r.json()

    return _make
