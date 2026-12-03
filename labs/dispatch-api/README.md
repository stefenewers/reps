# Dispatch API: live debugging practice, bigger codebase (localhost)

A realistic delivery-dispatch service to debug on your own machine, the way product and support engineering
interviews run it: your editor, your terminal, a running server, a ticket and some logs, and a clock. This is the
"bigger codebase" tier: about 30 modules in packages, a background job queue, a cache and two fake integrations, so
**finding the two or three files that matter** is part of the exercise. It is a synthetic last-mile delivery platform
in Python with FastAPI and SQLite. All companies, people, phone numbers, keys and data are made up. Nothing talks to
the network.

Each session plants one bug (D01-D10), gives you the ticket and the logs, and checks your work at the end. Open the
matching session in Reps (Interview → Live debugging) for the timer, the interviewer and the write-up.

## Map

```text
app/main.py              the app: routers, request ids and logging, error -> status code
app/deps.py              who is calling: x-api-key (tenant) and x-admin-key (internal)
app/api/                 routes per resource: orders (and quotes), slots (and holds), drivers, account, admin
app/domain/              the rules: orders, status (the status machine), slots, drivers (shifts, assignment, roster),
                         pricing, notifications (text templates), routes (driver manifest), reports
app/store/               the only SQL: db (schema, connection), tenants, slots, drivers, orders, jobs, notifications
app/workers/             the job queue (queue.py), what each job does (handlers.py), and run_once.py
app/integrations/        in-process fakes: maps.py ("Waymark" distances) and sms.py ("Relaytext" text messages)
app/core/                config (env vars and defaults), flags, clock (the lab clock), errors, logs
app/cache.py             a small TTL cache          app/util/   times, money, geo, ids, phone
app/seed.py              demo data, rebuilt on every server start
tests/                   the existing suite: keep it green
reps.py                  start / check / reset a practice bug
.reps/                   the bugs and their hidden checks: do not open (it spoils the session)
```

A request usually goes `app/api/<resource>.py` → `app/domain/<thing>.py` → `app/store/<table>.py`. Anything that
happens later (assigning a driver, sending a text, releasing expired holds) is a job in `app/workers/`.

## Setup (once)

Python 3.11 or newer. From this folder (`labs/dispatch-api`):

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest -q                          # 28 passed
```

## A session

```bash
python reps.py list                # the bugs, easiest first
python reps.py start D01           # plants bug D01, starts the clock, prints the ticket and logs
uvicorn app.main:app --reload      # terminal 1: the server, with demo data
curl -s -H 'x-api-key: pk_test_fernway' http://127.0.0.1:8000/v1/orders/FW-1001    # terminal 2
python reps.py check               # when you think you are done: prints a result code for Reps
python reps.py reset               # before the next bug
```

Interactive docs: <http://127.0.0.1:8000/docs>.

## The demo world

| Key | Tenant | What it has |
|---|---|---|
| `pk_test_fernway` | Fernway Market (grocery) | depots Brookside (id 1) and Lakeview (id 2), Chicago time; drivers Ana Ruiz, Ben Okoro, Carla Mendes; orders FW-1001 to FW-1022 |
| `pk_test_oakline` | Oakline Furniture | depot Harbor (id 3), Los Angeles time; drivers Dev Patel, Erin Walsh; orders OK-1001 to OK-1005; weekend surcharge switched off by contract |
| `x-admin-key: adm_test_local` | internal | `/v1/admin/...`: jobs, the lab clock, SMS outages |

- **The lab clock is frozen** at `2026-12-03T15:00:00Z` (Thursday Dec 3: 09:00 in Chicago, 07:00 in Los Angeles), so
  the data never goes stale. Slots exist for Dec 3, 4 and 5. Move time with
  `curl -s -X POST -H 'x-admin-key: adm_test_local' -H 'content-type: application/json' http://127.0.0.1:8000/v1/admin/clock -d '{"advance_minutes": 15}'`.
- **The worker does not run by itself.** A few orders are waiting for a driver and a confirmation text. Run every due
  job once with `curl -s -X POST -H 'x-admin-key: adm_test_local' http://127.0.0.1:8000/v1/admin/jobs/run`, or from a
  terminal with `python -m app.workers.run_once` (same database, same clock). See the queue with
  `GET /v1/admin/jobs` (`?status=pending|done|dead`).
- **Text messages** land in an outbox: `GET /v1/notifications` (a tenant's own) or `GET /v1/admin/sms` (all).
  Rehearse a provider outage with `POST /v1/admin/sms/outage -d '{"minutes": 10}'`.
- Settings come from environment variables with defaults (`app/core/config.py`); feature flags from the tenant's own
  setting, then `DISPATCH_FLAG_<NAME>`, then a default (`app/core/flags.py`, `GET /v1/flags`).
- Look at the data directly with `sqlite3 dispatch.db` (rebuilt each time the server starts).

## How interviewers grade this (so practise it every time)

1. **Reproduce first.** Make the customer's request yourself and see the symptom before reading code.
2. **Navigate on purpose.** In a codebase this size you will not read everything. Follow the request (route → domain
   → store, or job → handler → domain) and say where you are going and why. Use search (`grep -rn`) for names in the
   logs and the ticket.
3. **Hypothesis out loud.** "I think X because Y; if so, Z should be true." Then check Z (a print, a log line, a test,
   a query). Tickets often contain the customer's own theory: test it, do not adopt it.
4. **Root cause, smallest fix.** Fix the cause, not the symptom. Say what else could be affected, and what happens to
   data or customers already hit.
5. **Prove it.** Write a test that fails without your fix, then run the whole suite.
6. **Close the loop.** A short update to the customer or teammate: what happened, who is affected, what changed, what
   they need to do. If customer data reached the wrong people, escalate to security before you reply.

Talk the whole time, even alone: that is the skill being tested. Docs and search are fine. AI is off unless the
session in Reps says otherwise.

`check` reports three things: the ticket's hidden checks pass, the existing suite still passes, and at least one of
your tests fails when the bug is put back (your regression test really catches it). Some bugs have more than one
cause; the hidden checks cover each.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Address already in use` | Another server is on port 8000: stop it, or `--port 8001`. |
| `ModuleNotFoundError: fastapi` | Activate the venv, then `pip install -r requirements.txt`. |
| `Could not plant the bug` | The code is not in its original state: `python reps.py reset`, or `git checkout -- app tests`. |
| Data looks stale or a job already ran | The demo data and the clock reset when the server starts; save a file (with `--reload`) or restart it. |
| A change does not show for a minute | Some reads are cached for 60 s in the server process (`app/cache.py`); restart to clear it. |
| `401 missing or wrong x-admin-key` | Admin routes need `-H 'x-admin-key: adm_test_local'`, not an API key. |
