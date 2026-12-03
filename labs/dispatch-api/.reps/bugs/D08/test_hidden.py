"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import FERNWAY, FRI


def test_a_retry_with_the_same_key_books_once(client, world, book):
    slot = world.slot(capacity=4)
    first = book(slot, extra_headers={"Idempotency-Key": "idem-123"})
    again = book(slot, expect=200, extra_headers={"Idempotency-Key": "idem-123"})
    assert again["ref"] == first["ref"]
    assert len(client.get("/v1/orders", params={"date": FRI}, headers=FERNWAY).json()["data"]) == 1


def test_different_keys_are_different_orders(client, world, book):
    slot = world.slot(capacity=4)
    a = book(slot, extra_headers={"Idempotency-Key": "idem-a"})
    b = book(slot, extra_headers={"Idempotency-Key": "idem-b"})
    assert a["ref"] != b["ref"]
