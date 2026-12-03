import type { Lesson } from '@/data/course/types'

/**
 * Applied lessons for P03 (backend), P05 (frontend integration), P07 (integrations), P10 (practical assessment) and
 * P11 (AI-assisted work). Every `code` block is plain Python 3 (stdlib) and prints exactly its `output`; FastAPI,
 * HTML, JavaScript and curl appear only as fenced markdown. The runnable localhost version is labs/parcel-api.
 */

const md = (...lines: string[]) => lines.join('\n')

const routeServiceRepo: Lesson = {
  id: 'ap-p03-route-service-repo',
  title: 'Route, service, repository',
  thread: 'applied',
  minutes: 12,
  concept:
    'A small backend splits each request across three layers. The route speaks HTTP (parse the request, call one service function, turn the result into a status code and JSON). The service holds the business rules. The repository is the only code that talks to the database.',
  mentalModel:
    'REQUEST → route (HTTP in, HTTP out) → service (rules: “can this parcel be cancelled?”) → repository (SQL) → database, and back up the same way. Each layer knows only the one below it. When something breaks, ask which layer owns that decision.',
  whyItMatters:
    'In a codebase interview you are dropped into an unfamiliar repo with a failing ticket. If you know that a wrong status code is a route problem, a wrong rule is a service problem and a wrong row is a repository problem, you open the right file first instead of reading everything.',
  sections: [
    {
      heading: 'Vocabulary',
      body: md(
        '- **Function**: one job, inputs in, a value (or an exception) out. Easy to test on its own.',
        '- **Module**: one `.py` file of related functions. `import parcels.service` loads `parcels/service.py`.',
        '- **Route** (also handler, endpoint, controller): the function bound to a method and path, like `GET /parcels/{id}`. It reads path, query, headers and body, calls the service, and chooses the status code.',
        '- **Service**: business rules with no HTTP and no SQL in it. “Weight must be at most 30 kg.” “Delivered parcels cannot be cancelled.”',
        '- **Repository**: reads and writes rows. `get(id)`, `insert(...)`, `list_by_status(...)`. No rules, no HTTP.',
        '- **CRUD**: Create (`POST`), Read (`GET`), Update (`PUT`/`PATCH`), Delete (`DELETE`).',
        '',
        'Why split? Each layer can be tested alone, a rule lives in exactly one place, and you can swap SQLite for Postgres without touching a rule.'
      )
    },
    {
      heading: 'A FastAPI CRUD route, line by line',
      body: md(
        'This is the shape you will meet in the parcel lab (`labs/parcel-api`) and in most Python API codebases:',
        '',
        '```python',
        'from fastapi import FastAPI, HTTPException',
        'from pydantic import BaseModel, Field',
        '',
        'app = FastAPI()',
        '',
        'class ParcelIn(BaseModel):                 # 1',
        '    sender: str = Field(min_length=1)',
        '    recipient: str = Field(min_length=1)',
        '    weight_kg: float = Field(gt=0, le=30)',
        '',
        '@app.post("/parcels", status_code=201)    # 2',
        'def create_parcel(body: ParcelIn):          # 3',
        '    return service.create_parcel(body.sender, body.recipient, body.weight_kg)   # 4',
        '',
        '@app.get("/parcels/{parcel_id}")           # 5',
        'def read_parcel(parcel_id: int):',
        '    parcel = service.get_parcel(parcel_id)',
        '    if parcel is None:',
        '        raise HTTPException(status_code=404, detail="parcel not found")   # 6',
        '    return parcel                           # 7',
        '```',
        '',
        '1. A Pydantic model describes the JSON body. If the body does not match (missing field, `weight_kg: "heavy"`, `0`), FastAPI answers **422** with a list of field errors before your function runs.',
        '2. The decorator binds method + path. `status_code=201` because a POST that creates something answers 201 Created.',
        '3. FastAPI reads the JSON body into `body`.',
        '4. The route does no thinking: one call into the service.',
        '5. `{parcel_id}` is a path parameter; `parcel_id: int` makes `/parcels/abc` a 422 automatically.',
        '6. The route translates “not found” into HTTP: 404 with a short `detail`.',
        '7. Returning a dict (or model) becomes a JSON response with status 200.',
        '',
        'Open `http://127.0.0.1:8000/docs` in the lab to see these routes as an interactive form.'
      )
    },
    {
      heading: 'Worked trace: the same split in plain Python',
      body: md(
        'No web framework here, so you can run it: `handle()` plays the route, `ParcelService` the service, `ParcelRepo` the repository over an in-memory SQLite database. Follow one request down and back up.'
      ),
      code: `import json
import sqlite3


class ParcelRepo:
    """Only this class writes SQL."""

    def __init__(self, con):
        self.con = con
        con.execute('CREATE TABLE parcels (id INTEGER PRIMARY KEY, recipient TEXT, status TEXT)')

    def insert(self, recipient):
        cur = self.con.execute("INSERT INTO parcels (recipient, status) VALUES (?, 'created')", (recipient,))
        return cur.lastrowid

    def get(self, parcel_id):
        row = self.con.execute('SELECT id, recipient, status FROM parcels WHERE id = ?', (parcel_id,)).fetchone()
        return None if row is None else {'id': row[0], 'recipient': row[1], 'status': row[2]}


class ParcelService:
    """Rules only: no SQL, no status codes."""

    def __init__(self, repo):
        self.repo = repo

    def create(self, recipient):
        if not recipient.strip():
            raise ValueError('recipient is required')
        return self.repo.get(self.repo.insert(recipient.strip()))

    def get(self, parcel_id):
        return self.repo.get(parcel_id)


def handle(service, method, path, body=None):
    """The route layer: HTTP in, (status, json) out."""
    if method == 'POST' and path == '/parcels':
        try:
            return 201, service.create(json.loads(body)['recipient'])
        except ValueError as e:
            return 422, {'detail': str(e)}
    if method == 'GET' and path.startswith('/parcels/'):
        parcel = service.get(int(path.rsplit('/', 1)[1]))
        return (200, parcel) if parcel else (404, {'detail': 'parcel not found'})
    return 404, {'detail': 'no such route'}


svc = ParcelService(ParcelRepo(sqlite3.connect(':memory:')))
print(handle(svc, 'POST', '/parcels', '{"recipient": " Ada "}'))
print(handle(svc, 'GET', '/parcels/1'))
print(handle(svc, 'GET', '/parcels/2'))
print(handle(svc, 'POST', '/parcels', '{"recipient": "  "}'))`,
      output: md(
        "(201, {'id': 1, 'recipient': 'Ada', 'status': 'created'})",
        "(200, {'id': 1, 'recipient': 'Ada', 'status': 'created'})",
        "(404, {'detail': 'parcel not found'})",
        "(422, {'detail': 'recipient is required'})"
      )
    },
    {
      heading: 'Read the trace back',
      body: md(
        '- The SQL uses `?` placeholders, never string formatting: that is the repository protecting you from SQL injection.',
        '- The service raised `ValueError`; it did not know about 422. The route chose 422. Swap the route for a CLI and the rule still works.',
        '- “Not found” is `None` from the repository, `None` from the service, and 404 only at the route.',
        '- A ticket that says “I sent a blank recipient and got 500” is a route or service bug (an exception nobody translated). A ticket that says “I see someone else’s parcel” is almost always a repository query missing a filter.'
      )
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'Without looking back, add **cancel**: `POST /parcels/{id}/cancel`.',
        '',
        '1. Repository: `set_status(parcel_id, status)` with one `UPDATE … WHERE id = ?`.',
        '2. Service: `cancel(parcel_id)`: return `None` if the parcel does not exist; raise a `ValueError` if its status is not `created`; otherwise set `cancelled` and return the parcel.',
        '3. Route: 200 with the parcel, 404 when `None`, and 409 Conflict for the rule violation.',
        '',
        'Then say which file you would open for each ticket: “cancel returns 500”, “cancel works on delivered parcels”, “cancel changes the wrong parcel”.'
      )
    }
  ],
  mistakes: [
    'Putting SQL in the route because it is “just one query”: the next rule change then has to be made in two places.',
    'Raising HTTP errors (status codes) from the service, which ties business rules to the web framework.',
    'Building SQL with f-strings or `+`. Always pass values as parameters (`?`).',
    'Returning 200 with `{"error": ...}` in the body: clients and monitoring read the status code first.',
    'Reading every file of an unfamiliar repo before forming a hypothesis about which layer owns the bug.'
  ],
  checks: [
    {
      prompt: 'A ticket: “Creating a parcel with weight 45 kg succeeds, but the docs say 30 kg is the maximum.” Which layer do you open first, and why?',
      answer: 'The service (or the request model if validation is declared there): the weight limit is a business rule. The route and repository only move data; a missing rule check is the service’s job.'
    },
    {
      prompt: 'Why does `parcel_id: int` in a FastAPI path give 422 for `/parcels/abc`, not 404?',
      answer: 'The route exists, so it is not 404. The path parameter failed validation (not an integer), and FastAPI reports validation failures as 422 Unprocessable Content with the field that failed.'
    },
    {
      prompt: 'Where should “only the sender can cancel” live, and what status code should the caller see when someone else tries?',
      answer: 'In the service, which knows who is calling (passed in by the route) and the parcel’s owner. The route maps that refusal to 403 Forbidden (authenticated, but not allowed).'
    }
  ],
  resources: [
    { title: 'FastAPI tutorial: First steps, Path parameters, Request body', url: 'https://fastapi.tiangolo.com/tutorial/', note: 'Read the three named chapters, then run the localhost parcel lab (labs/parcel-api/README.md in this repo) and rebuild its GET route from memory.' }
  ]
}

