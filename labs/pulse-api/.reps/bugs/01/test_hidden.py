"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def test_a_day_without_heart_rate_is_not_an_error(client, connected):
    user = connected([sample("2026-11-26T09:00:00Z", heart_rate=None), sample("2026-11-26T15:00:00Z", heart_rate=None), sample("2026-11-27T09:00:00Z", heart_rate=80)])
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-11-26", "end": "2026-11-27"}, headers=NORTHWIND)
    assert r.status_code == 200, r.text
    days = {d["date"]: d for d in r.json()["data"]}
    assert days["2026-11-26"]["avg_heart_rate"] is None
    assert days["2026-11-26"]["steps"] == 2000
    assert days["2026-11-27"]["avg_heart_rate"] == 80.0


def test_partial_heart_rate_averages_the_readings_only(client, connected):
    user = connected([sample("2026-11-26T09:00:00Z", heart_rate=None), sample("2026-11-26T15:00:00Z", heart_rate=90)])
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-11-26", "end": "2026-11-26"}, headers=NORTHWIND)
    assert r.json()["data"][0]["avg_heart_rate"] == 90.0
