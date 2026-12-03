"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def test_connecting_twice_is_a_409_not_a_500(client, connected, fake):
    user = connected([sample("2026-11-30T09:00:00Z")])
    tokens = fake.issue_tokens("u1")
    r = client.post(f"/v1/users/{user['id']}/connections/fitlink", json={"access_token": tokens["access_token"], "refresh_token": tokens["refresh_token"]}, headers=NORTHWIND)
    assert r.status_code == 409, r.text
    assert "already connected" in r.json()["detail"]


def test_the_existing_connection_still_works_after_a_retry(client, connected, fake):
    user = connected([sample("2026-11-30T09:00:00Z")])
    client.post(f"/v1/users/{user['id']}/connections/fitlink", json={"access_token": "fl_at_x", "refresh_token": "fl_rt_x"}, headers=NORTHWIND)
    connections = client.get(f"/v1/users/{user['id']}", headers=NORTHWIND).json()["connections"]
    assert [(c["provider"], c["status"]) for c in connections] == [("fitlink", "active")]
    assert client.post(f"/v1/users/{user['id']}/sync", headers=NORTHWIND).status_code == 200
