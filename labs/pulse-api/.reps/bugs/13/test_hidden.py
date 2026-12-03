"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND, sample


def test_user_responses_never_include_provider_tokens(client, connected):
    user = connected([sample("2026-11-30T09:00:00Z")])
    r = client.get(f"/v1/users/{user['id']}", headers=NORTHWIND)
    assert "fl_at_" not in r.text and "fl_rt_" not in r.text
    assert set(r.json()["connections"][0]) == {"provider", "status", "last_synced"}


def test_the_connect_response_does_not_echo_tokens_either(client, make_user, fake):
    user = make_user("u2")
    tokens = fake.issue_tokens("u2")
    r = client.post(f"/v1/users/{user['id']}/connections/fitlink", json={"access_token": tokens["access_token"], "refresh_token": tokens["refresh_token"]}, headers=NORTHWIND)
    assert r.status_code == 201
    assert "access_token" not in r.text and "refresh_token" not in r.text
