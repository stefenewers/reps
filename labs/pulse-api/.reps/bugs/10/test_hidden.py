"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def test_daily_calories_keep_the_decimals(client, connected):
    user = connected([sample("2026-11-30T09:00:00Z", calories=50.3), sample("2026-11-30T15:00:00Z", calories=48.9)])
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-11-30", "end": "2026-11-30"}, headers=NORTHWIND)
    assert r.json()["data"][0]["calories"] == 99.2


def test_small_samples_are_not_dropped_to_zero(client, connected):
    user = connected([sample(f"2026-11-30T0{h}:00:00Z", calories=0.6) for h in range(5)])
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-11-30", "end": "2026-11-30"}, headers=NORTHWIND)
    assert r.json()["data"][0]["calories"] == 3.0