const validationErrors: Lesson = {
  id: 'ap-p03-validation-errors',
  title: 'Validation and errors become status codes',
  thread: 'applied',
  minutes: 10,
  concept:
    'Validation decides whether a request can be acted on, and the answer must reach the caller as the right status code with a useful message. Inside the code, each failure is a named exception; at the edge, one table turns exceptions into status codes.',
  mentalModel:
    'Shape first (is it JSON, are the fields there, right types?) → rules second (is 45 kg allowed? does the parcel exist? is the move allowed?) → act last. Failures travel up as exceptions and are translated once: ValidationError → 422, NotFound → 404, Conflict → 409, Forbidden → 403, anything unexpected → 500 with a request id, never a stack trace.',
  whyItMatters:
    'Support tickets are full of wrong status codes: a 500 that should be a 422, a 404 that hides a permissions problem. Knowing what each code promises lets you say, from one response, whether the customer or the platform has to act.',
  sections: [
    {
      heading: 'Vocabulary: the codes a backend chooses',
      body: md(
        '| Code | Means | Who acts |',
        '|---|---|---|',
        '| 400 Bad Request | Cannot even parse it (bad JSON) | Caller |',
        '| 401 Unauthorized | No or bad credentials | Caller: fix the key |',
        '| 403 Forbidden | Known caller, not allowed | Caller or admin: permissions |',
        '| 404 Not Found | No such resource (or hidden from you) | Caller: check the id |',
        '| 409 Conflict | Valid request, clashes with current state | Caller: re-read state |',
        '| 422 Unprocessable Content | Parsed, but fields fail validation | Caller: fix the fields |',
        '| 500 Internal Server Error | Our bug | Platform |',
        '| 503 Service Unavailable | Temporarily down or overloaded | Retry later |',
        '',
        'Some APIs use 400 for field errors too. What matters is consistency, and that the body says which field and why.'
      )
    },
    {
      heading: 'Worked trace: collect every error, then translate once',
      body: md(
        'A validator that returns all problems at once saves the caller a round trip per field. The route then maps exception types to codes in one table, and logs unexpected errors with a request id instead of sending the traceback.'
      ),
      code: `class ValidationError(Exception):
    def __init__(self, errors):
        super().__init__('invalid request')
        self.errors = errors


class NotFound(Exception):
    pass


class Conflict(Exception):
    pass


STATUS = {ValidationError: 422, NotFound: 404, Conflict: 409}


def validate_parcel(body):
    errors = []
    for field in ('sender', 'recipient'):
        value = body.get(field)
        if not isinstance(value, str) or not value.strip():
            errors.append({'field': field, 'msg': 'required'})
    weight = body.get('weight_kg')
    if isinstance(weight, bool) or not isinstance(weight, (int, float)):
        errors.append({'field': 'weight_kg', 'msg': 'must be a number'})
    elif not 0 < weight <= 30:
        errors.append({'field': 'weight_kg', 'msg': 'must be > 0 and <= 30'})
    if errors:
        raise ValidationError(errors)
    return body


def respond(fn, request_id):
    try:
        return 200, fn()
    except tuple(STATUS) as e:
        detail = getattr(e, 'errors', None) or str(e)
        return STATUS[type(e)], {'detail': detail}
    except Exception:
        # Log the traceback with the request id; send the caller only the id.
        return 500, {'detail': 'internal error', 'request_id': request_id}


print(respond(lambda: validate_parcel({'sender': 'Ada', 'recipient': 'Lin', 'weight_kg': 2}), 'r1'))
print(respond(lambda: validate_parcel({'sender': ' ', 'weight_kg': '2'}), 'r2'))
print(respond(lambda: validate_parcel({'sender': 'Ada', 'recipient': 'Lin', 'weight_kg': 45}), 'r3'))
print(respond(lambda: {}['missing'], 'r4'))`,
      output: md(
        "(200, {'sender': 'Ada', 'recipient': 'Lin', 'weight_kg': 2})",
        "(422, {'detail': [{'field': 'sender', 'msg': 'required'}, {'field': 'recipient', 'msg': 'required'}, {'field': 'weight_kg', 'msg': 'must be a number'}]})",
        "(422, {'detail': [{'field': 'weight_kg', 'msg': 'must be > 0 and <= 30'}]})",
        "(500, {'detail': 'internal error', 'request_id': 'r4'})"
      )
    },
    {
      heading: 'The same idea in FastAPI',
      body: md(
        'FastAPI already turns Pydantic model failures into 422 with a `detail` list. For your own exceptions, register a handler once instead of `try/except` in every route:',
        '',
        '```python',
        'from fastapi import Request',
        'from fastapi.responses import JSONResponse',
        '',
        '@app.exception_handler(NotFound)',
        'def not_found(request: Request, exc: NotFound):',
        '    return JSONResponse(status_code=404, content={"detail": str(exc)})',
        '```',
        '',
        'A real 422 from FastAPI looks like this (curl shows it as the response body):',
        '',
        '```json',
        '{"detail": [{"type": "greater_than", "loc": ["body", "weight_kg"], "msg": "Input should be greater than 0", "input": 0}]}',
        '```',
        '',
        '`loc` tells the customer exactly which field to fix. Quote it in your reply.'
      )
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'Extend `validate_parcel` without looking: `recipient_email` is optional, but when present it must contain exactly one `@` with text on both sides. Then add `Forbidden` → 403 to the table. Predict the response for `{"sender": "Ada", "recipient": "Lin", "weight_kg": 1, "recipient_email": "lin@"}` before you run it.'
      )
    }
  ],
  mistakes: [
    'Stopping at the first invalid field, so the caller fixes one field per request.',
    'Letting an unexpected KeyError become a 500 with a traceback in the body: it leaks internals and tells the customer nothing.',
    'Treating `True` as a number: in Python `bool` is a subclass of `int`, so `isinstance(True, int)` is True.',
    'Using 404 for “you may not see this” without deciding it on purpose (hiding existence is fine; doing it by accident hides permission bugs).',
    'Validating after writing to the database, so a rejected request leaves half a record behind.'
  ],
  checks: [
    {
      prompt: 'A customer sends `{"weight_kg": 0}` and gets 500. What is wrong, and what should they get instead?',
      answer: 'Validation is missing or happens too late (the code divided by zero or hit a constraint). They should get 422 naming `weight_kg` and the rule (> 0). A 500 tells them our code failed, which is true but not their fault to fix.'
    },
    {
      prompt: 'When is 409 better than 422?',
      answer: '422: the request itself is invalid no matter when it is sent (weight 45). 409: the request is valid but clashes with the current state (cancel a delivered parcel, create a duplicate unique key). Re-reading state can fix a 409; only changing the request fixes a 422.'
    }
  ],
  resources: [
    { title: 'FastAPI: Handling errors', url: 'https://fastapi.tiangolo.com/tutorial/handling-errors/', note: 'Read HTTPException and custom exception handlers; then add a NotFound handler to the parcel lab.' },
    { title: 'MDN: HTTP response status codes', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status', note: 'Look up 409 and 422 and write one example of each from the parcel domain.' }
  ]
}

