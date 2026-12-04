# Pulse API: live debugging practice (localhost)

A small, realistic API service to debug on your own machine, the way product and support engineering interviews run
it: your editor, your terminal, a running server, a customer ticket, and a clock. It is a synthetic health-data API
(teams with API keys, users, a connected wearable provider, daily activity, pagination, webhooks) in Python with
FastAPI and SQLite. All companies, people, keys and data are made up. Nothing talks to the network.

Each session plants one bug, gives you the ticket and the logs, and checks your work at the end. Open the matching
session in Reps (Interview → Live debugging) for the timer, the interviewer and the write-up.

```text
app/main.py            routes, API-key auth, request ids, error -> status code
app/service.py         the rules: users, pagination, sync, daily activity
app/repository.py      the only file with SQL
app/providers/         the Fitlink client (tokens, refresh, units) and an in-process fake of its API
app/webhooks.py        outbound webhooks with retries and signatures
app/ratelimit.py       per-API-key rate limit (429 + Retry-After)
app/cache.py           cached activity responses (cleared for a user on sync)
app/timeutil.py        dates and time zones          app/units.py   unit conversions
app/pagination.py      cursors                       app/seed.py    demo data (rebuilt on every server start)
tests/                 the existing suite: keep it green
reps.py                start / check / reset a practice bug
.reps/                 the bugs and their hidden checks: do not open (it spoils the session)
```

## Setup (once)

Python 3.11 or newer. From this folder (`labs/pulse-api`):

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest -q                          # 18 passed
```

## A session

First time? Bug `00` is a 30-minute walkthrough of this whole loop, every command spelled out in Reps (Today
schedules it first). In the app, **/guide** explains each tool of a training day.

```bash
python reps.py list                # the bugs, easiest first
python reps.py start 01            # plants bug 01, starts the clock, prints the ticket and logs
uvicorn app.main:app --reload      # terminal 1: the server, with demo data
curl -s -H 'x-api-key: pk_test_northwind' http://127.0.0.1:8000/v1/users?limit=2    # terminal 2
python reps.py check               # when you think you are done: prints a result code for Reps
python reps.py reset               # before the next bug
```

Demo keys: `pk_test_northwind` (Northwind Health, 120 users) and `pk_test_acme` (Acme Fitness). Interactive docs:
<http://127.0.0.1:8000/docs>. Webhooks the server "sent": `GET /v1/webhooks/outbox` (headers, parsed body, and the
exact bytes sent in `raw`).

What the API promises (the "docs" a ticket may refer to):

- **Users:** `client_user_id` is your id for the user, unique per team; surrounding spaces are ignored, so a duplicate
  is `409 Conflict`. `timezone` is an IANA name such as `Europe/London`; leave it out for UTC. Anything else is a `400`.
  `created_at` is always set, in ISO 8601 UTC (`2026-12-01T09:30:00Z`).
- **Pagination:** `GET /v1/users` returns 50 users a page unless you pass `?limit=` (1 to 100); follow `next_cursor`
  with `?cursor=` for the next page. `next_cursor` is `null` on the last page.
- **Webhook body:** `{"id": "evt_...", "type": "daily.data.updated", "data": {"user_id", "provider", "samples"}}`.
  Route on `type`; `id` is also sent as the `Idempotency-Key` header.
- **Rate limit:** 120 requests per minute per API key. Over it: `429` with `Retry-After`, the seconds until the limit
  resets. Ops can change it with `PULSE_RATE_LIMIT=<requests per minute>` in the server's environment, then a restart.
- **Webhook signatures:** `Pulse-Signature: t=<unix seconds>,v1=<hex>`, where v1 is HMAC-SHA256 of `<t>.<raw body>`
  keyed with the team's webhook secret (demo: `whsec_test_northwind`, `whsec_test_acme`).
- **Connecting twice:** `409 Conflict` if the user is already connected to that provider.
- **Activity:** days in the user's time zone, `start` and `end` inclusive; new data is visible as soon as a sync returns.

## How interviewers grade this (so practise it every time)

1. **Reproduce first.** Make the customer's request yourself and see the symptom before reading code.
2. **Read only what you need.** Follow the request: route → service → repository or provider. Say where you are going and why.
3. **Hypothesis out loud.** "I think X because Y; if so, Z should be true." Then check Z (a print, a log line, a test, a query).
4. **Root cause, smallest fix.** Fix the cause, not the symptom. Say what else could be affected.
5. **Prove it.** Write a test that fails without your fix, then run the whole suite.
6. **Close the loop.** A short customer update: what happened, who is affected, what changed, what they need to do.

Talk the whole time, even alone: that is the skill being tested. Docs and search are fine. AI is off unless the
session in Reps says otherwise.

`check` reports three things: the ticket's hidden checks pass, the existing suite still passes, and at least one of
your tests fails when the bug is put back (your regression test really catches it).

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Address already in use` | Another server is on port 8000: stop it, or `--port 8001`. |
| `ModuleNotFoundError: fastapi` | Activate the venv, then `pip install -r requirements.txt`. |
| `Could not plant the bug` | The code is not in its original state: `python reps.py reset`, or `git checkout -- app tests`. |
| Data looks stale | The demo data rebuilds when the server starts; save a file (with `--reload`) or restart it. |
