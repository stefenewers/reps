"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import ACME, NORTHWIND, sample


def test_another_teams_user_is_404(client, make_user):
    theirs = make_user("nw_1", headers=NORTHWIND)
    assert client.get(f"/v1/users/{theirs['id']}", headers=ACME).status_code == 404
    assert client.get(f"/v1/users/{theirs['id']}", headers=NORTHWIND).status_code == 200


def test_another_teams_activity_and_sync_are_404(client, connected):
    theirs = connected([sample("2026-11-30T12:00:00Z")])
    assert client.get(f"/v1/users/{theirs['id']}/activity", params={"start": "2026-11-30", "end": "2026-11-30"}, headers=ACME).status_code == 404
    assert client.post(f"/v1/users/{theirs['id']}/sync", headers=ACME).status_code == 404