const formFetch: Lesson = {
  id: 'ap-p05-form-fetch',
  title: 'From a click to the database and back',
  thread: 'applied',
  minutes: 12,
  concept:
    'A web page sends data with `fetch`. The browser makes an HTTP request; the server validates, writes to the database and answers; the page reads the status and body and renders one of a few states. Each step can fail differently, and the browser’s Network panel shows which.',
  mentalModel:
    'CLICK → JS handler builds a request → browser sends it (CORS rules apply) → server route → service → database → response → JS checks `response.ok` → renders loading / success / error. Two different failures: the request never got an answer (fetch rejects), or it got an error answer (fetch resolves with ok = false).',
  whyItMatters:
    'Customers describe what they see (“the button does nothing”). You turn that into a layer: no request in the Network panel (front-end bug), a red CORS message (server headers or wrong origin), a 422 (their input), a 500 (our server). That is the first five minutes of most support investigations.',
  sections: [
    {
      heading: 'Vocabulary',
      body: md(
        '- **Origin**: scheme + host + port, e.g. `http://127.0.0.1:8000`. A different port is a different origin.',
        '- **fetch(url, options)**: returns a promise of a `Response`. `await` waits for it.',
        '- **response.ok**: true for status 200–299. Must be checked by hand.',
        '- **Network error**: no HTTP answer at all (server down, DNS, CORS blocked, offline). Only then does `fetch` throw.',
        '- **CORS**: the browser’s rule that a page may read a response from another origin only if the server says so with `Access-Control-Allow-Origin`. curl and Python ignore CORS: it is a browser rule.',
        '- **Preflight**: an automatic `OPTIONS` request the browser sends first for non-simple requests (e.g. JSON body, custom headers).'
      )
    },
    {
      heading: 'The minimal page',
      body: md(
        '```html',
        '<form id="f">',
        '  <input name="recipient" required>',
        '  <input name="weight_kg" type="number" step="0.1">',
        '  <button>Create</button>',
        '</form>',
        '<p id="status" role="status"></p>',
        '<script>',
        'document.getElementById("f").addEventListener("submit", async (event) => {',
        '  event.preventDefault()                          // stay on the page',
        '  const out = document.getElementById("status")',
        '  const form = new FormData(event.target)',
        '  out.textContent = "Saving…"                     // loading state',
        '  let response',
        '  try {',
        '    response = await fetch("/parcels", {',
        '      method: "POST",',
        '      headers: { "Content-Type": "application/json" },',
        '      body: JSON.stringify({ recipient: form.get("recipient"), weight_kg: Number(form.get("weight_kg")) }),',
        '    })',
        '  } catch (err) {',
        '    out.textContent = "Could not reach the server. Check your connection."   // network error',
        '    return',
        '  }',
        '  const data = await response.json().catch(() => null)',
        '  if (!response.ok) {',
        '    out.textContent = `Error ${response.status}: ${JSON.stringify(data?.detail)}`   // HTTP error',
        '    return',
        '  }',
        '  out.textContent = `Created parcel ${data.id}`    // success',
        '})',
        '</script>',
        '```',
        '',
        'Without `if (!response.ok)`, a 422 would fall through to “Created parcel undefined”. That is the most common fetch bug.'
      )
    },
    {
      heading: 'Worked trace: four outcomes, four renders',
      body: md(
        'The rendering logic is a small decision on (did we get a response?, its status, its body). Here it is in Python so you can run it. The page’s JavaScript makes the same decision.'
      ),
      code: `def render(outcome):
    """outcome: ('network', None, None) or ('http', status, body)."""
    kind, status, body = outcome
    if kind == 'network':
        return 'Could not reach the server.'
    if not 200 <= status < 300:
        detail = (body or {}).get('detail', 'no detail')
        return 'Error ' + str(status) + ': ' + str(detail)
    return 'Created parcel ' + str(body['id'])


print(render(('http', 201, {'id': 7, 'status': 'created'})))
print(render(('http', 422, {'detail': [{'loc': ['body', 'weight_kg'], 'msg': 'must be > 0'}]})))
print(render(('http', 500, None)))
print(render(('network', None, None)))`,
      output: md(
        'Created parcel 7',
        "Error 422: [{'loc': ['body', 'weight_kg'], 'msg': 'must be > 0'}]",
        'Error 500: no detail',
        'Could not reach the server.'
      )
    },
    {
      heading: 'Trace one click end to end',
      body: md(
        'In the parcel lab (`labs/parcel-api`), open DevTools → **Network**, tick **Preserve log**, and submit the form.',
        '',
        '1. **Request row** `POST /parcels`: Headers tab shows method, URL, `Content-Type`; Payload tab shows the JSON the page sent.',
        '2. **Response**: status, the `X-Request-ID` header, and the body.',
        '3. **Server terminal**: a log line with the same request id, method, path, status and duration.',
        '4. **Database**: the row in `parcels.db` (the README shows a `sqlite3` one-liner).',
        '5. **Page**: the rendered state.',
        '',
        'The request id ties 1–4 together. In a ticket, ask the customer for it (or the time and endpoint) before you guess.',
        '',
        'CORS in practice: if the page is served from `http://localhost:5500` and calls `http://127.0.0.1:8000`, the browser blocks reading the response unless the API answers with `Access-Control-Allow-Origin: http://localhost:5500`. The console says “blocked by CORS policy”, and the Network row may even show the request reached the server. A 500 that forgets CORS headers also shows up as a CORS error, so check the server log before changing CORS settings.'
      )
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'From memory, write the submit handler for a “track parcel” form: GET `/parcels/{id}`, render “Not found” for 404, the status for 200, a generic error for other codes, and a connection message when fetch throws. Disable the button while loading so a double click does not send two requests.'
      )
    }
  ],
  mistakes: [
    'Assuming fetch throws on 404 or 500. It only throws when there is no HTTP response.',
    'Calling `response.json()` on an error page that is HTML, which throws a second, confusing error.',
    'Fixing a “CORS error” by allowing every origin, when the real cause was a 500 without CORS headers.',
    'Forgetting `event.preventDefault()`, so the browser reloads the page and the fetch is cancelled.',
    'Testing only in curl and concluding “the API works”: curl skips CORS and the page’s JavaScript.'
  ],
  checks: [
    {
      prompt: 'A customer says “I click Create and nothing happens.” The Network panel shows no request at all. Which layer is it?',
      answer: 'The front end: the handler is not attached, threw before fetch, or the button is outside the form. The server never saw anything, so server logs will be empty.'
    },
    {
      prompt: 'curl to the API returns 201, but the page shows “blocked by CORS policy”. What do you check?',
      answer: 'The page’s origin versus the API’s allowed origins (scheme, host and port must match exactly), whether the preflight OPTIONS gets a 2xx with the CORS headers, and the server log for a 500 on that request (error responses often lack CORS headers). curl works because CORS is enforced only by browsers.'
    },
    {
      prompt: 'Why show a different message for a network error than for a 500?',
      answer: 'They mean different next steps: a network error is usually the user’s connection, a wrong URL or CORS (retry, check connection); a 500 is our server failing (nothing the user can fix; we should see it in logs with the request id).'
    }
  ],
  resources: [
    { title: 'MDN: Using the Fetch API', url: 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch', note: 'Read “Checking response status”; then break the lab page by removing the ok check and watch the wrong render.' },
    { title: 'Chrome DevTools: Network panel', url: 'https://developer.chrome.com/docs/devtools/network/', note: 'Inspect headers, payload, response and timing of one POST in the parcel lab.' }
  ]
}

