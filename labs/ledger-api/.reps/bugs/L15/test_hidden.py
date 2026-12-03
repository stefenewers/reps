"""Hidden checks for this bug. Do not open until you have finished: reps.py check runs them for you."""
import pytest

from app.processor import client as tessera
from conftest import KESTREL


def test_an_expired_card_is_a_402_that_names_the_code(client, make_invoice, pay, processor):
    inv = make_invoice(lines=[(1, 1900)], card="tok_expired", headers=KESTREL)
    r = pay(inv["id"], headers=KESTREL)
    assert r.status_code == 402, r.text
    assert "expired_card" in r.json()["detail"]
    failed = client.get("/v1/payments/pay_0001", headers=KESTREL).json()
    assert (failed["status"], failed["failure_code"]) == ("failed", "expired_card")
    assert client.get(f"/v1/invoices/{inv['id']}", headers=KESTREL).json()["amount_due"] == 1900
    assert processor.charges == []
    assert pay(inv["id"], headers=KESTREL, source="tok_visa").status_code == 200


def test_other_declines_keep_their_decline_code(client, make_invoice, pay):
    r = pay(make_invoice(card="tok_declined", headers=KESTREL)["id"], headers=KESTREL)
    assert r.status_code == 402 and "insufficient_funds" in r.json()["detail"]


def test_the_client_raises_card_declined_for_a_402_without_a_decline_code():
    class Transport:
        def request(self, method, path, body, headers):
            return 402, {"error": {"code": "expired_card"}}

    before = tessera.get_transport()
    tessera.set_transport(Transport())
    try:
        with pytest.raises(tessera.CardDeclined) as e:
            tessera.charge(100, "eur", "tok_x", "acct_0001", "in_0001", idempotency_key="pay_0001")
        assert e.value.code == "expired_card"
    finally:
        tessera.set_transport(before)
