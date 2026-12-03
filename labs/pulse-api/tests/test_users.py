"""Existing behavior: users, auth and pagination. Keep these green while you work."""
from conftest import NORTHWIND


def test_health(client):
    assert client.get("/health").json() == {"ok": True}


def test_requests_need_a_known_api_key(client):
    assert client.get("/v1/users").status_code == 401
    assert client.get("/v1/users", headers={"x-api-key": "pk_wrong"}).status_code == 401


def test_create_and_read_user(client, make_user):
    u = make_user("u1", "Europe/Berlin")
    assert u["client_user_id"] == "u1" and u["timezone"] == "Europe/Berlin" and u["connections"] == []
    assert client.get(f"/v1/users/{u['id']}", headers=NORTHWIND).json() == u


def test_duplicate_and_bad_timezone(client, make_user):
    make_user("u1")
    assert client.post("/v1/users", json={"client_user_id": "u1"}, headers=NORTHWIND).status_code == 409
    r = client.post("/v1/users", json={"client_user_id": "u2", "timezone": "Mars/Base"}, headers=NORTHWIND)
    assert r.status_code == 400 and "timezone" in r.json()["detail"]


def test_timezone_spaces_are_ignored(client, make_user):
    assert make_user("u1", " Europe/Berlin ")["timezone"] == "Europe/Berlin"


def test_unknown_user_is_404(client):
    assert client.get("/v1/users/999", headers=NORTHWIND).status_code == 404


def test_list_users_single_page(client, make_user):
    for i in range(3):
        make_user(f"u{i}")
    body = client.get("/v1/users", params={"limit": 10}, headers=NORTHWIND).json()
    assert [u["client_user_id"] for u in body["data"]] == ["u0", "u1", "u2"]
    assert body["next_cursor"] is None


def test_bad_cursor_and_limit(client):
    assert client.get("/v1/users", params={"cursor": "%%%"}, headers=NORTHWIND).status_code == 400
    assert client.get("/v1/users", params={"limit": 0}, headers=NORTHWIND).status_code == 400


def test_request_id_is_echoed(client):
    assert client.get("/health", headers={"X-Request-ID": "trace-1"}).headers["X-Request-ID"] == "trace-1"