const authWebhooks: Lesson = {
  id: 'ap-p07-auth-webhooks',
  title: 'Who is calling: keys, permissions and webhooks',
  thread: 'applied',
  minutes: 12,
  concept:
    'Authentication proves who is calling (an API key, a token). Authorization decides what that caller may do (this tenant’s data, read but not write). Integrations get data either by polling an API or by receiving webhooks, and a webhook receiver must check a signature to know the sender is real.',
  mentalModel:
    'Every request answers two questions in order. Who are you? (no or bad key → 401). May you do this? (valid key, wrong tenant or scope → 403). Webhooks reverse the direction: the provider calls you, so you check their signature over the raw body before trusting anything in it.',
  whyItMatters:
    'Auth tickets are the most common API tickets: missing headers, test keys in production, a valid key for the wrong organization. Webhook tickets are next: “we never got the event”, “we got it twice”, “signature fails”. Getting 401 versus 403 right tells the customer exactly what to change.',
  sections: [
    {
      heading: 'Vocabulary',
      body: md(
        '- **Authentication (authn)**: identity. Fails with **401**. Fix: send the right credential in the right header.',
        '- **Authorization (authz)**: permission. Fails with **403**. Fix: different scope, role or tenant, or ask an admin. Never “fix” by using another customer’s key.',
        '- **API key**: a long secret string identifying an account, usually in a header such as `Authorization: Bearer <key>` or `X-API-Key: <key>`. Often separate test and live keys. Treat it like a password: never paste it in a ticket reply, log or prompt.',
        '- **Polling**: you ask “anything new?” on a schedule. Simple, works through firewalls, but wastes calls and is late by up to one interval.',
        '- **Webhook**: the provider POSTs an event to your URL when something happens. Fast and efficient, but your endpoint must be up, answer quickly, and handle retries and duplicates.',
        '- **Signature**: an HMAC of the raw body (often with a timestamp) using a shared secret. You recompute it and compare in constant time.'
      )
    },
    {
      heading: 'What 401 and 403 look like with curl',
      body: md(
        '```bash',
        '# no key: who are you?',
        'curl -i https://api.example.test/v1/parcels',
        '# HTTP/1.1 401 Unauthorized   {"detail": "missing API key"}',
        '',
        '# valid key, other tenant: you may not',
        'curl -i -H "Authorization: Bearer $PARCEL_API_KEY" https://api.example.test/v1/orgs/org_other/parcels',
        '# HTTP/1.1 403 Forbidden      {"detail": "key is not allowed for org_other"}',
        '```',
        '',
        'Note `$PARCEL_API_KEY`: the key lives in an environment variable, not in the command you paste into a ticket.'
      )
    },
    {
      heading: 'Worked trace: signing and verifying a webhook',
      body: md(
        'The provider signs `timestamp.body` with the shared secret. The receiver rejects a wrong signature, a body changed in transit, and an old timestamp (so a captured request cannot be replayed hours later).'
      ),
      code: `import hashlib
import hmac

SECRET = b'whsec_demo_not_real'
TOLERANCE = 300  # seconds


def sign(timestamp, body):
    message = str(timestamp).encode() + b'.' + body
    return hmac.new(SECRET, message, hashlib.sha256).hexdigest()


def verify(timestamp, body, signature, now):
    if abs(now - timestamp) > TOLERANCE:
        return 'reject: too old'
    if not hmac.compare_digest(sign(timestamp, body), signature):
        return 'reject: bad signature'
    return 'ok'


body = b'{"id": "evt_1", "type": "parcel.delivered"}'
sig = sign(1_000_000, body)
print(verify(1_000_000, body, sig, now=1_000_010))
print(verify(1_000_000, body.replace(b'delivered', b'lost'), sig, now=1_000_010))
print(verify(1_000_000, body, sig, now=1_000_900))
print(verify(1_000_000, body, 'abc', now=1_000_010))`,
      output: md('ok', 'reject: bad signature', 'reject: too old', 'reject: bad signature')
    },
    {
      heading: 'Why these details matter',
      body: md(
        '- Sign and verify the **raw bytes**. Parsing JSON and re-serializing changes spacing or key order, and the signature no longer matches. Frameworks that hand you a parsed body are a common cause of “signature always fails”.',
        '- `hmac.compare_digest` takes the same time whether the first or last character differs, so an attacker cannot guess the signature byte by byte from response times.',
        '- Check the signature **before** parsing or acting. Unsigned input should not reach your logic.',
        '- Answer 2xx fast, then do slow work afterwards. A slow handler times out, the provider retries, and you get duplicates.'
      )
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'From memory, write `verify(headers, raw_body, now)` where the header is `Signature: t=<unix>,v1=<hex>`. Split the header, reject a missing part, then reuse `sign`. Then write two lines to a customer whose verification always fails, asking for the one thing you need to know (are they verifying the raw body or a parsed copy?) without asking for their secret.'
      )
    }
  ],
  mistakes: [
    'Answering a 403 ticket with “regenerate your API key”: the key is fine, the permission is not.',
    'Asking the customer to paste their key or secret “so we can test”. Ask for the request id or the last four characters instead.',
    'Verifying the signature over `json.dumps(parsed_body)` instead of the raw bytes.',
    'Comparing signatures with `==` (timing leak) or skipping the timestamp check (replay).',
    'Doing the slow downstream work before answering the webhook, causing timeouts and duplicate deliveries.'
  ],
  checks: [
    {
      prompt: 'A customer’s key works for `GET /parcels` but `POST /parcels` returns 403. What is the likely cause?',
      answer: 'Authorization, not authentication: the key is valid (GET works) but lacks write scope or a role. Point them to key scopes or an admin; a new key with the same scope will not help.'
    },
    {
      prompt: 'Polling every 5 minutes or a webhook: which for a “parcel delivered” notification shown to end users, and what must the webhook receiver handle?',
      answer: 'A webhook: it is near real-time and does not waste calls. The receiver must verify signatures, answer 2xx quickly, and handle retries, duplicates and out-of-order events (dedupe by event id). Polling is a fallback to reconcile missed events.'
    }
  ],
  resources: [
    { title: 'Stripe docs: Receive webhook events (optional)', url: 'https://docs.stripe.com/webhooks', note: 'Optional, a widely used provider’s guide: read the signature-verification and retry-behavior sections, then compare with the worked trace.' },
    { title: 'MDN: HTTP authentication', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Authentication', note: 'Read the 401 versus 403 part and the Authorization header; write one sentence for each code.' }
  ]
}

