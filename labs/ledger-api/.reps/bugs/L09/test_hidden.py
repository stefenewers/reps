"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import LUMEN


def test_a_timeout_retry_charges_the_card_once(client, make_invoice, pay, processor):
    inv = make_invoice(lines=[(1, 14900)], card="tok_flaky")
    r = pay(inv["id"])
    assert r.status_code == 200, r.text
    assert len(processor.charges) == 1, processor.charges
    assert r.json()["charge"] == processor.charges[0]["id"]


def test_every_retry_carries_the_payments_own_key(client, make_invoice, pay, processor):
    payment = pay(make_invoice(card="tok_flaky")["id"]).json()
    assert processor.charges[0]["idempotency_key"] == payment["id"]
    again = pay(make_invoice(card="tok_flaky")["id"]).json()  # the next flaky request is the one that answers
    assert len(processor.charges) == 2 and processor.charges[1]["idempotency_key"] == again["id"]
