"""Existing behavior: booking, reading, cancelling and driver-app status updates."""
from conftest import FERNWAY, OAKLINE, TODAY


def test_book_with_a_slot(client, world, book):
    slot = world.slot(capacity=2)
    order = book(slot)
    assert order["ref"] == "FW-1001" and order["status"] == "scheduled" and order["slot"]["id"] == slot
    assert order["price"]["lines"][0] == {"code": "base", "amount_cents": 899}
    assert client.get(f"/v1/orders/{order['ref']}", headers=FERNWAY).json()["events"][0]["status"] == "scheduled"


def test_a_full_slot_is_409(client, world, book):
    slot = world.slot(capacity=1)
    book(slot)
    r = client.post("/v1/orders", json={"slot_id": slot, "customer_name": "B", "customer_phone": "+17735550198", "address": "2 Test St", "lat": 41.86, "lng": -87.66}, headers=FERNWAY)
    assert r.status_code == 409 and "full" in r.json()["detail"]


def test_orders_are_private_to_their_tenant(client, world, book):
    ref = book(world.slot())["ref"]
    assert client.get(f"/v1/orders/{ref}", headers=OAKLINE).status_code == 404


def test_cancelling_gives_the_place_back(client, world, book):
    slot = world.slot(capacity=1)
    ref = book(slot)["ref"]
    r = client.post(f"/v1/orders/{ref}/cancel", json={"reason": "moved house"}, headers=FERNWAY)
    assert r.status_code == 200 and r.json()["status"] == "cancelled"
    assert r.json()["refund_cents"] == r.json()["price"]["total_cents"]  # more than 2 hours ahead: full refund
    book(slot, customer_phone="+17735550198")


def test_late_cancellation_refunds_half(client, world, book):
    order = book(world.slot(day=TODAY, start="10:00", end="12:00"))  # starts 16:00Z, the clock is at 15:00Z
    body = client.post(f"/v1/orders/{order['ref']}/cancel", headers=FERNWAY).json()
    assert body["refund_cents"] == order["price"]["total_cents"] // 2


def test_driver_app_status_flow(client, world, book, run_jobs):
    world.driver()
    ref = book(world.slot())["ref"]
    run_jobs()
    assert client.get(f"/v1/orders/{ref}", headers=FERNWAY).json()["status"] == "assigned"
    for status in ("out_for_delivery", "delivered"):
        assert client.post(f"/v1/orders/{ref}/status", json={"status": status}, headers=FERNWAY).status_code == 200
    assert client.post(f"/v1/orders/{ref}/status", json={"status": "out_for_delivery"}, headers=FERNWAY).status_code == 409
    assert client.post(f"/v1/orders/{ref}/cancel", headers=FERNWAY).status_code == 409


def test_driver_app_cannot_skip_assignment(client, world, book):
    ref = book(world.slot())["ref"]
    assert client.post(f"/v1/orders/{ref}/status", json={"status": "delivered"}, headers=FERNWAY).status_code == 409
    assert client.post(f"/v1/orders/{ref}/status", json={"status": "cancelled"}, headers=FERNWAY).status_code == 400


def test_bad_input_is_400(client, world, book):
    slot = world.slot()
    book(slot, customer_phone="12", expect=400)
    book(expect=400)  # neither slot_id nor hold_token