const retriesIdempotency: Lesson = {
  id: 'ap-p07-retries-idempotency',
  title: 'Retries, idempotency and messy events',
  thread: 'applied',
  minutes: 14,
  concept:
    'Networks fail halfway: a request may have worked even though you got no answer. So clients retry, and servers must make a retry harmless. Idempotency means doing it twice has the same effect as doing it once. Events also arrive twice or out of order, so receivers dedupe by event id and compare event times, not arrival times.',
  mentalModel:
    'RETRY only what might succeed later (timeouts, 429, 5xx), with growing waits, a cap and a limit. Make each write safe to repeat: an idempotency key per request, an event id per event. Apply an event only if it is new and not older than what you already applied. Replay = run the same safe handler again over a chosen window.',
  whyItMatters:
    '“Customer charged twice”, “status went back to in transit”, “we missed the delivery event during the outage”: these are integration tickets you will see in the first week. A safe replay plan is the difference between fixing the data and making it worse.',
  sections: [
    {
      heading: 'Vocabulary',
      body: md(
        '- **Retryable**: timeouts, connection errors, 429 Too Many Requests, 500/502/503/504. **Not retryable**: 400, 401, 403, 404, 422 (the same request will fail the same way).',
        '- **Backoff**: wait longer after each failure, e.g. 1 s, 2 s, 4 s, 8 s, up to a cap. **Jitter**: add randomness so a thousand clients do not retry at the same instant. **Retry-After**: a header that tells you exactly how long to wait; obey it.',
        '- **Idempotency key**: a unique value the client sends with a write (`Idempotency-Key: 6f1c…`). The server stores the first result under that key and returns it for repeats instead of acting again.',
        '- **At-least-once delivery**: the sender retries until it gets 2xx, so you will see duplicates. Exactly-once is something you build on the receiving side with dedupe.',
        '- **Out of order**: event B (10:00) can arrive before event A (09:00). Use the event’s own timestamp, in UTC.',
        '- **Replay**: re-sending or re-processing past events, for example after an outage.'
      )
    },
    {
      heading: 'Worked trace: a bounded backoff schedule',
      body: md('Before writing a retry loop, write down the waits. If the schedule is unbounded, so is the loop.'),
      code: `def backoff_schedule(attempts, base=1.0, cap=8.0):
    """Seconds to wait before retry 1, 2, ... (no jitter, for the demo)."""
    return [min(cap, base * 2 ** i) for i in range(attempts)]


def should_retry(status):
    return status is None or status == 429 or status >= 500


print(backoff_schedule(6))
print([s for s in (None, 200, 400, 404, 422, 429, 500, 503) if should_retry(s)])`,
      output: md('[1.0, 2.0, 4.0, 8.0, 8.0, 8.0]', '[None, 429, 500, 503]')
    },
    {
      heading: 'Worked trace: applying events safely',
      body: md(
        'The receiver remembers event ids (duplicates) and the time of the last applied event per parcel (late events). Times are parsed with their offsets and compared as moments: `10:30+01:00` is 09:30 UTC.'
      ),
      code: `from datetime import datetime

seen = set()
last_at = {}
status = {}


def apply(event):
    if event['id'] in seen:
        return 'duplicate'
    seen.add(event['id'])
    at = datetime.fromisoformat(event['at'])
    parcel = event['parcel']
    if parcel in last_at and at < last_at[parcel]:
        return 'stale'
    last_at[parcel] = at
    status[parcel] = event['status']
    return 'applied'


events = [
    {'id': 'e1', 'parcel': 'P1', 'status': 'picked_up', 'at': '2026-12-03T09:00:00+00:00'},
    {'id': 'e3', 'parcel': 'P1', 'status': 'out_for_delivery', 'at': '2026-12-03T10:00:00+00:00'},
    {'id': 'e1', 'parcel': 'P1', 'status': 'picked_up', 'at': '2026-12-03T09:00:00+00:00'},
    {'id': 'e2', 'parcel': 'P1', 'status': 'in_transit', 'at': '2026-12-03T10:30:00+01:00'},
]
for e in events:
    print(e['id'], apply(e))
print(status)
print('replay:', [apply(e) for e in events])
print(status)`,
      output: md(
        'e1 applied',
        'e3 applied',
        'e1 duplicate',
        'e2 stale',
        "{'P1': 'out_for_delivery'}",
        "replay: ['duplicate', 'duplicate', 'duplicate', 'duplicate']",
        "{'P1': 'out_for_delivery'}"
      )
    },
    {
      heading: 'A safe replay plan',
      body: md(
        'When a customer missed events during an outage, a replay is safe only if the handler is idempotent. Write the plan before running anything:',
        '',
        '1. **Window**: exact start and end (UTC) and which accounts. Get it from logs, not memory.',
        '2. **Idempotency**: confirm the handler dedupes by event id. If not, fix that first.',
        '3. **Dry run**: count what would be replayed and what would change. Compare with the customer’s report.',
        '4. **Replay** in event-time order, rate limited, with logging per event.',
        '5. **Verify**: counts after match the expected; spot-check three records; tell the customer what changed.',
        '6. **Rollback**: know how you would undo it (usually: nothing to undo, because duplicates were no-ops).',
        '',
        'Never “fix” duplicates by deleting rows in production without a backup, a query that selects exactly the duplicates, and a second pair of eyes.'
      )
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'Without looking, write `charge(store, key, amount)` that records a charge under an idempotency key and returns the stored result for a repeated key. Then add: a repeated key with a **different** amount returns an error (409 or 422), because it is a client bug, not a retry.'
      )
    }
  ],
  mistakes: [
    'Retrying 400/401/422: the request will fail the same way forever and may trip rate limits.',
    'A `while True` retry loop with no cap or attempt limit, which turns an outage into a self-inflicted flood.',
    'Treating “same status already” as a duplicate: some legal sequences revisit a status, and two real events can have the same status.',
    'Comparing ISO timestamp strings with different offsets: text order is not time order.',
    'Replaying events through a handler that is not idempotent, creating the duplicates you meant to fix.'
  ],
  checks: [
    {
      prompt: 'A client times out on `POST /payments`. Should it retry? What must be true for that to be safe?',
      answer: 'Yes, a timeout is retryable because the outcome is unknown, but only safely if the request carries an idempotency key the server honours. Then the retry either creates the payment once or returns the first result.'
    },
    {
      prompt: 'Events e5 (10:05Z) then e4 (10:01Z) arrive for the same order. e4 says “paid”, e5 says “refunded”. What should the order show, and why?',
      answer: '“refunded”: e5 happened later. e4 is stale on arrival; applying it would move the order backwards. Use event time (UTC), not arrival time.'
    },
    {
      prompt: 'Name two things you check before replaying a day of webhook events for one customer.',
      answer: 'That the handler dedupes by event id (idempotent), and the exact window and scope from logs, with a dry-run count. Also: rate limits, ordering by event time, and how you will verify afterwards.'
    }
  ],
  resources: [
    { title: 'MDN: 429 Too Many Requests and Retry-After', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After', note: 'Read the two forms of Retry-After; extend backoff_schedule to obey it.' }
  ]
}

