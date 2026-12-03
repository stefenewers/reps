# Parcel API lab (localhost)

A real HTTP request and response on your own machine: a small FastAPI app with a SQLite file, a minimal page that uses
`fetch`, request ids in the logs, and pytest tests. It goes with Reps units P03 (backend), P05 (frontend integration)
and P06 (debug workflow). All data is made up. Nothing is deployed; the server listens only on `127.0.0.1`.

```text
app/main.py         route layer: HTTP in, status codes out, request-id logging
app/service.py      business rules (no SQL, no status codes)
app/repository.py   the only file with SQL
app/db.py           SQLite connection; the database file is ./parcels.db
app/static/index.html   the page: a form, a table, fetch with response.ok checks
tests/              pytest + FastAPI TestClient (each test gets its own temporary database)
```

## Prerequisites

- Python **3.11 or newer**: `python3 --version`
- A terminal, a browser with DevTools (Chrome, Edge or Firefox), and `curl` (built into macOS, Linux and Windows 10+).

## Setup (once)

Run these from this folder (`labs/parcel-api`).

macOS / Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Windows (PowerShell):

```powershell
py -3 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Your prompt now starts with `(.venv)`. Every later command assumes the venv is active; in a new terminal, run the
`activate` line again.

## Run the tests first

```bash
pytest -q
```

Expected before you change anything (one test is the support ticket's reproduction and is meant to fail):

```text
FAILED tests/test_ticket.py::test_delivered_parcel_cannot_be_cancelled - AssertionError: expected 409, got 200: ...
1 failed, 8 passed in 0.12s
```

## Run the server

```bash
uvicorn app.main:app --reload
```

Expected:

```text
INFO:     Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)
```

`--reload` restarts the server when you save a file. Stop it with `Ctrl+C`.

### In the browser

1. Open <http://127.0.0.1:8000/>: the lab page.
2. Open DevTools (`F12` or `Cmd+Option+I`) → **Network**, tick **Preserve log**.
3. Create a parcel. Click the `POST /parcels` row and read: **Headers** (method, URL, status 201, `x-request-id`),
   **Payload** (the JSON the page sent), **Response** (the JSON the server returned), **Timing**.
4. Find the same request id in the server terminal:
   `INFO parcel.http rid=0e1c224b POST /parcels -> 201 (13.4 ms)`.
5. Try weight `0`: the page shows `Error 422: ...` with the request id. Then stop the server and click **advance**:
   the page shows "Could not reach the server" (a network error, not an HTTP error).
6. Open <http://127.0.0.1:8000/docs>: the interactive API docs FastAPI builds from the routes.

### With curl (in a second terminal)

```bash
curl -i -X POST http://127.0.0.1:8000/parcels \
  -H "Content-Type: application/json" \
  -d '{"sender": "Ada", "recipient": "Grace", "weight_kg": 2.5}'
```

Expected (your id, time and request id will differ):

```text
HTTP/1.1 201 Created
content-type: application/json
x-request-id: 0e1c224b

{"id":1,"sender":"Ada","recipient":"Grace","weight_kg":2.5,"status":"created","created_at":"2026-12-03T17:02:11Z"}
```

More to try:

```bash
curl -i http://127.0.0.1:8000/parcels/1                       # 200
curl -i http://127.0.0.1:8000/parcels/99                      # 404 {"detail":"parcel 99 not found"}
curl -i -X POST http://127.0.0.1:8000/parcels/1/advance       # 200, status picked_up
curl -i "http://127.0.0.1:8000/parcels?status=picked_up"      # filtered list
curl -i -H "X-Request-ID: my-trace-1" http://127.0.0.1:8000/health   # your id comes back and is logged
curl -i -X POST http://127.0.0.1:8000/parcels -H "Content-Type: application/json" \
  -d '{"sender": "Ada", "recipient": "Grace", "weight_kg": 0}'   # 422, loc ["body","weight_kg"]
