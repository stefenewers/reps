"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import NORTHWIND


def test_paging_returns_every_user_exactly_once(client, make_user):
    for i in range(7):
        make_user(f"u{i}")
    seen, cursor = [], None
    for _ in range(10):
        params = {"limit": 3} | ({"cursor": cursor} if cursor else {})
        body = client.get("/v1/users", params=params, headers=NORTHWIND).json()
        seen += [u["client_user_id"] for u in body["data"]]
        cursor = body["next_cursor"]
        if cursor is None:
            break
    assert seen == [f"u{i}" for i in range(7)]


def test_an_exact_multiple_ends_with_a_null_cursor(client, make_user):
    for i in range(4):
        make_user(f"u{i}")
    first = client.get("/v1/users", params={"limit": 2}, headers=NORTHWIND).json()
    second = client.get("/v1/users", params={"limit": 2, "cursor": first["next_cursor"]}, headers=NORTHWIND).json()
    assert [u["client_user_id"] for u in second["data"]] == ["u2", "u3"] and second["next_cursor"] is None
