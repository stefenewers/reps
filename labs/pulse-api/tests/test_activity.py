"""Existing behavior: sync and daily activity. Keep these green while you work."""
from conftest import NORTHWIND, sample


def test_sync_stores_samples_and_sends_a_webhook(client, connected, deliveries):
    user = connected([sample("2026-12-01T09:00:00Z"), sample("2026-12-01T15:00:00Z")])
    assert len(deliveries) == 1
    assert deliveries[0]["headers"]["Idempotency-Key"].startswith("evt_")
    again = client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND).json()
    assert again["samples"] == 0  # nothing new since the last sync


def test_daily_totals(client, connected):
    user = connected([sample("2026-12-01T09:00:00Z", steps=1000), sample("2026-12-01T15:00:00Z", steps=500, heart_rate=90), sample("2026-12-02T09:00:00Z", steps=200)])
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-12-01", "end": "2026-12-03"}, headers=NORTHWIND)
    assert r.status_code == 200, r.text
    days = r.json()["data"]
    assert [d["date"] for d in days] == ["2026-12-01", "2026-12-02"]
    assert days[0]["steps"] == 1500 and days[0]["avg_heart_rate"] == 80.0


def test_activity_validates_dates(client, connected):
    user = connected([sample("2026-12-01T09:00:00Z")])
    url = f"/v1/users/{user['id']}/activity"
    assert client.get(url, params={"start": "12/01/2026", "end": "2026-12-02"}, headers=NORTHWIND).status_code == 400
    assert client.get(url, params={"start": "2026-12-02", "end": "2026-12-01"}, headers=NORTHWIND).status_code == 400


def test_sync_without_a_connection_is_404(client, make_user):
    u = make_user()
    assert client.post(f"/v1/users/{u['id']}/sync", headers=NORTHWIND).status_code == 404
