import type { Primer } from '@/data/primers/types'

/** The applied lane's primers (data/applied): HTTP/JSON, investigation, integrations and support writing. Examples run. */
export const APPLIED_PRIMERS: Primer[] = [
  {
    id: 'http-json',
    title: 'HTTP requests and JSON responses',
    skills: ['http_basics', 'api_client'],
    what: 'A **request** is a method (GET, POST…), a path, query parameters, headers (auth, content type) and maybe a JSON body. A **response** is a status code, headers and a body. **2xx** worked, **4xx** the request was wrong (401 who are you, 403 not allowed, 404 not found, 422 invalid body, 429 slow down), **5xx** the server or something behind it failed.',
    model: 'Read the status first, then the body: the status says whose problem it is, the body says what exactly.',
    syntax: [
      { code: "headers = {'Authorization': 'Bearer <key>'}", note: 'Auth goes in a header, never in the URL or a log.' },
      { code: "params = {'limit': 50, 'cursor': next_cursor}", note: 'Query parameters: filters and pagination.' },
      { code: 'data = json.loads(body)', note: 'Parse JSON text into dicts and lists; invalid JSON raises.' },
      { code: "data.get('items', [])", note: 'A missing key is not the same as an empty list or null: decide which you expect.' },
      { code: 'if 500 <= status < 600: retry later', note: 'Retry server errors and 429 with a limit; never retry a 4xx unchanged.' },
    ],
    example: {
      code: `import json
status, body = 422, '{"error": "validation", "fields": {"weight_kg": "must be > 0"}}'
data = json.loads(body)
kind = 'client' if 400 <= status < 500 else 'server' if status >= 500 else 'ok'
print(kind, data['fields'])`,
      output: `client {'weight_kg': 'must be > 0'}`,
    },
    gotchas: ['401 means the credentials are missing or wrong; 403 means they are valid but not allowed.', 'A 200 can still be wrong: check the data, not only the status.', 'Never paste an API key into a ticket reply or a log.'],
  },
  {
    id: 'debug-evidence',
    title: 'Investigating with evidence',
    skills: ['debug_workflow', 'sql_investigation', 'backend_routes'],
    what: 'An investigation goes **reproduce → expected vs actual → scope → hypotheses → test each against the evidence → fix or escalate → verify**. Logs and correlation (request) ids link one user action across services; read-only SQL proves how many records are affected.',
    model: 'Every claim points at a log line, a query result or a reproduction. If you cannot point, it is a hypothesis.',
    syntax: [
      { code: "[l for l in logs if 'req_42' in l]", note: 'Follow one request across services by its id.' },
      { code: 'SELECT COUNT(*) FROM events WHERE status IS NULL', note: 'Scope: how many records are affected (read-only).' },
      { code: 'assert service.ship(p).status == "shipped"', note: 'A regression test reproduces the bug before the fix.' },
    ],
    example: {
      code: `logs = ["10:01 req_7 api POST /orders 201", "10:01 req_8 api POST /orders 500", "10:01 req_8 db timeout after 3000ms"]
trail = [l for l in logs if "req_8" in l]
print(trail[-1])`,
      output: `10:01 req_8 db timeout after 3000ms`,
    },
    gotchas: ['Reproduce before you fix: a fix you cannot reproduce cannot be verified.', 'Say "I don\'t know yet, here is what I would check" rather than guessing.'],
  },
  {
    id: 'integrations-support',
    title: 'Events, retries and support updates',
    skills: ['integrations', 'support_comms'],
    what: 'Webhooks deliver **at least once**: the same event can arrive twice or out of order, so handlers are **idempotent** (keyed by event id) and compare timestamps. A **customer update** states impact, what is known, a safe workaround, the next step and when they will hear back; an **escalation** adds environment, timestamps, request ids, reproduction and redacted evidence.',
    model: 'Assume every event can repeat and arrive late; assume every reply will be forwarded.',
    syntax: [
      { code: 'if event_id in seen: return  # already applied', note: 'Idempotency: applying twice changes nothing.' },
      { code: 'if event.ts < current.updated_at: ignore', note: 'Out-of-order: never let an older event overwrite newer state.' },
      { code: 'datetime.fromisoformat(ts).astimezone(timezone.utc)', note: 'Compare times in UTC.' },
    ],
    example: {
      code: `seen, balance = set(), 0
for ev in [{"id": "e1", "amount": 50}, {"id": "e1", "amount": 50}, {"id": "e2", "amount": 20}]:
    if ev["id"] in seen:
        continue
    seen.add(ev["id"])
    balance += ev["amount"]
print(balance)`,
      output: `70`,
    },
    gotchas: ['Never promise a fix date you have not confirmed.', 'Redact keys, tokens and health data before escalating.'],
  },
]
