"""Existing behavior: rate limits, webhook signatures, the activity cache, connections. Keep these green while you work."""
from conftest import ACME, NORTHWIND, sample

from app import ratelimit


def test_rate_limit_is_per_key_with_retry_after(client, monkeypatch):
    monkeypatch.setattr(ratelimit, "DEFAULT_LIMIT", 3)
    for _ in range(3):
        assert client.get("/v1/users", headers=NORTHWIND).status_code == 200
    r = client.get("/v1/users", headers=NORTHWIND)
    assert r.status_code == 429 and int(r.headers["Retry-After"]) >= 1
    assert client.get("/v1/users", headers=ACME).status_code == 200  # another key has its own allowance


def test_webhooks_are_signed_when_the_team_has_a_secret(client, connected, deliveries):
    connected([sample("2026-12-01T09:00:00Z")])
    signature = deliveries[0]["headers"]["Pulse-Signature"]
    t, v1 = signature.split(",")
    assert t.startswith("t=") and v1.startswith("v1=") and len(v1) == 3 + 64


def test_connections_show_provider_and_status(client, connected):
    user = connected([sample("2026-12-01T09:00:00Z")])
    c = client.get(f"/v1/users/{user['id']}", headers=NORTHWIND).json()["connections"][0]
    assert c["provider"] == "fitlink" and c["status"] == "active"


def test_samples_dated_in_the_future_are_not_stored(client, connected):
    user = connected([sample("2026-12-01T09:00:00Z"), sample("2099-01-01T00:00:00Z")])
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2099-01-01", "end": "2099-01-01"}, headers=NORTHWIND)
    assert r.json()["data"] == []


def test_repeated_activity_requests_agree(client, connected):
    user = connected([sample("2026-12-01T09:00:00Z", steps=700), sample("2026-12-02T09:00:00Z", steps=300)])
    url = f"/v1/users/{user['id']}/activity"
    first = client.get(url, params={"start": "2026-12-01", "end": "2026-12-02"}, headers=NORTHWIND).json()
    assert client.get(url, params={"start": "2026-12-01", "end": "2026-12-02"}, headers=NORTHWIND).json() == first
    assert [d["steps"] for d in client.get(url, params={"start": "2026-12-02", "end": "2026-12-03"}, headers=NORTHWIND).json()["data"]] == [300]
