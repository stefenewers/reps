# Ledger API: live debugging practice (localhost)

A small, realistic billing API to debug on your own machine, the way product and support engineering interviews run
it: your editor, your terminal, a running server, a customer ticket, and a clock. It is a synthetic payments API for
SaaS merchants (customers, invoices with discounts and tax, payments and refunds through a card processor, idempotency
keys, subscriptions with proration, signed webhooks, pagination) in Python with FastAPI and SQLite. All companies,
people, keys, cards and data are made up, including the card processor (Tessera). Nothing talks to the network.

Each session plants one bug, gives you the ticket and the logs, and checks your work at the end. Open the matching
session in Reps (Interview → Live debugging) for the timer, the interviewer and the write-up.

```text
app/main.py            routes, API-key auth, request ids, error -> status code
app/billing.py         customers and invoices: totals, discount and tax, draft -> open -> paid / void, listing
app/payments.py        payments and refunds         app/idempotency.py   Idempotency-Key replay
app/subscriptions.py   plans and proration           app/money.py         cents, currencies, rounding
app/repository.py      the only file with SQL        app/pagination.py    cursors
app/processor/         the Tessera client (retries) and an in-process fake of its API
app/webhooks.py        signed outbound webhooks      app/timeutil.py      the clock, dates and time zones
app/ids.py             public ids (in_0042)          app/seed.py          demo data (rebuilt on every server start)
tests/                 the existing suite: keep it green
reps.py                start / check / reset a practice bug
.reps/                 the bugs and their hidden checks: do not open (it spoils the session)
```

## Setup (once)

Python 3.11 or newer. From this folder (`labs/ledger-api`):

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest -q                          # 18 passed
```

## A session

```bash
python reps.py list                # the bugs, easiest first
python reps.py start L01           # plants bug L01, starts the clock, prints the ticket and logs
uvicorn app.main:app --reload      # terminal 1: the server, with demo data
curl -s -H 'x-api-key: pk_test_tidewater' 'http://127.0.0.1:8000/v1/invoices?limit=2'    # terminal 2
python reps.py check               # when you think you are done: prints a result code for Reps
python reps.py reset               # before the next bug
```

Demo keys: `pk_test_lumen` (Lumen Forms, USD, Los Angeles), `pk_test_tidewater` (Tidewater CRM, USD, New York, 30
customers) and `pk_test_kestrel` (Kestrel Docs, EUR, Berlin). The demo data is the world just before each ticket's
request, so replaying the request reproduces it; restart the server to start again. Interactive docs:
<http://127.0.0.1:8000/docs>. Webhooks the server "sent": `GET /v1/webhooks/outbox`. What the processor recorded
(what a cardholder's bank shows): `GET /v1/processor/charges`.

## The API in brief (what the customers' docs promise)

- Money is integer cents with a lowercase currency. Rates are basis points (8.5 % is 850). Amounts round half up to the cent.
- The discount comes off the subtotal first; tax is charged on what is left.
- An invoice moves draft → open → paid, or draft/open → void. A paid invoice is settled: refund the payment instead.
  `amount_paid` counts succeeded payments only; `amount_due` is what is left to pay on an open invoice.
- `POST /v1/payments {"invoice", "currency"?, "source"?}` pays everything due on an open invoice. `currency` is optional,
  defaults to the invoice's currency, and must match it. `source` defaults to the customer's card on file.
- `POST /v1/refunds {"payment", "amount"?}` refunds part of a payment, or everything still refundable when `amount` is omitted.
- Both POSTs take an `Idempotency-Key` header: a retry with the same key returns the first response and moves no money.
- `GET /v1/invoices?status=&customer=&limit=&cursor=` lists newest first; follow `next_cursor` until it is null.
- `POST /v1/subscriptions {"customer", "plan", "period_start"}` starts monthly periods. A period ends (exclusive) on the
  same day next month, or on that month's last day when it is shorter (Jan 31 → Feb 28).
- Subscription periods are calendar dates in the merchant's time zone. `POST /v1/subscriptions/{id}/change_plan
  {"plan", "proration_date"?}` credits the unused days of the old plan and charges the new plan for the same days.
- Webhooks carry `Ledger-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`, over the body
  exactly as sent. Reject a `t` more than 5 minutes from your clock. Demo secrets: `whsec_lumen_demo`,
  `whsec_tidewater_demo`, `whsec_kestrel_demo`. Events: `payment.succeeded`, `refund.created` (every refund, however it
  was made) and `invoice.voided`.
- Test cards: `tok_visa` (approved), `tok_declined` (declined: `insufficient_funds`), `tok_expired` (declined:
  `expired_card`), `tok_flaky` (approved, but every other response from the processor is lost on the way back, so the
  call times out although the charge went through). A declined card is a 402 whose detail names the decline code.

## How interviewers grade this (so practise it every time)

1. **Reproduce first.** Make the customer's request yourself and see the symptom before reading code.
2. **Read only what you need.** Follow the request: route → service → repository or processor. Say where you are going and why.
3. **Hypothesis out loud.** "I think X because Y; if so, Z should be true." Then check Z (a print, a log line, a test, a query).
4. **Root cause, smallest fix.** Fix the cause, not the symptom. Say what else could be affected, and what data is already wrong.
5. **Prove it.** Write a test that fails without your fix, then run the whole suite.
6. **Close the loop.** A short customer update: what happened, who is affected, what changed, what they need to do.
   If customer data crossed accounts, escalate to security before you reply, and keep the other customer's details out.

Talk the whole time, even alone: that is the skill being tested. Docs and search are fine. AI is off unless the
session in Reps says otherwise. Light bugs (L01 to L03 and L11 to L15) are 35-minute sessions; the rest are 60
minutes.

`check` reports three things: the ticket's hidden checks pass, the existing suite still passes, and at least one of
your tests fails when the bug is put back (your regression test really catches it).

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Address already in use` | Another server is on port 8000: stop it, or `--port 8001`. |
| `ModuleNotFoundError: fastapi` | Activate the venv, then `pip install -r requirements.txt`. |
| `Could not plant the bug` | The code is not in its original state: `python reps.py reset`, or `git checkout -- app tests`. |
| `409` replaying the ticket's request | You already made it once (the invoice is paid, the plan changed): restart the server to rebuild the demo data. |
| Data looks stale | The demo data rebuilds when the server starts; save a file (with `--reload`) or restart it. |
