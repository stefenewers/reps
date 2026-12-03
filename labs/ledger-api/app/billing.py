"""Customers and invoices: lines, discount and tax, totals, and the status machine draft -> open -> paid, or -> void.

All amounts are integer cents. The discount comes off the subtotal first; tax is charged on what is left (the taxable
amount). Both round half up to the cent (app/money.py). Totals are computed from the lines on every read.
"""
import logging

from app import ids, money, pagination, repository, timeutil, webhooks
from app.errors import BadRequest, Conflict, NotFound

log = logging.getLogger("ledger.billing")

MAX_PAGE = 100
STATUSES = ("draft", "open", "paid", "void")


# Customers ---------------------------------------------------------------------------------------------------------

def create_customer(conn, merchant: dict, name: str, email: str, tax_rate_bps: int, card: str) -> dict:
    customer_id = repository.insert_customer(conn, merchant["id"], name, email, tax_rate_bps, card)
    return get_customer(conn, merchant, ids.fmt("cus", customer_id))


def get_customer(conn, merchant: dict, customer_id: str) -> dict:
    c = repository.get_customer(conn, merchant["id"], ids.parse("cus", customer_id))
    if c is None:
        raise NotFound(f"customer {customer_id} not found")
    return {"id": ids.fmt("cus", c["id"]), "name": c["name"], "email": c["email"], "tax_rate_bps": c["tax_rate_bps"], "card": c["card"]}


# Invoices ----------------------------------------------------------------------------------------------------------

def get_row(conn, merchant: dict, invoice_id: str) -> dict:
    inv = repository.get_invoice(conn, merchant["id"], ids.parse("in", invoice_id))
    if inv is None:
        raise NotFound(f"invoice {invoice_id} not found")
    return inv


def totals(conn, inv: dict) -> dict:
    lines = repository.invoice_lines(conn, inv["id"])
    subtotal = sum(line["quantity"] * line["unit_amount"] for line in lines)
    discount = money.bps_of(subtotal, inv["discount_bps"])
    taxable = subtotal - discount
    tax = money.bps_of(taxable, inv["tax_rate_bps"])
    total = taxable + tax
    paid = repository.paid_total(conn, inv["id"])
    due = total - paid if inv["status"] == "open" else 0
    return {"lines": lines, "subtotal": subtotal, "discount": discount, "tax": tax, "total": total, "amount_paid": paid, "amount_due": due}


def present(conn, inv: dict) -> dict:
    return {"id": ids.fmt("in", inv["id"]), "customer": ids.fmt("cus", inv["customer_id"]), "status": inv["status"],
            "currency": inv["currency"], "tax_rate_bps": inv["tax_rate_bps"], "discount_bps": inv["discount_bps"],
            **totals(conn, inv), "memo": inv["memo"], "created_at": inv["created_at"]}


def get_invoice(conn, merchant: dict, invoice_id: str) -> dict:
    return present(conn, get_row(conn, merchant, invoice_id))


def create_invoice(conn, merchant: dict, customer_id: str, lines: list[dict], discount_bps: int = 0, memo: str | None = None) -> dict:
    """A draft invoice in the merchant's currency, taxed at the customer's rate."""
    customer = repository.get_customer(conn, merchant["id"], ids.parse("cus", customer_id))
    if customer is None:
        raise NotFound(f"customer {customer_id} not found")
    created = timeutil.iso(timeutil.now())
    invoice_id = repository.insert_invoice(conn, merchant["id"], customer["id"], merchant["currency"], customer["tax_rate_bps"], discount_bps, memo, created)
    for line in lines:
        repository.insert_line(conn, invoice_id, line["description"], line["quantity"], line["unit_amount"])
    log.info("invoice %s created customer=%s lines=%s", ids.fmt("in", invoice_id), customer_id, len(lines))
    return get_invoice(conn, merchant, ids.fmt("in", invoice_id))


def finalize(conn, merchant: dict, invoice_id: str) -> dict:
    inv = get_row(conn, merchant, invoice_id)
    if inv["status"] != "draft":
        raise Conflict(f"invoice {invoice_id} is {inv['status']}: only a draft can be finalized")
    repository.set_invoice_status(conn, inv["id"], "open")
    return get_invoice(conn, merchant, invoice_id)


def can_void(inv: dict) -> bool:
    """Only an invoice nobody has paid can be voided. A paid invoice is settled: refund the payment instead."""
    return inv["status"] in ("draft", "open")


def void(conn, merchant: dict, invoice_id: str) -> dict:
    inv = get_row(conn, merchant, invoice_id)
    if not can_void(inv):
        raise Conflict(f"invoice {invoice_id} is {inv['status']} and cannot be voided")
    repository.set_invoice_status(conn, inv["id"], "void")
    log.info("invoice %s voided (was %s)", invoice_id, inv["status"])
    result = get_invoice(conn, merchant, invoice_id)
    webhooks.send(merchant, "invoice.voided", result)
    return result


def mark_paid_if_settled(conn, inv: dict) -> None:
    t = totals(conn, inv)
    if t["amount_paid"] >= t["total"]:
        repository.set_invoice_status(conn, inv["id"], "paid")


def list_invoices(conn, merchant: dict, status: str | None, customer: str | None, limit: int, cursor: str | None) -> dict:
    """One page of the merchant's invoices, newest first. `next_cursor` is None on the last page."""
    if not 1 <= limit <= MAX_PAGE:
        raise BadRequest(f"limit must be between 1 and {MAX_PAGE}")
    if status and status not in STATUSES:
        raise BadRequest(f"status must be one of {', '.join(STATUSES)}")
    customer_id = ids.parse("cus", customer) if customer else None
    rows = repository.invoices_page(conn, merchant["id"], status, customer_id, pagination.decode(cursor), limit + 1)
    page = rows[:limit]  # the extra row only tells us whether another page exists
    next_cursor = pagination.encode(page[-1]["created_at"], page[-1]["id"]) if len(rows) > limit else None
    return {"data": [present(conn, r) for r in page], "next_cursor": next_cursor}
