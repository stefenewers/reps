"""Subscriptions: monthly plans, and plan changes in the middle of a period with proration.

A period runs from period_start to period_end (exclusive), as calendar dates in the merchant's time zone. Changing plan
on day D credits the unused days of the old plan and charges the new plan for the same days, D up to period_end. The
proration lines go on a new open invoice.
"""
import logging
from datetime import date

from app import billing, ids, money, repository, timeutil
from app.errors import Conflict, BadRequest, NotFound

log = logging.getLogger("ledger.subscriptions")


def _plan(conn, merchant: dict, code: str) -> dict:
    plan = repository.plan_by_code(conn, merchant["id"], code)
    if plan is None:
        raise NotFound(f"plan {code!r} not found")
    return plan


def _row(conn, merchant: dict, sub_id: str) -> dict:
    sub = repository.get_subscription(conn, merchant["id"], ids.parse("sub", sub_id))
    if sub is None:
        raise NotFound(f"subscription {sub_id} not found")
    return sub


def get_subscription(conn, merchant: dict, sub_id: str) -> dict:
    sub = _row(conn, merchant, sub_id)
    return {"id": ids.fmt("sub", sub["id"]), "customer": ids.fmt("cus", sub["customer_id"]), "plan": repository.get_plan(conn, sub["plan_id"])["code"],
            "period_start": sub["period_start"], "period_end": sub["period_end"]}


def create_subscription(conn, merchant: dict, customer_id: str, plan_code: str, period_start: str) -> dict:
    customer = billing.get_customer(conn, merchant, customer_id)
    plan = _plan(conn, merchant, plan_code)
    start = timeutil.parse_day(period_start, "period_start")
    sub_id = repository.insert_subscription(conn, merchant["id"], ids.parse("cus", customer["id"]), plan["id"], start.isoformat(), timeutil.add_month(start).isoformat())
    return get_subscription(conn, merchant, ids.fmt("sub", sub_id))


def change_plan(conn, merchant: dict, sub_id: str, plan_code: str, proration_date: str | None) -> dict:
    sub = _row(conn, merchant, sub_id)
    old, new = repository.get_plan(conn, sub["plan_id"]), _plan(conn, merchant, plan_code)
    if new["id"] == old["id"]:
        raise Conflict(f"subscription {sub_id} is already on {plan_code}")
    when = timeutil.parse_ts(proration_date, "proration_date") if proration_date else timeutil.now()
    day = timeutil.local_date(when, merchant["timezone"])
    start, end = date.fromisoformat(sub["period_start"]), date.fromisoformat(sub["period_end"])
    if not start <= day < end:
        raise BadRequest(f"proration_date falls on {day}, outside the current period {start} to {end}")
    remaining, whole = (end - day).days, (end - start).days
    days = f"{remaining} of {whole} days"
    lines = [
        {"description": f"Unused time on {old['name']} ({days})", "quantity": 1, "unit_amount": -money.prorate(old["amount"], remaining, whole)},
        {"description": f"Remaining time on {new['name']} ({days})", "quantity": 1, "unit_amount": money.prorate(new["amount"], remaining, whole)},
    ]
    memo = f"Plan change on {day}: {old['code']} -> {new['code']}"
    invoice = billing.create_invoice(conn, merchant, ids.fmt("cus", sub["customer_id"]), lines, memo=memo)
    invoice = billing.finalize(conn, merchant, invoice["id"])
    repository.set_subscription_plan(conn, sub["id"], new["id"])
    log.info("plan change %s %s -> %s on %s (%s) invoice=%s", sub_id, old["code"], new["code"], day, days, invoice["id"])
    return {"subscription": get_subscription(conn, merchant, sub_id), "invoice": invoice}
