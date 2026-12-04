"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND


def test_the_default_page_is_50_users(client, make_user):
    for i in range(60):
        make_user(f"u{i}")
    body = client.get("/v1/users", headers=NORTHWIND).json()
    assert len(body["data"]) == 50
    assert body["next_cursor"] is not None


def test_an_explicit_limit_still_wins(client, make_user):
    for i in range(12):
        make_user(f"u{i}")
    assert len(client.get("/v1/users", params={"limit": 10}, headers=NORTHWIND).json()["data"]) == 10
