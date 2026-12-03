"""Payments and refunds. Money moves at Tessera (app/processor); this module decides whether it may, and records it.

POST /v1/payments and POST /v1/refunds take an Idempotency-Key header (app/idempotency.py). Separately, each payment and
refund passes its own id to Tessera as Tessera's idempotency key, so our own retries after a timeout move money once.
"""
import logging

from app import billing, idempotency, ids, money, repository, timeutil, webhooks
from app.errors import BadRequest, Conflict, NotFound, PaymentFailed
from app.processor import client as tessera

log = logging.getLogger("ledger.payments")


def present(conn, p: dict) -> dict:
    customer = repository.get_customer(conn, p["merchant_id"], p["customer_id"])
    return {"id": ids.fmt("pay", p["id"]), "invoice": ids.fmt("in", p["invoice_id"]), "amount": p["amount"],
            "currency": p["currency"], "status": p["status"], "charge": p["charge_id"], "failure_code": p["failure_code"],
            "amount_refunded": repository.refunded_total(conn, p["id"]),
            "billing": {"customer": ids.fmt("cus", customer["id"]), "name": customer["name"], "email": customer["email"]},
            "created_at": p["created_at"]}


def get_row(conn, merchant: dict, payment_id: str) -> dict:
    p = repository.get_payment(conn, merchant["id"], ids.parse("pay", payment_id))
    if p is None:
        raise NotFound(f"payment {payment_id} not found")
    return p


def get_payment(conn, merchant: dict, payment_id: str) -> dict:
    return present(conn, get_row(conn, merchant, payment_id))


def create_payment(conn, merchant: dict, key: str | None, invoice_id: str, currency: str | None, source: str | None) -> dict:
    """Charge the customer's card for everything still due on an open invoice."""
    if key and (first := idempotency.lookup(conn, merchant["id"], key)) is not None:
        log.info("idempotent replay key=%s", key)
        return first
    inv = billing.get_row(conn, merchant, invoice_id)
    if inv["status"] != "open":
        raise Conflict(f"invoice {invoice_id} is {inv['status']}: only an open invoice can be paid")
    amount = billing.totals(conn, inv)["amount_due"]
    if amount <= 0:
        raise Conflict(f"invoice {invoice_id} has nothing to pay")
    currency = money.check_currency(currency or inv["currency"])
    if currency != inv["currency"]:
        raise BadRequest(f"currency {currency} does not match the invoice currency {inv['currency']}")
    customer = repository.get_customer(conn, merchant["id"], inv["customer_id"])
    pid = repository.insert_payment(conn, merchant["id"], inv["id"], inv["customer_id"], amount, currency, timeutil.iso(timeutil.now()))
    conn.commit()  # record the attempt before money moves: its id is Tessera's idempotency key, so it must never be reused
    account = ids.fmt("acct", merchant["id"])
    try:
        charge = tessera.charge(amount, currency, source or customer["card"], account, invoice_id, idempotency_key=ids.fmt("pay", pid))
    except tessera.CardDeclined as e:
        repository.finish_payment(conn, pid, "failed", None, e.code)
        conn.commit()  # keep the failed attempt even though the request fails
        log.warning("payment %s declined invoice=%s: %s", ids.fmt("pay", pid), invoice_id, e.code)
        raise PaymentFailed(f"the card was declined: {e.code}")
    repository.finish_payment(conn, pid, "succeeded", charge["id"], None)
    billing.mark_paid_if_settled(conn, inv)
    result = get_payment(conn, merchant, ids.fmt("pay", pid))
    if key:
        idempotency.store(conn, merchant["id"], key, result)
    log.info("payment %s succeeded invoice=%s amount=%s %s charge=%s", result["id"], invoice_id, amount, currency, charge["id"])
    webhooks.send(merchant, "payment.succeeded", result)
    return result


def create_refund(conn, merchant: dict, key: str | None, payment_id: str, amount: int | None, reason: str) -> dict:
    """Refund part or all of a payment. Without an amount, refund whatever is still refundable."""
    if key and (first := idempotency.lookup(conn, merchant["id"], key)) is not None:
        log.info("idempotent replay key=%s", key)
        return first
    p = get_row(conn, merchant, payment_id)
    if p["status"] != "succeeded":
        raise Conflict(f"payment {payment_id} is {p['status']}: only a succeeded payment can be refunded")
    remaining = p["amount"] - repository.refunded_total(conn, p["id"])
    amount = remaining if amount is None else amount
    if amount <= 0:
        raise Conflict(f"payment {payment_id} is already fully refunded")
    if amount > remaining:
        raise BadRequest(f"a refund of {amount} is more than the {remaining} still refundable on {payment_id}")
    rid = repository.insert_refund(conn, p["id"], amount, reason, timeutil.iso(timeutil.now()))
    processed = tessera.refund(p["charge_id"], amount, idempotency_key=ids.fmt("re", rid))
    repository.set_refund_processor_id(conn, rid, processed["id"])
    result = {"id": ids.fmt("re", rid), "payment": payment_id, "amount": amount, "currency": p["currency"], "reason": reason,
              "payment_amount_refunded": repository.refunded_total(conn, p["id"])}
    if key:
        idempotency.store(conn, merchant["id"], key, result)
    log.info("refund %s payment=%s amount=%s %s", result["id"], payment_id, amount, p["currency"])
    webhooks.send(merchant, "refund.created", result)
    return result
