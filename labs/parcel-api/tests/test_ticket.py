"""Support's reproduction of ticket PRC-112 (see README, "The ticket"). Fails until the defect is fixed."""


def test_delivered_parcel_cannot_be_cancelled(client, make_parcel):
    p = make_parcel()
    for _ in range(3):
        client.post(f"/parcels/{p['id']}/advance")
    r = client.post(f"/parcels/{p['id']}/cancel")
    assert r.status_code == 409, f"expected 409, got {r.status_code}: {r.text}"
    assert client.get(f"/parcels/{p['id']}").json()["status"] == "delivered"
