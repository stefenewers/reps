"""Existing behavior: availability and holds."""
from conftest import FERNWAY, FRI, OAKLINE

from app.core import clock


def test_availability_counts_orders(client, world, book):
    slot = world.slot(capacity=3)
    book(slot)
    body = client.get("/v1/slots", params={"depot_id": 1, "date": FRI}, headers=FERNWAY).json()
    assert body["timezone"] == "America/Chicago"
    assert body["slots"] == [{"id": slot, "start": "10:00", "end": "12:00", "capacity": 3, "booked": 1, "held": 0, "remaining": 2}]


def test_availability_of_another_tenants_depot_is_404(client, world):
    world.slot()
    assert client.get("/v1/slots", params={"depot_id": 1, "date": FRI}, headers=OAKLINE).status_code == 404


def test_hold_then_book(client, world, book):
    slot = world.slot()
    hold = client.post(f"/v1/slots/{slot}/holds", headers=FERNWAY).json()
    assert hold["expires_at"] == "2026-12-03T15:15:00Z"
    assert book(hold_token=hold["token"])["slot"]["id"] == slot
    book(hold_token=hold["token"], expect=409)  # a hold books once


def test_an_expired_hold_cannot_book(client, world, book):
    hold = client.post(f"/v1/slots/{world.slot()}/holds", headers=FERNWAY).json()
    clock.advance(16)
    book(hold_token=hold["token"], expect=409)
