"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import FERNWAY


def test_an_order_on_the_road_cannot_be_cancelled(client, world, book, run_jobs):
    world.driver()
    ref = book(world.slot())["ref"]
    run_jobs()
    client.post(f"/v1/orders/{ref}/status", json={"status": "out_for_delivery"}, headers=FERNWAY)
    r = client.post(f"/v1/orders/{ref}/cancel", headers=FERNWAY)
    assert r.status_code == 409
    assert client.get(f"/v1/orders/{ref}", headers=FERNWAY).json()["status"] == "out_for_delivery"


def test_assigned_and_failed_orders_can_still_be_cancelled(client, world, book, run_jobs):
    world.driver()
    slot = world.slot()
    assigned, failed = book(slot)["ref"], book(slot, customer_phone="+17735550198")["ref"]
    run_jobs()
    for status in ("out_for_delivery", "failed"):
        client.post(f"/v1/orders/{failed}/status", json={"status": status}, headers=FERNWAY)
    assert client.post(f"/v1/orders/{assigned}/cancel", headers=FERNWAY).status_code == 200
    assert client.post(f"/v1/orders/{failed}/cancel", headers=FERNWAY).status_code == 200
