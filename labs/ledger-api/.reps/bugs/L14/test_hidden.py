"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import LUMEN


def test_a_declined_attempt_does_not_count_as_paid(client, make_invoice, pay, processor):
    inv = make_invoice(lines=[(1, 4900)])
    assert pay(inv["id"], source="tok_declined").status_code == 402
    body = client.get(f"/v1/invoices/{inv['id']}", headers=LUMEN).json()
    assert (body["status"], body["amount_paid"], body["amount_due"]) == ("open", 0, 4900)
    assert client.get("/v1/payments/pay_0001", headers=LUMEN).json()["status"] == "failed"


def test_paying_with_another_card_after_a_decline(client, make_invoice, pay, processor):
    inv = make_invoice(lines=[(1, 4900)], card="tok_declined")
    assert pay(inv["id"]).status_code == 402
    assert pay(inv["id"]).status_code == 402  # declined twice
    r = pay(inv["id"], source="tok_visa")
    assert r.status_code == 200, r.text
    assert (r.json()["status"], r.json()["amount"]) == ("succeeded", 4900)
    body = client.get(f"/v1/invoices/{inv['id']}", headers=LUMEN).json()
    assert (body["status"], body["amount_paid"], body["amount_due"]) == ("paid", 4900, 0)
    assert len(processor.charges) == 1
