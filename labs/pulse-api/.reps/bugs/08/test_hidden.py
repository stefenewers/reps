"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def test_days_are_in_the_users_time_zone(client, connected):
    # 9:30 pm on Nov 28 in Los Angeles is 05:30 on Nov 29 in UTC.
    user = connected([sample("2026-11-29T05:30:00Z", steps=2741), sample("2026-11-29T18:00:00Z", steps=100)], tz="America/Los_Angeles")
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-11-28", "end": "2026-11-29"}, headers=NORTHWIND)
    assert [(d["date"], d["steps"]) for d in r.json()["data"]] == [("2026-11-28", 2741), ("2026-11-29", 100)]


def test_east_of_utc_too(client, connected):
    # 00:30 on Dec 1 in Tokyo is 15:30 on Nov 30 in UTC.
    user = connected([sample("2026-11-30T15:30:00Z", steps=500)], tz="Asia/Tokyo")
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-12-01", "end": "2026-12-01"}, headers=NORTHWIND)
    assert [d["date"] for d in r.json()["data"]] == ["2026-12-01"]
