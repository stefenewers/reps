"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def test_a_future_sample_does_not_stop_later_syncs(client, connected, fake):
    user = connected([sample("2026-11-30T09:00:00Z"), sample("2099-01-01T00:00:00Z")])
    assert client.get(f"/v1/users/{user['id']}", headers=NORTHWIND).json()["connections"][0]["last_synced"] == "2026-11-30T09:00:00Z"
    fake.add_subject("u1", [sample("2026-12-01T09:00:00Z", steps=321)])
    assert client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND).json()["samples"] == 1
    r = client.get(f"/v1/users/{user['id']}/activity", params={"start": "2026-12-01", "end": "2026-12-01"}, headers=NORTHWIND)
    assert [d["steps"] for d in r.json()["data"]] == [321]


def test_a_sync_of_only_future_samples_keeps_the_cursor(client, connected, fake):
    user = connected([sample("2026-11-30T09:00:00Z")])
    fake.add_subject("u1", [sample("2099-01-01T00:00:00Z")])
    assert client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND).json()["samples"] == 0
    assert client.get(f"/v1/users/{user['id']}", headers=NORTHWIND).json()["connections"][0]["last_synced"] == "2026-11-30T09:00:00Z"
