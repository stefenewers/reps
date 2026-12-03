"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
import json

from conftest import LUMEN


def refund_events(deliveries):
    events = [json.loads(d["body"]) for d in deliveries]
    return [e["data"]["object"] for e in events if e["type"] == "refund.created"]


def refund(client, payment_id, amount=None, key=None):
    headers = LUMEN | ({"Idempotency-Key": key} if key else {})
    return client.post("/v1/refunds", json={"payment": payment_id} | ({"amount": amount} if amount else {}), headers=headers)


def test_a_refund_without_an_idempotency_key_sends_refund_created(client, make_invoice, pay, deliveries):
    payment = pay(make_invoice(lines=[(1, 14900)])["id"]).json()
    r = refund(client, payment["id"], 2000)
    assert r.status_code == 200, r.text
    sent = refund_events(deliveries)
    assert [(e["id"], e["amount"], e["payment"]) for e in sent] == [(r.json()["id"], 2000, payment["id"])]


def test_every_refund_sends_one_event_with_or_without_a_key(client, make_invoice, pay, deliveries):
    payment = pay(make_invoice(lines=[(1, 14900)])["id"]).json()
    first = refund(client, payment["id"], 1000, key="cancel-1").json()
    assert refund(client, payment["id"], 1000, key="cancel-1").json() == first  # a replay sends nothing new
    rest = refund(client, payment["id"]).json()  # everything still refundable, no key
    assert [e["id"] for e in refund_events(deliveries)] == [first["id"], rest["id"]]
    assert refund_events(deliveries)[-1]["payment_amount_refunded"] == 14900
