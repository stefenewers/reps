"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import LUMEN


def refund(client, payment_id, amount=None):
    return client.post("/v1/refunds", json={"payment": payment_id} | ({"amount": amount} if amount else {}), headers=LUMEN)


def test_refunds_never_exceed_what_was_captured(client, make_invoice, pay, processor):
    payment = pay(make_invoice(lines=[(1, 4900)])["id"]).json()
    assert refund(client, payment["id"], 4000).status_code == 200
    r = refund(client, payment["id"], 3000)
    assert r.status_code == 400, r.text
    assert client.get(f"/v1/payments/{payment['id']}", headers=LUMEN).json()["amount_refunded"] == 4000
    assert processor.charges[0]["amount_refunded"] == 4000
    assert refund(client, payment["id"], 900).status_code == 200  # exactly what is left is fine


def test_a_fully_refunded_payment_takes_no_more_refunds(client, make_invoice, pay):
    payment = pay(make_invoice(lines=[(1, 2000)])["id"]).json()
    assert refund(client, payment["id"]).json()["amount"] == 2000
    assert refund(client, payment["id"], 100).status_code in (400, 409)
