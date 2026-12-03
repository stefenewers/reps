"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def test_the_end_date_is_included(client, connected):
    user = connected([sample("2026-11-29T12:00:00Z"), sample("2026-11-30T12:00:00Z", steps=321)])
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-11-29", "end": "2026-11-30"}, headers=NORTHWIND)
    assert [d["date"] for d in r.json()["data"]] == ["2026-11-29", "2026-11-30"]


def test_a_single_day_range_returns_that_day(client, connected):
    user = connected([sample("2026-11-30T12:00:00Z", steps=321)])
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-11-30", "end": "2026-11-30"}, headers=NORTHWIND)
    assert r.json()["data"] == [{"date": "2026-11-30", "steps": 321, "distance_km": 0.78, "calories": 45.0, "avg_heart_rate": 70.0}]
