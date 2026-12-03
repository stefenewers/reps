"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
from conftest import KESTREL


def test_a_payment_in_another_currency_is_refused(client, make_invoice, pay, processor):
    inv = make_invoice(lines=[(1, 9900)], headers=KESTREL)
    r = pay(inv["id"], headers=KESTREL, currency="usd")
    assert r.status_code == 400, r.text
    assert "currency" in r.json()["detail"]
    assert client.get(f"/v1/invoices/{inv['id']}", headers=KESTREL).json()["status"] == "open"
    assert processor.charges == []


def test_the_invoice_currency_still_works(client, make_invoice, pay, processor):
    inv = make_invoice(lines=[(1, 9900)], headers=KESTREL)
    assert pay(inv["id"], headers=KESTREL).json()["currency"] == "eur"
    assert processor.charges[0]["currency"] == "eur"
