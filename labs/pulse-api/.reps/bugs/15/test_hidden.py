"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def test_a_sync_makes_new_data_visible_at_once(client, connected, fake, make_user):
    make_user("someone_else")  # so the patient's user id is not the same number as the team id
    user = connected([sample("2026-11-30T09:00:00Z", steps=100)], client_user_id="p1")
    url, week = f"/v1/users/{user['id']}/activity", {"start": "2026-11-24", "end": "2026-11-30"}
    assert [d["steps"] for d in client.get(url, params=week, headers=NORTHWIND).json()["data"]] == [100]
    fake.add_subject("p1", [sample("2026-11-30T15:00:00Z", steps=50)])
    assert client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND).json()["samples"] == 1
    assert [d["steps"] for d in client.get(url, params=week, headers=NORTHWIND).json()["data"]] == [150]


def test_a_first_sync_fills_an_empty_cached_week(client, connected, fake, make_user):
    make_user("someone_else")
    user = connected([sample("2026-11-30T09:00:00Z", steps=100)], client_user_id="p1", sync=False)
    url, week = f"/v1/users/{user['id']}/activity", {"start": "2026-11-24", "end": "2026-11-30"}
    assert client.get(url, params=week, headers=NORTHWIND).json()["data"] == []
    assert client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND).status_code == 200
    assert len(client.get(url, params=week, headers=NORTHWIND).json()["data"]) == 1
