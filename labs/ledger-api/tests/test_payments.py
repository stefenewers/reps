"""Existing behavior: payments, refunds, idempotency, webhooks and plan changes. Keep these green while you work."""
import json

from app import webhooks
from app.processor.fake import FakeTessera
from conftest import KESTREL, LUMEN, SECRETS


def test_paying_an_invoice(client, make_invoice, pay, deliveries, processor):
    inv = make_invoice(lines=[(1, 4900)])
    r = pay(inv["id"])
    assert r.status_code == 200, r.text
    payment = r.json()
    assert (payment["status"], payment["amount"], payment["currency"]) == ("succeeded", 4900, "usd")
    assert client.get(f"/v1/invoices/{inv['id']}", headers=LUMEN).json()["status"] == "paid"
    assert len(processor.charges) == 1
    assert pay(inv["id"]).status_code == 409  # already paid
    assert json.loads(deliveries[-1]["body"])["type"] == "payment.succeeded"


def test_webhooks_are_signed(client, make_invoice, pay, deliveries):
    pay(make_invoice(name="Harbor Yoga Studio")["id"])
    sent = deliveries[-1]
    t = json.loads(sent["body"])["created"]
    assert webhooks.verify(SECRETS["pk_test_lumen"], sent["headers"]["Ledger-Signature"], sent["body"], now=t + 10)
    assert not webhooks.verify(SECRETS["pk_test_lumen"], sent["headers"]["Ledger-Signature"], sent["body"], now=t + 3600)


def test_a_declined_card_is_402_and_the_invoice_stays_open(client, make_invoice, pay):
    inv = make_invoice(card="tok_declined")
    r = pay(inv["id"])
    assert r.status_code == 402 and "insufficient_funds" in r.json()["detail"]
    assert client.get(f"/v1/invoices/{inv['id']}", headers=LUMEN).json()["status"] == "open"


def test_the_fake_processor_declines_an_expired_card():
    status, body = FakeTessera().request("POST", "/v1/charges", {"amount": 100, "currency": "usd", "source": "tok_expired", "account": "acct_0001", "description": "x"}, {"Idempotency-Key": "k1"})
    assert (status, body["error"]["code"]) == (402, "expired_card")


def test_paying_in_the_invoice_currency(client, make_invoice, pay):
    inv = make_invoice(headers=KESTREL)
    r = pay(inv["id"], headers=KESTREL, currency="EUR")
    assert r.status_code == 200 and r.json()["currency"] == "eur"


def test_a_retry_with_the_same_key_returns_the_first_payment(client, make_invoice, pay, processor):
    inv = make_invoice()
    first = pay(inv["id"], key="order-1").json()
    again = pay(inv["id"], key="order-1")
    assert again.status_code == 200 and again.json() == first
    assert len(processor.charges) == 1


def test_a_processor_timeout_is_retried(client, make_invoice, pay):
    r = pay(make_invoice(card="tok_flaky")["id"])
    assert r.status_code == 200 and r.json()["status"] == "succeeded"


def test_partial_refunds(client, make_invoice, pay):
    payment = pay(make_invoice(lines=[(1, 4000)])["id"]).json()
    refund = lambda amount: client.post("/v1/refunds", json={"payment": payment["id"], "amount": amount}, headers=LUMEN)
    assert refund(1000).status_code == 200
    assert refund(2000).json()["payment_amount_refunded"] == 3000
    assert refund(5000).status_code == 400  # more than the payment
    assert client.get(f"/v1/payments/{payment['id']}", headers=LUMEN).json()["amount_refunded"] == 3000


def test_plan_change_prorates(client, make_customer):
    customer = make_customer()
    sub = client.post("/v1/subscriptions", json={"customer": customer["id"], "plan": "starter", "period_start": "2026-11-15"}, headers=LUMEN).json()
    assert sub["period_end"] == "2026-12-15"
    r = client.post(f"/v1/subscriptions/{sub['id']}/change_plan", json={"plan": "pro", "proration_date": "2026-12-05T12:00:00Z"}, headers=LUMEN)
    assert r.status_code == 200, r.text
    inv = r.json()["invoice"]
    assert [line["unit_amount"] for line in inv["lines"]] == [-1000, 3000]  # 10 of 30 days
    assert inv["status"] == "open" and inv["total"] == 2000
    assert r.json()["subscription"]["plan"] == "pro"


def test_plan_change_outside_the_period_is_400(client, make_customer):
    sub = client.post("/v1/subscriptions", json={"customer": make_customer()["id"], "plan": "starter", "period_start": "2026-11-15"}, headers=LUMEN).json()
    r = client.post(f"/v1/subscriptions/{sub['id']}/change_plan", json={"plan": "pro", "proration_date": "2026-12-20T12:00:00Z"}, headers=LUMEN)
    assert r.status_code == 400
