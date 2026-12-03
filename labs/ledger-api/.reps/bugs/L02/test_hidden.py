"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import LUMEN


def test_a_paid_invoice_cannot_be_voided(client, make_invoice, pay, deliveries):
    inv = make_invoice(lines=[(1, 2900)])
    assert pay(inv["id"]).status_code == 200
    r = client.post(f"/v1/invoices/{inv['id']}/void", headers=LUMEN)
    assert r.status_code == 409, r.text
    body = client.get(f"/v1/invoices/{inv['id']}", headers=LUMEN).json()
    assert body["status"] == "paid" and body["amount_paid"] == 2900
    assert all('"invoice.voided"' not in d["body"] for d in deliveries)


def test_drafts_and_open_invoices_can_still_be_voided(client, make_invoice):
    for inv in (make_invoice(finalize=False), make_invoice()):
        assert client.post(f"/v1/invoices/{inv['id']}/void", headers=LUMEN).json()["status"] == "void"
