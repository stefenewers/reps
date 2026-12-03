"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import FERNWAY, FRI, HARBOR, OAKLINE


def remaining(client, depot, headers):
    return [s["remaining"] for s in client.get("/v1/slots", params={"depot_id": depot, "date": FRI}, headers=headers).json()["slots"]]


def test_availability_drops_right_after_a_booking(client, world, book):
    world.slot(depot=HARBOR, start="10:00", end="14:00", capacity=3)
    slot = world.slot(depot=HARBOR, start="14:00", end="18:00", capacity=3)
    assert remaining(client, HARBOR, OAKLINE) == [3, 3]
    ref = book(slot, headers=OAKLINE, depot=HARBOR)["ref"]
    assert remaining(client, HARBOR, OAKLINE) == [3, 2]
    client.post(f"/v1/orders/{ref}/cancel", headers=OAKLINE)
    assert remaining(client, HARBOR, OAKLINE) == [3, 3]


def test_the_last_place_disappears_once_taken(client, world, book):
    slot = world.slot(capacity=1)
    assert remaining(client, 1, FERNWAY) == [1]
    book(slot)
    assert remaining(client, 1, FERNWAY) == [0]
