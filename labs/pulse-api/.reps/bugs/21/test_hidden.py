"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def week_of(client, connected):
    user = connected([sample("2026-11-24T12:00:00Z", steps=100), sample("2026-11-26T12:00:00Z", steps=200), sample("2026-11-30T12:00:00Z", steps=300)])
    url = f"/v1/users/{user['id']}/activity"
    return lambda start, end: [d["steps"] for d in client.get(url, params={"start": start, "end": end}, headers=NORTHWIND).json()["data"]]


def test_a_single_day_first_does_not_shrink_the_week(client, connected):
    steps = week_of(client, connected)
    assert steps("2026-11-24", "2026-11-24") == [100]
    assert steps("2026-11-24", "2026-11-30") == [100, 200, 300]


def test_the_week_first_does_not_grow_the_single_day(client, connected):
    steps = week_of(client, connected)
    assert steps("2026-11-24", "2026-11-30") == [100, 200, 300]
    assert steps("2026-11-24", "2026-11-24") == [100]
    assert steps("2026-11-24", "2026-11-26") == [100, 200]
