"""Demo data for the running server, rebuilt on every start (the fake processor lives in memory, so the database does too).

Three merchants share the API: Lumen Forms (USD, Los Angeles), Tidewater CRM (USD, New York) and Kestrel Docs (EUR,
Berlin), with customers, a subscription, invoices from November, Tidewater's Dec 1 renewal run, payments and a refund.
Everything is made up. The data is the world just before each ticket's request, so replaying the request reproduces it.
"""
import logging
import os
import re
import unicodedata
from datetime import datetime, timezone

from app import billing, db, ids, payments, repository, subscriptions, timeutil, webhooks
from app.processor import client as tessera
from app.processor.fake import FakeTessera

log = logging.getLogger("ledger.seed")

MERCHANTS = [
    # name, api key, currency, time zone, webhook url, webhook secret, plans (code, name, cents a month)
    ("Lumen Forms", "pk_test_lumen", "usd", "America/Los_Angeles", "mock://ok/lumen", "whsec_lumen_demo", [("starter", "Starter", 2900), ("pro", "Pro", 9900)]),
    ("Tidewater CRM", "pk_test_tidewater", "usd", "America/New_York", "mock://ok/tidewater", "whsec_tidewater_demo", [("team", "Team", 4900), ("business", "Business", 14900)]),
    ("Kestrel Docs", "pk_test_kestrel", "eur", "Europe/Berlin", "mock://ok/kestrel", "whsec_kestrel_demo", [("solo", "Solo", 1900), ("studio", "Studio", 4900), ("team", "Team", 9900)]),
]
LUMEN_CUSTOMERS = [("Harbor Yoga Studio", 0), ("Moss & Fern Florists", 0), ("Pinecrest Dental", 725)]
TIDEWATER_CUSTOMERS = [
    "Rivera Plumbing", "Blue Heron Bakery", "Ashford Legal", "Granite Peak Roofing", "Juniper Books", "Lakeside Pediatrics",
    "Copperline Auto", "Willow Creek Vet", "Summit Climbing Gym", "Bayview Realty", "Oakridge Accounting", "Northgate Cycles",
    "Cedar & Pine Interiors", "Riverbend Chiropractic", "Starling Coffee", "Meridian Tutoring", "Foxglove Floral",
    "Ironwood Fitness", "Saltmarsh Brewing", "Hollow Oak Daycare", "Brightwater Pools", "Kingfisher Travel",
    "Maple Street Pharmacy", "Quarry Lane Dental", "Redtail Landscaping", "Sandpiper Swim School", "Thistle Tailoring",
    "Upland Insurance", "Vesper Music Lessons", "Wren & Co Bookkeeping",
]
KESTREL_CUSTOMERS = [("Atelier Lindqvist", "team"), ("Mareike Grünwald", "studio"), ("Studio Okonkwo", "solo")]


def at(ts: str) -> None:
    """Freeze the app clock at a UTC time, so the demo data has the same timestamps on every start."""
    moment = datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(timezone.utc)
    timeutil.set_clock(lambda: moment)


def email(name: str) -> str:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return "billing@" + re.sub(r"[^a-z]", "", plain.lower().replace("&", "and")) + ".example"


def invoice(conn, merchant: dict, customer: int, lines: list[tuple], discount_bps: int = 0, memo: str | None = None) -> str:
    items = [{"description": d, "quantity": q, "unit_amount": a} for d, q, a in lines]
    inv = billing.create_invoice(conn, merchant, ids.fmt("cus", customer), items, discount_bps, memo)
    return billing.finalize(conn, merchant, inv["id"])["id"]