const timedBuild: Lesson = {
  id: 'ap-p10-timed-build',
  title: 'Working a timed build or take-home',
  thread: 'applied',
  minutes: 10,
  concept:
    'Practical assessments reveal requirements in levels or give a short spec and a time limit. They grade working code under changing rules, kept green by tests, plus how you communicate. The method: read everything, plan state and interfaces, ship the smallest passing step, rerun all tests, and keep rules in one place so a change is cheap.',
  mentalModel:
    'READ (all of it, note the unclear) → PLAN (state, method signatures, errors) → SMALLEST STEP that passes one check → RUN ALL → NEXT. When a rule changes, change the rule table, not five if-statements. Talk while you work: plan, trade-off, what you would test next.',
  whyItMatters:
    'Product and support engineering loops often include a 45–90 minute build or a take-home. Most candidates who fail do so by running out of time on a clever design, or by breaking level 1 while doing level 3, not by lacking knowledge.',
  sections: [
    {
      heading: 'Before you type',
      body: md(
        '- **Read the whole level** (or the whole take-home). Underline inputs, outputs, error cases and every number (limits, time windows).',
        '- **Write the contract** in a comment: method names, what each returns, what each raises.',
        '- **Decide the state**: what you store, keyed by what. Keep it on the instance, not at module or class level.',
        '- **Ask or assume**: if something is unclear (time zones? inclusive bounds?), ask once; if no one can answer, write the assumption at the top and move on.'
      )
    },
    {
      heading: 'Worked trace: rules as data, so a rule change is one line',
      body: md(
        'Level 2 says which status moves are allowed. Level 4 adds a new move. If the rule is a table, the change is one line and the old checks keep passing; quick asserts after each step tell you so.'
      ),
      code: `ALLOWED = {
    'created': {'picked_up', 'cancelled'},
    'picked_up': {'in_transit'},
    'in_transit': {'delivered'},
}


def can_move(current, new):
    return new in ALLOWED.get(current, set())


def run_checks():
    assert can_move('created', 'picked_up')
    assert not can_move('created', 'delivered')
    assert not can_move('delivered', 'created')
    return 'level 2 checks pass'


print(run_checks())

# Level 4: "parcels in transit can now be held at a depot, and released back to in_transit"
ALLOWED['in_transit'].add('held')
ALLOWED['held'] = {'in_transit'}
print(run_checks())
print(can_move('in_transit', 'held'), can_move('held', 'delivered'))`,
      output: md('level 2 checks pass', 'level 2 checks pass', 'True False')
    },
    {
      heading: 'While you build',
      body: md(
        '- **Smallest passing step**: get one check green with the plainest code. Refactor only when a later level needs it.',
        '- **Run everything, every time**. Cumulative checks exist to catch “level 3 broke level 1”.',
        '- **Validate before mutating**. Most hidden edge-case checks are “a rejected call leaves no trace”.',
        '- **Time-box**: if a level is taking twice its share, get the main path working, note the edge case you skipped, and move on. A partial level 4 beats a perfect level 2.',
        '- **Narrate**: “I am storing parcels in a dict by id; the counter is separate so a rejected create does not burn an id.” Interviewers grade the reasoning they can hear.'
      )
    },
    {
      heading: 'Take-home specifics',
      body: md(
        'Hand in something a reviewer can run in two minutes:',
        '',
        '```text',
        'README.md   how to run, how to test, assumptions, trade-offs, what I would do next',
        'app/        small modules (route / service / repository if it is an API)',
        'tests/      the happy path, every error case in the spec, one edge case per rule',
        '```',
        '',
        'Stay inside the time you were given and say so. Do not add features nobody asked for; do write down the ones you would add.'
      )
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'Open build B01 (Parcel service in four levels). Before level 1, write three lines: the state you will keep, the two exceptions and when each is raised, and your first assumption. Set a 15-minute timer per level and note where you went over.'
      )
    }
  ],
  mistakes: [
    'Starting to code after reading half of the level, then rewriting when the last bullet changes the shape.',
    'Designing for level 4 during level 1 and running out of time before level 2.',
    'Running only the new level’s checks and discovering at the end that level 1 broke.',
    'Hard-coding a rule in several if-statements, so the mid-assessment rule change touches five places.',
    'Silent work: the interviewer cannot credit reasoning they never heard.'
  ],
  checks: [
    {
      prompt: 'Level 3 says “bookings in large rooms need a 15-minute gap”. Your level 2 code has the overlap test inline in `book`. What do you do first?',
      answer: 'Extract the overlap test into one function with a gap parameter (0 for small rooms), make level 1–2 checks pass again with gap 0, then set 15 for large rooms. One rule, one place.'
    },
    {
      prompt: 'Twenty minutes left, level 4 half done, one level 2 edge check failing. What is your order of work?',
      answer: 'Fix the failing level 2 check first (cumulative checks gate everything after it, and it is probably small), then the main path of level 4, then state out loud which level 4 edge cases you would handle next.'
    }
  ],
  resources: [
    { title: 'GitLab handbook: Support Engineer interviewing', url: 'https://handbook.gitlab.com/handbook/hiring/interviewing/customer-support-interviewing/', note: 'Read how one public employer describes its technical stages; list what they say they evaluate, then compare with this lesson.' }
  ]
}

