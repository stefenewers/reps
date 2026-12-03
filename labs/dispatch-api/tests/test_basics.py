"""Existing behavior: auth, request ids, depots. Keep these green while you work."""
from conftest import ADMIN, FERNWAY, OAKLINE


def test_health(client):
    assert client.get("/health").json() == {"ok": True}


def test_requests_need_a_known_api_key(client):
    assert client.get("/v1/depots").status_code == 401
    assert client.get("/v1/depots", headers={"x-api-key": "pk_wrong"}).status_code == 401


def test_admin_routes_need_the_admin_key(client):
    assert client.get("/v1/admin/jobs", headers=FERNWAY).status_code == 401
    assert client.get("/v1/admin/jobs", headers=ADMIN).status_code == 200


def test_request_id_is_echoed(client):
    assert client.get("/health", headers={"X-Request-ID": "trace-1"}).headers["X-Request-ID"] == "trace-1"


def test_depots_belong_to_their_tenant(client):
    assert [d["name"] for d in client.get("/v1/depots", headers=FERNWAY).json()["data"]] == ["Brookside"]
    assert [d["name"] for d in client.get("/v1/depots", headers=OAKLINE).json()["data"]] == ["Harbor"]