```

Look in the database (macOS/Linux have `sqlite3`; otherwise use Python):

```bash
sqlite3 parcels.db "SELECT id, recipient, status FROM parcels;"
python -c "import sqlite3; print(sqlite3.connect('parcels.db').execute('SELECT id, recipient, status FROM parcels').fetchall())"
```

## The ticket

> **PRC-112** (synthetic). "We cancelled parcel 3 by mistake after it had been delivered, and the API said 200 and
> marked it cancelled. Our docs say only parcels that have not been picked up can be cancelled. Our invoice run now
> skips a delivered parcel." Reported at 14:05 UTC, request id `b7e1c9a0`.

Expected: cancelling a parcel that is not `created` returns **409** and leaves its status unchanged. Support already
wrote a failing reproduction: `tests/test_ticket.py`.

## Exercises (in order)

Keep `pytest -q` green (apart from the ticket test, until stage 3) after every stage.

1. **Add a route.** `GET /stats` returns the number of parcels per status, e.g. `{"created": 2, "delivered": 1}`.
   Add `count_by_status(conn)` to the repository (one `GROUP BY` query), a service function, and the route. Check
   with curl and in the Network panel.
2. **Add validation.** Today `{"sender": "Ada", "recipient": "   ", "weight_kg": 1}` is accepted with a blank
   recipient. Make it a 422 that names `recipient`, and store names trimmed. Hint: a Pydantic `field_validator` on
   `ParcelIn` in `app/main.py` that strips the value and raises `ValueError` when it is empty.
3. **Fix the seeded defect (PRC-112).** Reproduce it first: with the server running, create a parcel, advance it three
   times, cancel it, and see 200. Find the layer that owns the rule (route? service? repository?), fix it, and run
   `pytest -q` until `test_delivered_parcel_cannot_be_cancelled` passes.
4. **Add a regression test.** In `tests/test_ticket.py`, add tests that a `picked_up` and an `in_transit` parcel also
   get 409 on cancel, and that a `created` parcel can still be cancelled. Each new test must fail if you undo your fix
   (try it).

### Expected after all four stages

```text
$ pytest -q
............                                                             [100%]
12 passed in 0.15s
```

(Your count depends on how many tests you added; zero failures is what matters.)

```bash
curl -s http://127.0.0.1:8000/stats      # e.g. {"created":1,"cancelled":1,"delivered":1}
```

<details>
<summary>Stage 3 answer (open after you have tried)</summary>

The rule lives in `app/service.py`, `cancel()`: it only rejects parcels that are already cancelled. Add, after that
check:

```python
    if parcel["status"] != "created":
        raise Conflict(f"parcel {parcel_id} is {parcel['status']} and can no longer be cancelled")
```

`Conflict` already maps to 409 in `app/main.py`. Then `pytest -q` shows `9 passed`.

</details>

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `ERROR: [Errno 48] Address already in use` (or `10048` on Windows) | Another server is on port 8000. Stop it (`Ctrl+C` in its terminal), or run on another port: `uvicorn app.main:app --reload --port 8001` and use that port in the browser and curl. |
| `ModuleNotFoundError: No module named 'fastapi'` (or `uvicorn`, `pytest`) | The venv is not active, or setup was skipped. Run the `activate` line, then `pip install -r requirements.txt`. `which python` (macOS/Linux) or `where python` (Windows) should point into `.venv`. |
| `ModuleNotFoundError: No module named 'app'` | You are not in `labs/parcel-api`. `cd` there and run the command again. |
| `zsh: command not found: uvicorn` | Venv not active. Activate it, or run `python -m uvicorn app.main:app --reload`. |
| PowerShell says running scripts is disabled | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, then activate again. |
| Page shows "Could not reach the server" | The server is stopped or on another port. Check the uvicorn terminal. |
| `curl` on Windows complains about the JSON | Use `curl.exe` and the Git Bash terminal, or the `/docs` page. |

## Reset

```bash
# stop the server (Ctrl+C), then:
rm parcels.db                                  # empty database (Windows: del parcels.db); it is recreated on the next request
git checkout -- app tests                      # put the code and the ticket test back to the seeded state
deactivate                                     # leave the venv (rm -rf .venv to remove it completely)
```

`parcels.db`, `.venv/`, `__pycache__/` and `.pytest_cache/` are git-ignored: never commit them.

## Completion artifact

Paste into Reps (the lab's notes box):

1. The full output of `pytest -q` after stage 4 (zero failures).
2. One `curl -i` response from your running server, headers included (for example `GET /stats` or the 409 from
   cancelling a delivered parcel), with its `x-request-id`.
3. Two sentences: which layer owned PRC-112 and why, and what your regression test proves.
