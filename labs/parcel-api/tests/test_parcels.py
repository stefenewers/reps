"""Existing behavior. Keep these green while you work."""


def test_health(client):
    assert client.get("/health").json() == {"ok": True}


def test_create_and_read(client, make_parcel):
    p = make_parcel()
    assert p["id"] == 1 and p["status"] == "created" and p["recipient"] == "Grace"
    r = client.get(f"/parcels/{p['id']}")
    assert r.status_code == 200
    assert r.json() == p


def test_request_id_is_echoed(client):
    r = client.get("/health", headers={"X-Request-ID": "test-123"})
    assert r.headers["X-Request-ID"] == "test-123"
    assert len(client.get("/health").headers["X-Request-ID"]) == 8


def test_unknown_parcel_is_404(client):
    r = client.get("/parcels/999")
    assert r.status_code == 404
    assert r.json() == {"detail": "parcel 999 not found"}


def test_invalid_weight_is_422(client):
    r = client.post("/parcels", json={"sender": "Ada", "recipient": "Grace", "weight_kg": 0})
    assert r.status_code == 422
    assert r.json()["detail"][0]["loc"] == ["body", "weight_kg"]


def test_advance_through_the_flow(client, make_parcel):
    p = make_parcel()
    statuses = [client.post(f"/parcels/{p['id']}/advance").json()["status"] for _ in range(3)]
    assert statuses == ["picked_up", "in_transit", "delivered"]
    assert client.post(f"/parcels/{p['id']}/advance").status_code == 409


def test_cancel_created_parcel(client, make_parcel):
    p = make_parcel()
    r = client.post(f"/parcels/{p['id']}/cancel")
    assert r.status_code == 200 and r.json()["status"] == "cancelled"
    assert client.post(f"/parcels/{p['id']}/cancel").status_code == 409


def test_list_filters_by_status(client, make_parcel):
    a = make_parcel()
    make_parcel(recipient="Lin")
    client.post(f"/parcels/{a['id']}/advance")
    assert [p["id"] for p in client.get("/parcels").json()] == [2, 1]
    assert [p["id"] for p in client.get("/parcels", params={"status": "picked_up"}).json()] == [1]