const aiAssisted: Lesson = {
  id: 'ap-p11-ai-assisted',
  title: 'Using AI tools well, and checking their work',
  thread: 'applied',
  minutes: 10,
  concept:
    'AI assistants are fast at drafts and bad at knowing your system. Good use means grounding the prompt in real evidence, reading the diff it proposes line by line, proving it with tests you understand, and never pasting secrets or customer data. In interviews, use it only when the interviewer says you may.',
  mentalModel:
    'EVIDENCE in (error, code, constraint) → DRAFT out → YOU review (what changed, why, what else could break) → TEST (including the edge case the draft forgot) → YOU explain it. If you cannot explain a line, it does not ship.',
  whyItMatters:
    'Teams expect engineers to use these tools, and they judge whether you can catch their mistakes. A generated fix that passes the happy path but breaks a time-zone edge case is worse than no fix, because it looks done.',
  sections: [
    {
      heading: 'Grounded prompts',
      body: md(
        'A vague prompt gets a generic answer. Give the assistant what a colleague would need:',
        '',
        '```text',
        'Weak:  "fix my webhook code"',
        '',
        'Grounded:',
        '  Context: Python 3.11, FastAPI receiver for parcel events. Handler below.',
        '  Observed: the same event_id is applied twice when the carrier retries (log lines below, ids redacted).',
        '  Expected: a repeated event_id is a no-op and returns 200.',
        '  Constraint: no new dependencies; keep the function signature.',
        '  Ask: propose a minimal diff and one pytest test that fails before and passes after. Explain each changed line.',
        '```',
        '',
        'Before pasting logs or code, remove API keys, tokens, emails, names, addresses and any health data. Replace them with placeholders (`<API_KEY>`, `user_123`).'
      )
    },
    {
      heading: 'Worked trace: a generated fix that passes the easy test',
      body: md(
        'Asked for “return events from the last 24 hours”, an assistant produced the first function. It works on the example it chose, where every timestamp was UTC. Timestamps in other offsets show the bug: it compares text, not time, so `b` (09:00 UTC, too old) gets in and `c` (13:00 UTC, recent) is dropped. The reviewed version parses both sides.'
      ),
      code: `from datetime import datetime, timedelta


def recent_generated(events, now_iso):
    # As generated: compares ISO strings
    cutoff = (datetime.fromisoformat(now_iso) - timedelta(hours=24)).isoformat()
    return [e['id'] for e in events if e['at'] >= cutoff]


def recent_reviewed(events, now_iso):
    cutoff = datetime.fromisoformat(now_iso) - timedelta(hours=24)
    return [e['id'] for e in events if datetime.fromisoformat(e['at']) >= cutoff]


events = [
    {'id': 'a', 'at': '2026-12-03T08:00:00+00:00'},
    {'id': 'b', 'at': '2026-12-02T14:00:00+05:00'},
    {'id': 'c', 'at': '2026-12-02T08:00:00-05:00'},
]
now = '2026-12-03T12:00:00+00:00'
print('generated:', recent_generated(events, now))
print('reviewed: ', recent_reviewed(events, now))`,
      output: md("generated: ['a', 'b']", "reviewed:  ['a', 'c']")
    },
    {
      heading: 'Reviewing a diff',
      body: md(
        'Read a generated diff the way you would read a colleague’s pull request:',
        '',
        '1. **Scope**: does it change only what the ticket needs? Unrelated renames and “cleanups” hide bugs.',
        '2. **Behavior**: for each changed line, what input now gives a different output?',
        '3. **Edge cases**: empty input, duplicates, time zones, None, the boundary value.',
        '4. **Claims**: if it cites an API or library function, check the real docs. Assistants invent parameters.',
        '5. **Tests**: run the existing tests, then add one that fails on the old code and passes on the new.',
        '6. **Explain**: write the commit message yourself. If you cannot, you do not understand the change yet.'
      )
    },
    {
      heading: 'Rules for interviews and customer work',
      body: md(
        '- **Interviews**: use an assistant only when the interviewer explicitly allows it. If unsure, ask: “Is it OK to use an AI assistant for this part?” If allowed, say when you use it and explain what it produced.',
        '- **Secrets and personal data**: never paste API keys, passwords, customer records, or patient data into a tool your company has not approved for that data.',
        '- **Customer replies**: you own every sentence. Check facts against logs and docs; never promise a fix or timeline the assistant made up.'
      )
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'Write a grounded prompt for this ticket, without real identifiers: “Since yesterday our `GET /parcels?status=delivered` returns parcels from another organization.” Include context, observed vs expected, constraints and the ask (a minimal diff plus a test proving tenant isolation). Then list two things you would check in whatever diff comes back.'
      )
    }
  ],
  mistakes: [
    'Pasting a real API key or customer record into a prompt “just to debug quickly”.',
    'Accepting a diff because the happy-path test passes, without an edge-case test of your own.',
    'Letting the assistant rewrite whole files, so the real change is buried in noise.',
    'Using an assistant in an interview without asking, or hiding that you used it.',
    'Trusting cited functions or flags without checking the library’s documentation.'
  ],
  checks: [
    {
      prompt: 'An assistant’s fix for a duplicate-event bug deletes rows where `event_id` appears more than once. What do you say in review?',
      answer: 'Reject it: it is a destructive data change, deletes the original along with the copy unless carefully written, and does not prevent new duplicates. Ask for an idempotent handler (dedupe by event id) and, separately, a reviewed, backed-up cleanup plan if old duplicates must go.'
    },
    {
      prompt: 'What makes a prompt “grounded”?',
      answer: 'It includes the real evidence (redacted error, code, logs), expected versus observed behavior, constraints (versions, no new dependencies, signature), and a specific ask (minimal diff, a test, an explanation), and no secrets or personal data.'
    }
  ]
}

export const LESSONS_D: { unitId: string; lesson: Lesson }[] = [
  { unitId: 'p03', lesson: routeServiceRepo },
  { unitId: 'p03', lesson: validationErrors },
  { unitId: 'p05', lesson: formFetch },
  { unitId: 'p07', lesson: authWebhooks },
  { unitId: 'p07', lesson: retriesIdempotency },
  { unitId: 'p10', lesson: timedBuild },
  { unitId: 'p11', lesson: aiAssisted }
]