def seed() -> FakeTessera:
    """Drop the database and rebuild the demo world. Returns the fake processor (installed as Tessera's transport)."""
    path = db.db_path()
    if path.exists():
        path.unlink()
    fake = FakeTessera()
    tessera.set_transport(fake)
    conn = db.connect()
    try:
        merchants, plans = [], {}
        for name, key, currency, tz, url, secret, plan_list in MERCHANTS:
            mid = repository.insert_merchant(conn, name, key, currency, tz, url, secret)
            merchants.append(repository.merchant_by_key(conn, key))
            plans[mid] = {code: (title, amount) for code, title, amount in plan_list}
            for code, title, amount in plan_list:
                repository.insert_plan(conn, mid, code, title, amount)
        lumen, tidewater, kestrel = merchants
        for name, tax in LUMEN_CUSTOMERS:  # cus_0001 - cus_0003
            repository.insert_customer(conn, lumen["id"], name, email(name), tax, "tok_visa")
        for name in TIDEWATER_CUSTOMERS:  # cus_0004 - cus_0033; Rivera Plumbing's card is the flaky one
            repository.insert_customer(conn, tidewater["id"], name, email(name), 850 if name == "Ashford Legal" else 0,
                                       "tok_flaky" if name == "Rivera Plumbing" else "tok_visa")
        for name, _ in KESTREL_CUSTOMERS:  # cus_0034 - cus_0036
            repository.insert_customer(conn, kestrel["id"], name, email(name), 0, "tok_visa")

        # Lumen Forms: Harbor Yoga's November period (paid) and subscription, Moss & Fern (paid with an order-number
        # Idempotency-Key, as the checkout plugin does), and Pinecrest Dental's annual plan with a 20% coupon.
        at("2026-11-15T08:00:00Z")  # Nov 15, midnight in Los Angeles
        harbor = invoice(conn, lumen, 1, [("Starter plan, Nov 15 - Dec 14", 1, 2900)])
        payments.create_payment(conn, lumen, None, harbor, None, None)
        subscriptions.create_subscription(conn, lumen, "cus_0001", "starter", "2026-11-15")
        at("2026-11-25T19:12:00Z")
        moss = invoice(conn, lumen, 2, [("Forms bundle, 12 months", 1, 14900)])
        payments.create_payment(conn, lumen, "order-1042", moss, None, None)
        at("2026-11-28T17:00:00Z")
        invoice(conn, lumen, 3, [("Pro plan, annual (12 months)", 1, 99000)], 2000, "Annual plan, coupon ANNUAL20 (20% off)")

        # Tidewater CRM: Blue Heron's November invoice (paid, then partly refunded), two invoices for Ashford Legal, and
        # the Dec 1 renewal run: one open invoice per customer, all created in the same second.
        at("2026-11-01T04:00:00Z")
        heron = invoice(conn, tidewater, 5, [("Team plan, November 2026", 1, 4900)])
        heron_payment = payments.create_payment(conn, tidewater, None, heron, None, None)
        at("2026-11-24T15:20:00Z")
        payments.create_refund(conn, tidewater, None, heron_payment["id"], 4000, "requested_by_customer")
        at("2026-11-20T14:00:00Z")
        invoice(conn, tidewater, 6, [("Extra seats, Nov 20 - Nov 30", 2, 1250)])
        at("2026-11-20T14:05:00Z")
        invoice(conn, tidewater, 6, [("Onboarding call", 1, 3500)])
        at("2026-12-01T05:00:00Z")  # Dec 1, midnight in New York
        for n, name in enumerate(TIDEWATER_CUSTOMERS, start=4):
            code = "business" if name == "Rivera Plumbing" else "team"
            title, amount = plans[tidewater["id"]][code]
            invoice(conn, tidewater, n, [(f"{title} plan, December 2026", 1, amount)])

        # Kestrel Docs: three open December invoices in EUR.
        for n, (name, code) in enumerate(KESTREL_CUSTOMERS, start=34):
            at(f"2026-12-01T09:00:{n - 34:02d}Z")
            title, amount = plans[kestrel["id"]][code]
            invoice(conn, kestrel, n, [(f"{title} plan, December 2026", 1, amount)])
        conn.commit()
    finally:
        timeutil.set_clock(None)
        conn.close()
    webhooks.OUTBOX.clear()
    log.info("demo data ready: pk_test_lumen, pk_test_tidewater, pk_test_kestrel")
    return fake


def seed_if_empty() -> None:
    if os.environ.get("LEDGER_SEED", "1") != "0":
        seed()
