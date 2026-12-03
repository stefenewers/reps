"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def test_sync_survives_an_expired_access_token(client, connected, clock):
    user = connected([sample("2026-11-30T12:00:00Z")])
    clock.t += 7200  # two hours later: the access token has expired
    r = client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND)
    assert r.status_code == 200, r.text
    assert client.get(f"/v1/users/{user['id']}", headers=NORTHWIND).json()["connections"][0]["status"] == "active"


def test_the_new_tokens_are_saved_and_reused(client, connected, clock, fake):
    user = connected([sample("2026-11-30T12:00:00Z")])
    clock.t += 7200
    assert client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND).status_code == 200
    fake.calls.clear()
    assert client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND).status_code == 200
    assert fake.calls == ["GET /v2/samples"]  # no second refresh: the saved token works
