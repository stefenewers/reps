"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import FERNWAY, FRI

from app.core import clock


def test_an_active_hold_takes_the_last_place(client, world, book):
    slot = world.slot(capacity=1)
    first = client.post(f"/v1/slots/{slot}/holds", headers=FERNWAY)
    assert first.status_code == 201
    assert client.post(f"/v1/slots/{slot}/holds", headers=FERNWAY).status_code == 409
    book(slot, expect=409)
    assert client.get("/v1/slots", params={"depot_id": 1, "date": FRI}, headers=FERNWAY).json()["slots"][0]["held"] == 1


def test_two_checkouts_cannot_overbook(client, world, book):
    slot = world.slot(capacity=2)
    book(slot)
    a = client.post(f"/v1/slots/{slot}/holds", headers=FERNWAY)
    b = client.post(f"/v1/slots/{slot}/holds", headers=FERNWAY)
    assert (a.status_code, b.status_code) == (201, 409)


def test_an_expired_hold_frees_the_place(client, world):
    slot = world.slot(capacity=1)
    client.post(f"/v1/slots/{slot}/holds", headers=FERNWAY)
    clock.advance(16)
    assert client.post(f"/v1/slots/{slot}/holds", headers=FERNWAY).status_code == 201
