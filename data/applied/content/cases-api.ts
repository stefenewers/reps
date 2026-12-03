import type { AppliedCase, CaseFile } from '@/data/applied/types'

/**
 * API cases A01–A12 (unit P02, A01 also P01). Every company, key, patient reference and document here is synthetic.
 * Each case has a hidden `_server.py` whose answers depend on the learner's edited request (method, URL, query,
 * headers, body), a broken starting request (or an editable client), and a passing canonical answer.
 */

const md = (...lines: string[]) => lines.join('\n')
const server = (text: string): CaseFile => ({ path: '_server.py', text, editable: false, hidden: true })

/** Shared helpers for the mock servers (prepended to each `_server.py`). */
const PY_HEAD = `import json

_N = [0]


def _r(status, body, prefix, extra=None):
    _N[0] += 1
    headers = {"Content-Type": "application/json", "X-Request-Id": prefix + "_" + str(1000 + _N[0])}
    if extra:
        headers.update(extra)
    return status, headers, body


def _json_body(req):
    """(data, error_response). Requires a JSON content type and parseable JSON."""
    ctype = req["headers"].get("content-type", "")
    if "application/json" not in ctype:
        return None, (415, {"error": "unsupported_media_type", "detail": "Send Content-Type: application/json with a JSON body."})
    if not req["body"]:
        return None, (400, {"error": "invalid_json", "detail": "The request body is empty."})
    try:
        return json.loads(req["body"]), None
    except ValueError as exc:
        return None, (400, {"error": "invalid_json", "detail": "The body is not valid JSON: " + str(exc)})


def _bearer(req):
    auth = req["headers"].get("authorization", "").strip()
    if auth in ("", "Bearer"):
        return None, "missing_api_key"
    if not auth.startswith("Bearer "):
        return None, "invalid_auth_scheme"
    return auth[7:].strip(), None
`

const KESTREL_AUTH_DOC = md(
  '## Authentication',
  'Every request needs your API key in the `Authorization` header using the Bearer scheme:',
  '',
  '```',
  'Authorization: Bearer <your API key>',
  '```',
  '',
  'Keys are per environment. Test keys start with `kl_test_` and only work on the sandbox base URL; live keys start with `kl_live_` and only work on production. Never put a key in the URL: requests with `api_key` in the query string are rejected with 400.',
  '',
  '| Status | `error` | Meaning |',
  '|---|---|---|',
  '| 401 | `missing_api_key` | No key in the Authorization header |',
  '| 401 | `invalid_auth_scheme` | The header is not `Bearer <key>` |',
  '| 401 | `invalid_api_key` | The key is not recognised in this environment |',
  '| 403 | `forbidden` | The key is valid but may not access this resource |'
)

// ── A01 Missing API key ─────────────────────────────────────────────────────

const A01_KEY = 'kl_test_4f9a2c71e8b3d605'

const a01: AppliedCase = {
  id: 'a01-missing-key',
  code: 'A01',
  unitIds: ['p02', 'p01'],
  title: 'Every call returns 401 after a deploy',
  kind: 'api',
  difficulty: 1,
  minutes: 15,
  customerReport: md(
    'Subject: URGENT all results calls failing with 401',
    '',
    'Hi Kestrel team,',
    '',
    `Since our deploy this morning (about 08:30 UTC) every call our staging app makes to the results endpoint returns 401. Nothing changed on our side apart from tidying up config. Our key hasn't changed, it's ${A01_KEY}. Can you check it is still active? Our QA team is blocked.`,
    '',
    'Thanks, Priya (integration engineer, Harbor Family Clinic)'
  ),
  expectedBehavior: '`GET /v1/results?patient_ref=pt_test_001` on the sandbox returns 200 with that test patient’s results.',
  docs: md(
    '# Kestrel Labs API (synthetic) — Results',
    '',
    'Base URL (sandbox): the playground sends requests to the sandbox for you; use paths like `/v1/results`.',
    '',
    KESTREL_AUTH_DOC,
    '',
    '## List results',
    '`GET /v1/results?patient_ref=<ref>` returns `{"data": [...], "has_more": false, "next_cursor": null}`. Sandbox test patients: `pt_test_001`, `pt_test_002`.'
  ),
  evidence: [
    {
      id: 'req-1',
      label: 'API request log for this key (support console, last 3 of 212)',
      kind: 'request',
      text: md(
        '2026-12-03T08:41:07Z  GET /v1/results?patient_ref=pt_test_001  auth_header="Bearer "  → 401 missing_api_key  req_a01_7c11',
        '2026-12-03T08:41:09Z  GET /v1/results?patient_ref=pt_test_002  auth_header="Bearer "  → 401 missing_api_key  req_a01_7c12',
        '2026-12-03T08:44:30Z  GET /v1/results?patient_ref=pt_test_001  auth_header="Bearer "  → 401 missing_api_key  req_a01_7c19',
        '',
        'Last successful call for this key: 2026-12-03T08:12:55Z  GET /v1/results?patient_ref=pt_test_001 → 200'
      )
    },
    {
      id: 'cfg-1',
      label: 'Customer’s config diff (pasted in a follow-up email)',
      kind: 'config',
      text: md(
        '--- staging.env (before)',
        '+++ staging.env (after, deployed 08:30 UTC)',
        '-KESTREL_API_KEY=kl_test_••••••••d605',
        '+KESTREL_KEY=kl_test_••••••••d605',
        '',
        '# client code (unchanged):',
        'api_key = os.environ.get("KESTREL_API_KEY", "")',
        'headers = {"Authorization": f"Bearer {api_key}"}'
      )
    },
    {
      id: 'doc-1',
      label: 'Docs: authentication errors',
      kind: 'doc',
      text: '401 `missing_api_key`: no key in the Authorization header. 401 `invalid_api_key`: the key is not recognised in this environment.'
    },
    {
      id: 'note-1',
      label: 'Key status (support console)',
      kind: 'note',
      text: 'Key kl_test_••••d605: active, test mode, team tm_harbor, created 2026-10-14, never rotated.'
    }
  ],
  files: [
    server(`${PY_HEAD}
KEY = "${A01_KEY}"
RESULTS = {
    "pt_test_001": [
        {"id": "res_test_5501", "patient_ref": "pt_test_001", "panel": "lipid", "status": "final", "collected_at": "2026-11-28T08:15:00Z"},
        {"id": "res_test_5502", "patient_ref": "pt_test_001", "panel": "hba1c", "status": "partial", "collected_at": "2026-12-01T09:40:00Z"},
    ],
    "pt_test_002": [
        {"id": "res_test_5610", "patient_ref": "pt_test_002", "panel": "thyroid", "status": "final", "collected_at": "2026-11-30T07:55:00Z"},
    ],
}


def handle(req):
    if req["path"].rstrip("/") != "/v1/results":
        return _r(404, {"error": "not_found", "detail": "No route " + req["method"] + " " + req["path"]}, "req_a01")
    if req["method"] != "GET":
        return _r(405, {"error": "method_not_allowed", "detail": "Use GET for /v1/results."}, "req_a01")
    if "api_key" in req["query"] or "key" in req["query"]:
        return _r(400, {"error": "key_in_url", "detail": "API keys are not accepted in the URL. Send the key in the Authorization header."}, "req_a01")
    key, err = _bearer(req)
    if err == "missing_api_key":
        return _r(401, {"error": "missing_api_key", "detail": "No API key was provided."}, "req_a01")
    if err:
        return _r(401, {"error": err, "detail": "Use the Bearer scheme: Authorization: Bearer <key>."}, "req_a01")
    if key != KEY:
        return _r(401, {"error": "invalid_api_key", "detail": "The API key is not recognised in this environment."}, "req_a01")
    ref = req["query"].get("patient_ref")
    if not ref:
        return _r(400, {"error": "missing_parameter", "detail": "patient_ref is required."}, "req_a01")
    if ref not in RESULTS:
        return _r(404, {"error": "not_found", "detail": "No patient " + ref + " in this environment."}, "req_a01")
    return _r(200, {"data": RESULTS[ref], "has_more": False, "next_cursor": None}, "req_a01")
`)
  ],
  api: {
    start: { method: 'GET', path: '/v1/results', query: { patient_ref: 'pt_test_001' }, headers: { Accept: 'application/json', Authorization: 'Bearer ' } }
  },
  deliverables: [
    'A corrected request that returns 200 (key in the Authorization header, not the URL).',
    'The root cause in one or two sentences, citing evidence ids.',
    'A reply to Priya that does not repeat her key and tells her what to change on her side.'
  ],
  hints: [
    'Send the starting request. What does `error` say: missing, invalid, or forbidden?',
    'Compare the header in req-1 with the header the docs ask for. What is after "Bearer"?',
    'cfg-1 shows the config before and after the deploy. Which name does the code read?',
    'Use the key from the ticket in the playground to prove the key itself is fine, but never write it back to the customer.'
  ],
  checks: [
    { name: 'the request succeeds', call: "api_send(REQUEST)['status']", expected: '200' },
    { name: 'returns pt_test_001 results', check: "import json\nr = api_send(REQUEST)\nassert [x['patient_ref'] for x in json.loads(r['body'])['data']] == ['pt_test_001', 'pt_test_001'], 'not the right patient'" },
    { name: 'key sent in a header, not the URL', check: "assert not any('key' in k.lower() for k in REQUEST['query']), 'keep the key out of the query string'" }
  ],
  diagnosis: {
    question: 'Why does every call return 401?',
    options: [
      'The key was revoked or expired on Kestrel’s side.',
      'The deploy renamed the environment variable, so the client reads an empty value and sends "Bearer " with no key.',
      'The key belongs to another team (a permissions problem).',
      'The results service is down.'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'cfg-1', 'note-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: [
      'Names authentication (401 `missing_api_key`), not authorization or an outage.',
      'Pinpoints the renamed variable: code reads `KESTREL_API_KEY`, config now sets `KESTREL_KEY`.'
    ],
    evidence: [
      'Cites req-1: the header was literally "Bearer " with nothing after it, starting after the 08:30 deploy.',
      'Cites note-1: the key is active and never rotated, which rules out revocation.',
      'Cites cfg-1 for the before/after config.'
    ],
    resolution: [
      'Customer renames the variable back (or the code reads the new name) and redeploys.',
      'Optionally: make the client fail loudly at startup if the key is empty instead of sending an empty header.'
    ],
    verification: [
      'Reproduced in the playground: no key → 401 missing_api_key; same request with the key in the Bearer header → 200 with pt_test_001’s two results.',
      'Asks the customer to confirm the next call from staging returns 200 (and checks the request log shows a key present).'
    ],
    communication: [
      'Does not repeat the key; advises rotating it because it was posted in a ticket.',
      'Short, specific: what failed, why, the one-line change, how to confirm.'
    ],
    time: ['Under 15 minutes: the error code and the config diff point straight at it.']
  },
  secrets: [A01_KEY],
  solution: {
    summary:
      'Authentication failure caused by config, not by Kestrel. The 08:30 deploy renamed `KESTREL_API_KEY` to `KESTREL_KEY`, the unchanged client still reads `KESTREL_API_KEY`, gets an empty string, and sends `Authorization: Bearer ` with no key, so every call returns 401 missing_api_key. The key itself is active (note-1). Sending the key in the Bearer header returns 200.',
    request: { method: 'GET', path: '/v1/results', query: { patient_ref: 'pt_test_001' }, headers: { Accept: 'application/json', Authorization: `Bearer ${A01_KEY}` } },
    customerUpdate: md(
      'Hi Priya,',
      '',
      'Thanks for the detail, it made this quick. Your key is active and has not changed. Since 08:41 UTC your staging requests have arrived with an empty Authorization header ("Bearer " with no key), which is why we return 401 missing_api_key.',
      '',
      'The cause is the config change in this morning’s deploy: the variable was renamed from KESTREL_API_KEY to KESTREL_KEY, but your client still reads KESTREL_API_KEY, so it gets an empty value. Renaming it back (or updating the code to read the new name) and redeploying will fix it. I sent the same request with your key in the header from our side and it returned your test patient’s results as expected.',
      '',
      'Because the key was included in your email, we recommend rotating it in the dashboard once staging is working again, and keeping keys out of tickets in future.',
      '',
      'Once you have redeployed, could you reply with the time of your next call? I will confirm on our side that it succeeded.'
    )
  },
  repair: { lessonIds: ['ap-p02-reproduce', 'ap-p01-http'], repIds: ['ap-p02-build-request', 'ap-p01-header-get'] },
  tags: ['auth', '401', 'secrets']
}

// ── A02 Tenant mismatch ─────────────────────────────────────────────────────

const A02_KEY = 'kl_test_9d2e61b0a4c7f318'

const a02: AppliedCase = {
  id: 'a02-tenant-mismatch',
  code: 'A02',
  unitIds: ['p02'],
  title: '403 on patients even though the key works',
  kind: 'api',
  difficulty: 2,
  minutes: 15,
  customerReport: md(
    'Subject: 403 Forbidden on patients endpoint',
    '',
    'Our key definitely works (GET /v1/me returns fine), but listing patients for our team gives 403 Forbidden. We followed the quickstart exactly. Can you give our key access to team tm_demo123, or turn off the team check for us while we build? We go live Monday.',
    '',
    'Marco, Lakeside Physio'
  ),
  expectedBehavior: 'Listing patients for the customer’s own team returns 200 with their test patients.',
  docs: md(
    '# Kestrel Labs API (synthetic) — Teams and patients',
    '',
    KESTREL_AUTH_DOC,
    '',
    '## Who am I?',
    '`GET /v1/me` returns the team and mode of the key you are using: `{"team_id": "tm_...", "mode": "test"}`.',
    '',
    '## List patients',
    '`GET /v1/teams/{team_id}/patients` lists patients for a team your key belongs to. A key can only read its own team; any other team id returns 403 `forbidden`.',
    '',
    '## Quickstart (excerpt)',
    '```bash',
    'curl https://api.sandbox.kestrel.example/v1/teams/tm_demo123/patients \\',
    '  -H "Authorization: Bearer $KESTREL_API_KEY"',
    '```',
    '_Replace `tm_demo123` with your own team id from `GET /v1/me` or the dashboard._'
  ),
  evidence: [
    {
      id: 'req-1',
      label: 'Request log for this key (support console)',
      kind: 'request',
      text: md(
        '2026-12-02T16:02:11Z  GET /v1/me                         → 200  req_a02_3301',
        '2026-12-02T16:02:40Z  GET /v1/teams/tm_demo123/patients  → 403 forbidden  req_a02_3302',
        '2026-12-02T16:05:02Z  GET /v1/teams/tm_demo123/patients  → 403 forbidden  req_a02_3307'
      )
    },
    {
      id: 'cfg-1',
      label: 'Customer’s settings file (from their repo, shared on request)',
      kind: 'config',
      text: md('KESTREL_BASE_URL = "https://api.sandbox.kestrel.example"', 'TEAM_ID = "tm_demo123"   # from quickstart', 'KESTREL_API_KEY = os.environ["KESTREL_API_KEY"]')
    },
    {
      id: 'doc-1',
      label: 'Docs: quickstart note',
      kind: 'doc',
      text: '“Replace tm_demo123 with your own team id from GET /v1/me or the dashboard.” tm_demo123 is the documentation example team and belongs to Kestrel.'
    },
    {
      id: 'note-1',
      label: 'Internal: support tooling policy',
      kind: 'note',
      text: 'Support staff cannot and must not grant a customer key access to another team or disable team scoping. Team boundaries protect patient data.'
    }
  ],
  files: [
    server(`${PY_HEAD}
KEYS = {"${A02_KEY}": "tm_7hx2lake"}
TEAMS = {
    "tm_7hx2lake": [
        {"id": "pt_test_lk01", "display_name": "Test Patient A", "created_at": "2026-11-20T10:00:00Z"},
        {"id": "pt_test_lk02", "display_name": "Test Patient B", "created_at": "2026-11-21T11:30:00Z"},
    ],
    "tm_demo123": [{"id": "pt_demo_0001", "display_name": "Demo Patient", "created_at": "2026-01-01T00:00:00Z"}],
}


def handle(req):
    key, err = _bearer(req)
    if err:
        return _r(401, {"error": err, "detail": "Send Authorization: Bearer <key>."}, "req_a02")
    team = KEYS.get(key)
    if team is None:
        return _r(401, {"error": "invalid_api_key", "detail": "The API key is not recognised in this environment."}, "req_a02")
    if req["method"] != "GET":
        return _r(405, {"error": "method_not_allowed", "detail": "Only GET is supported here."}, "req_a02")
    path = req["path"].rstrip("/")
    if path == "/v1/me":
        return _r(200, {"team_id": team, "mode": "test", "key_prefix": "kl_test_"}, "req_a02")
    parts = path.split("/")
    if len(parts) == 5 and parts[1] == "v1" and parts[2] == "teams" and parts[4] == "patients":
        if parts[3] != team:
            return _r(403, {"error": "forbidden", "detail": "This API key does not have access to team " + parts[3] + "."}, "req_a02")
        return _r(200, {"data": TEAMS[team], "has_more": False, "next_cursor": None}, "req_a02")
    return _r(404, {"error": "not_found", "detail": "No route GET " + req["path"]}, "req_a02")
`)
  ],
  api: {
    start: { method: 'GET', path: '/v1/teams/tm_demo123/patients', headers: { Authorization: `Bearer ${A02_KEY}` } }
  },
  deliverables: [
    'The request that lists the customer’s own patients (200).',
    'Authentication vs authorization in one sentence for this case.',
    'A reply that declines the bypass, explains why, and gives the exact change.'
  ],
  hints: [
    'Is it 401 or 403? What does that tell you about the key?',
    'Which team does this key belong to? The docs list an endpoint that tells you.',
    'Where did tm_demo123 come from (cfg-1, doc-1)?'
  ],
  checks: [
    { name: 'lists patients successfully', call: "api_send(REQUEST)['status']", expected: '200' },
    { name: 'for the customer’s own team', check: "assert '/teams/tm_7hx2lake/' in REQUEST['path'] + '/', 'use the team id that GET /v1/me returns'" }
  ],
  diagnosis: {
    question: 'What is the cause of the 403?',
    options: [
      'The key is invalid (authentication).',
      'The key is valid, but the request asks for the documentation example team tm_demo123 instead of the customer’s own team (authorization).',
      'The patients endpoint is down.',
      'The customer needs a paid plan to list patients.'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'cfg-1', 'doc-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Authentication works (GET /v1/me → 200); authorization fails because tm_demo123 is not their team.', 'Identifies tm_demo123 as the quickstart placeholder.'],
    evidence: ['Cites req-1 (200 on /v1/me, 403 on the team path) and cfg-1 (TEAM_ID copied from the quickstart).', 'Uses GET /v1/me to find the real team id rather than guessing.'],
    resolution: ['Customer sets TEAM_ID to their own team (tm_7hx2lake) and retries.', 'Declines to grant cross-team access or disable scoping (note-1), with the reason.'],
    verification: ['Reproduced 403 for tm_demo123 and 200 for tm_7hx2lake with the same key.'],
    communication: ['Explains 401 vs 403 in plain words.', 'Does not repeat the key; gives the exact value to change and the endpoint to confirm it.'],
    time: ['About 10 minutes: one investigative call (/v1/me) settles it.']
  },
  secrets: [A02_KEY],
  solution: {
    summary:
      'Authorization, not authentication. The key is valid (GET /v1/me → 200) and belongs to team tm_7hx2lake. The customer’s config uses tm_demo123, the quickstart’s example team, so every patients call is 403 forbidden. Using their own team id returns 200. Granting access to the example team or turning off team scoping would be a bypass and is not an option.',
    request: { method: 'GET', path: '/v1/teams/tm_7hx2lake/patients', headers: { Authorization: `Bearer ${A02_KEY}` } },
    customerUpdate: md(
      'Hi Marco,',
      '',
      'Good news: your key is working (that is why /v1/me succeeds). The 403 is a permissions check, and it is doing its job: tm_demo123 is the example team id from our quickstart, and each key can only read its own team’s patients.',
      '',
      'Your team id is tm_7hx2lake (GET /v1/me returns it too). Set TEAM_ID to that value and the patients call will return 200; I confirmed this from our side with the same request. We cannot give a key access to another team or switch the team check off, because it is what keeps one organisation’s patient data separate from another’s.',
      '',
      'If you were expecting to manage more than one team, tell me and I will explain how multi-team accounts work before your Monday launch.'
    )
  },
  repair: { lessonIds: ['ap-p02-reproduce', 'ap-p02-errors'], repIds: ['ap-p02-401-403'] },
  tags: ['auth', '403', 'tenant']
}

// ── A03 Invalid order 422 ───────────────────────────────────────────────────

const A03_KEY = 'tw_test_b6c0e3f9a1d24875'

const a03: AppliedCase = {
  id: 'a03-invalid-order',
  code: 'A03',
  unitIds: ['p02'],
  title: 'Create order rejected with 422',
  kind: 'api',
  difficulty: 2,
  minutes: 20,
  customerReport: md(
    'Subject: Order API rejects valid orders',
    '',
    'We’re moving our store to the Tidewater Orders API. Creating an order gives 422 Unprocessable Entity even though every value is correct: product SKU-2231, 2 units, must ship by December 9, address in Portsmouth, UK. Request attached (see the request log). Please fix the API!',
    '',
    'Sam, Harbourside Supplies'
  ),
  expectedBehavior: '`POST /v1/orders` with the documented fields creates the order (201) for SKU-2231 × 2, ship by 2026-12-09, to the Portsmouth address.',
  docs: md(
    '# Tidewater Orders API (synthetic)',
    '',
    'Auth: `X-Api-Key: <key>` header. Send JSON with `Content-Type: application/json`.',
    '',
    '## Create an order — `POST /v1/orders`',
    '',
    '| Field | Type | Rules |',
    '|---|---|---|',
    '| `sku` | string | Required. Your product SKU, e.g. `SKU-2231`. |',
    '| `quantity` | integer | Required. 1–100. A JSON number, not a string. |',
    '| `ship_by` | string | Optional. ISO date `YYYY-MM-DD`. |',
    '| `shipping_address.line1` | string | Required. |',
    '| `shipping_address.city` | string | Required. |',
    '| `shipping_address.postcode` | string | Required. |',
    '| `shipping_address.country` | string | Required. ISO 3166-1 alpha-2 code, e.g. `GB`, `US`, `IE`. |',
    '',
    'Unknown fields are rejected. A 422 lists every field error at once: `{"error": "validation_failed", "errors": [{"field": ..., "message": ...}]}`. A 400 means the body is not valid JSON.'
  ),
  evidence: [
    {
      id: 'req-1',
      label: 'Customer’s request (from their HTTP client log)',
      kind: 'request',
      text: md(
        'POST /v1/orders',
        'X-Api-Key: tw_test_••••••••4875',
        'Content-Type: application/json',
        '',
        '{"product_id": "SKU-2231", "quantity": "2", "ship_by": "12/09/2026",',
        ' "shipping_address": {"line1": "14 Harbour Road", "city": "Portsmouth", "postcode": "PO1 3AX", "country": "UK"}}'
      )
    },
    {
      id: 'resp-1',
      label: 'Response the customer received',
      kind: 'response',
      text: md(
        'HTTP/1.1 422 Unprocessable Entity   X-Request-Id: req_a03_5512',
        '{"error": "validation_failed", "errors": [',
        '  {"field": "product_id", "message": "unknown field"},',
        '  {"field": "sku", "message": "required"},',
        '  {"field": "quantity", "message": "must be an integer between 1 and 100"},',
        '  {"field": "ship_by", "message": "must be a date in YYYY-MM-DD format"},',
        '  {"field": "shipping_address.country", "message": "must be an ISO 3166-1 alpha-2 code such as GB"}]}'
      )
    },
    { id: 'email-1', label: 'Customer follow-up', kind: 'email', text: 'Our old system used product_id and accepted "UK". The order needs to ship by 9 December this year (2026).' }
  ],
  files: [
    server(`${PY_HEAD}
import re

KEY = "${A03_KEY}"
COUNTRIES = {"GB", "US", "IE", "FR", "DE", "NL", "CA"}
ALLOWED = {"sku", "quantity", "ship_by", "shipping_address", "note"}
ADDR = ("line1", "city", "postcode", "country")


def _validate(d):
    errs = []
    if not isinstance(d, dict):
        return [{"field": "(body)", "message": "must be a JSON object"}]
    for k in d:
        if k not in ALLOWED:
            errs.append({"field": k, "message": "unknown field"})
    if not isinstance(d.get("sku"), str) or not d.get("sku"):
        errs.append({"field": "sku", "message": "required"})
    q = d.get("quantity")
    if isinstance(q, bool) or not isinstance(q, int) or not 1 <= q <= 100:
        errs.append({"field": "quantity", "message": "must be an integer between 1 and 100"})
    if "ship_by" in d and not (isinstance(d["ship_by"], str) and re.fullmatch("[0-9]{4}-[0-9]{2}-[0-9]{2}", d["ship_by"])):
        errs.append({"field": "ship_by", "message": "must be a date in YYYY-MM-DD format"})
    a = d.get("shipping_address")
    if not isinstance(a, dict):
        errs.append({"field": "shipping_address", "message": "required"})
    else:
        for f in ADDR:
            if not isinstance(a.get(f), str) or not a.get(f):
                errs.append({"field": "shipping_address." + f, "message": "required"})
        c = a.get("country")
        if isinstance(c, str) and c and c not in COUNTRIES:
            errs.append({"field": "shipping_address.country", "message": "must be an ISO 3166-1 alpha-2 code such as GB"})
    return errs


def handle(req):
    if req["path"].rstrip("/") != "/v1/orders":
        return _r(404, {"error": "not_found", "detail": "No route " + req["path"]}, "req_a03")
    if req["method"] != "POST":
        return _r(405, {"error": "method_not_allowed", "detail": "Use POST to create an order."}, "req_a03")
    key = req["headers"].get("x-api-key", "").strip()
    if not key:
        return _r(401, {"error": "missing_api_key", "detail": "Send X-Api-Key."}, "req_a03")
    if key != KEY:
        return _r(401, {"error": "invalid_api_key", "detail": "The API key is not recognised."}, "req_a03")
    d, bad = _json_body(req)
    if bad:
        return _r(bad[0], bad[1], "req_a03")
    errs = _validate(d)
    if errs:
        return _r(422, {"error": "validation_failed", "errors": errs}, "req_a03")
    order = {"id": "ord_t_88213", "status": "created", "sku": d["sku"], "quantity": d["quantity"], "ship_by": d.get("ship_by"), "shipping_address": d["shipping_address"]}
    return _r(201, order, "req_a03")
`)
  ],
  api: {
    start: {
      method: 'POST',
      path: '/v1/orders',
      headers: { 'X-Api-Key': A03_KEY, 'Content-Type': 'application/json' },
      body: md(
        '{',
        '  "product_id": "SKU-2231",',
        '  "quantity": "2",',
        '  "ship_by": "12/09/2026",',
        '  "shipping_address": {"line1": "14 Harbour Road", "city": "Portsmouth", "postcode": "PO1 3AX", "country": "UK"}',
        '}'
      )
    }
  },
  deliverables: ['A corrected request that returns 201.', 'Each field error explained in plain words.', 'A customer reply that shows the corrected body and why each change is needed.'],
  hints: [
    'Read every entry in `errors`, not just the first.',
    'Compare each field with the docs table: name, type, format.',
    '"2" and 2 are different in JSON. Which date did the customer mean (email-1)?'
  ],
  checks: [
    { name: 'order created', call: "api_send(REQUEST)['status']", expected: '201' },
    {
      name: 'the order the customer asked for',
      check:
        "import json\no = json.loads(api_send(REQUEST)['body'])\nassert o['sku'] == 'SKU-2231' and o['quantity'] == 2, 'same product and quantity'\nassert o['ship_by'] == '2026-12-09', 'ship by 9 December 2026 (email-1)'\nassert o['shipping_address']['country'] == 'GB' and o['shipping_address']['city'] == 'Portsmouth', 'same address, ISO country'"
    }
  ],
  diagnosis: {
    question: 'Why is the order rejected?',
    options: [
      'The API key is wrong.',
      'The body is valid JSON but four fields break the documented rules: product_id instead of sku, quantity as a string, ship_by not ISO, country "UK" instead of "GB".',
      'The body is not valid JSON.',
      'The orders service is failing; it should be escalated.'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'resp-1', 'email-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['422 means parsed but invalid: not auth, not JSON syntax, not an outage.', 'Lists all four field problems.'],
    evidence: ['Maps each entry of resp-1 to a field in req-1 and a row of the docs table.', 'Uses email-1 to settle the date: 9 December 2026 → 2026-12-09.'],
    resolution: ['Body uses sku, quantity 2 (number), ship_by "2026-12-09", country "GB".', 'Explains why 12/09/2026 is ambiguous and ISO dates avoid it.'],
    verification: ['Sent the corrected body: 201 with the same SKU, quantity, date and address.'],
    communication: ['Does not blame the customer; explains that the old system’s names differ.', 'Gives the full corrected JSON they can paste.'],
    time: ['15–20 minutes.']
  },
  secrets: [A03_KEY],
  solution: {
    summary:
      'Validation (422), not a bug. The body parsed, but four fields break the documented contract: `product_id` should be `sku`; `quantity` is the string "2" instead of the number 2; `ship_by` must be ISO `2026-12-09` (the customer confirmed 9 December); and `country` must be the ISO code `GB`, not "UK". Fixing all four returns 201.',
    request: {
      method: 'POST',
      path: '/v1/orders',
      headers: { 'X-Api-Key': A03_KEY, 'Content-Type': 'application/json' },
      body: '{"sku": "SKU-2231", "quantity": 2, "ship_by": "2026-12-09", "shipping_address": {"line1": "14 Harbour Road", "city": "Portsmouth", "postcode": "PO1 3AX", "country": "GB"}}'
    },
    customerUpdate: md(
      'Hi Sam,',
      '',
      'The API is reading your request correctly; it is rejecting four values that follow your old system’s format rather than ours. The 422 response lists them:',
      '',
      '1. `product_id` → rename to `sku`.',
      '2. `"quantity": "2"` → send the number `2` (no quotes).',
      '3. `"ship_by": "12/09/2026"` → use `"2026-12-09"`. We use YYYY-MM-DD so 12/09 cannot be read as 12 September.',
      '4. `"country": "UK"` → use the ISO code `"GB"`.',
      '',
      'Corrected body (I created a test order with it and got 201):',
      '',
      '```json',
      '{"sku": "SKU-2231", "quantity": 2, "ship_by": "2026-12-09",',
      ' "shipping_address": {"line1": "14 Harbour Road", "city": "Portsmouth", "postcode": "PO1 3AX", "country": "GB"}}',
      '```',
      '',
      'Your integration should show the `errors` list from a 422 to whoever submits the order, so a bad value is easy to spot next time.'
    )
  },
  repair: { lessonIds: ['ap-p02-errors', 'ap-p01-http'], repIds: ['ap-p02-safe-field', 'ap-p01-json-types'] },
  tags: ['422', 'validation']
}

// ── A04 Missing second page ─────────────────────────────────────────────────

const A04_KEY = 'wp_test_31e8c5a7f0b94d26'

const a04Client = `import http_client

PAGE_SIZE = 10


def fetch_all_shipments(api_key, status=None):
    """Every shipment for this account (optionally filtered by status), oldest first, each exactly once."""
    params = {"limit": str(PAGE_SIZE)}
    if status:
        params["status"] = status
    shipments = []
    while True:
        resp = http_client.get("/v1/shipments", params=params, headers={"Authorization": "Bearer " + api_key})
        body = resp.json()
        shipments.extend(body["data"])
        if not body.get("next"):
            break
        params["cursor"] = body["next"]
    return shipments
`

const a04Solution = `import http_client

PAGE_SIZE = 10
MAX_PAGES = 1000


def fetch_all_shipments(api_key, status=None):
    """Every shipment for this account (optionally filtered by status), oldest first, each exactly once."""
    params = {"limit": str(PAGE_SIZE)}
    if status:
        params["status"] = status
    shipments, seen = [], set()
    for _ in range(MAX_PAGES):
        resp = http_client.get("/v1/shipments", params=params, headers={"Authorization": "Bearer " + api_key})
        if resp.status_code != 200:
            raise RuntimeError("shipments request failed: " + str(resp.status_code) + " " + resp.text)
        body = resp.json()
        for s in body["data"]:
            if s["id"] not in seen:
                seen.add(s["id"])
                shipments.append(s)
        if not body.get("has_more") or not body.get("next_cursor"):
            break
        params["cursor"] = body["next_cursor"]
    return shipments
`

const a04: AppliedCase = {
  id: 'a04-missing-second-page',
  code: 'A04',
  unitIds: ['p02'],
  title: 'Nightly sync only ever imports 10 shipments',
  kind: 'api',
  difficulty: 3,
  minutes: 25,
  customerReport: md(
    'Subject: shipments missing from our sync',
    '',
    'Our nightly job imports shipments from the Waypoint API into our warehouse system. The dashboard says we have 23 shipments, but the job always reports "synced 10". The missing ones are always the newest. Is the API capping us? Our client code is attached (client.py).',
    '',
    'Dana, Northgate Outfitters'
  ),
  expectedBehavior: '`fetch_all_shipments(key)` returns all 23 shipments, oldest first, each exactly once; with a `status` filter, all matching shipments.',
  docs: md(
    '# Waypoint Shipping API (synthetic) — List shipments',
    '',
    '`GET /v1/shipments` with `Authorization: Bearer <key>`.',
    '',
    '| Query | Meaning |',
    '|---|---|',
    '| `limit` | 1–100, default 10 |',
    '| `status` | optional filter: `label_created`, `in_transit`, `delivered` |',
    '| `cursor` | the `next_cursor` from the previous page |',
    '',
    'Response:',
    '```json',
    '{"data": [{"id": "shp_...", "status": "...", "created_at": "..."}], "has_more": true, "next_cursor": "cur_..."}',
    '```',
    'Results are oldest first. Keep `limit` and `status` the same on every page; a cursor from a different filter is rejected with 400. When `has_more` is false, `next_cursor` is null.'
  ),
  evidence: [
    {
      id: 'log-1',
      label: 'Customer job log (last three nights)',
      kind: 'log',
      text: md('2026-12-01T02:00:04Z sync start', '2026-12-01T02:00:05Z synced 10 shipments', '2026-12-02T02:00:03Z synced 10 shipments', '2026-12-03T02:00:04Z synced 10 shipments')
    },
    {
      id: 'req-1',
      label: 'API request log for this key, 2026-12-03',
      kind: 'request',
      text: md('02:00:04Z  GET /v1/shipments?limit=10  → 200  (10 items, has_more=true, next_cursor=cur_10_all)', '(no further requests)')
    },
    {
      id: 'resp-1',
      label: 'First page response (trimmed)',
      kind: 'response',
      text: '{"data": [{"id": "shp_0001", ...}, ... {"id": "shp_0010", ...}], "has_more": true, "next_cursor": "cur_10_all"}'
    },
    { id: 'data-1', label: 'Account summary (support console)', kind: 'data', text: 'Account Northgate Outfitters: 23 shipments (shp_0001–shp_0023); 9 in_transit.' }
  ],
  files: [
    { path: 'client.py', text: a04Client, editable: true },
    server(`${PY_HEAD}
ACCOUNTS = {
    "${A04_KEY}": ["shp_%04d" % i for i in range(1, 24)],
    "wp_test_hidden_ops": ["shp_h%03d" % i for i in range(1, 38)],
}
STATUSES = ["label_created", "in_transit", "delivered"]
COUNT = [0]


def _ship(sid, i):
    return {"id": sid, "status": STATUSES[(i * 7) % 3], "created_at": "2026-11-%02dT10:00:00Z" % (1 + i % 28)}


def handle(req):
    COUNT[0] += 1
    if COUNT[0] > 300:
        return _r(400, {"error": "sandbox_safety_stop", "detail": "Too many requests in one run (is a loop not ending?)."}, "req_a04")
    if req["method"] != "GET" or req["path"].rstrip("/") != "/v1/shipments":
        return _r(404, {"error": "not_found", "detail": "No route " + req["method"] + " " + req["path"]}, "req_a04")
    key, err = _bearer(req)
    if err or key not in ACCOUNTS:
        return _r(401, {"error": err or "invalid_api_key", "detail": "Send Authorization: Bearer <key>."}, "req_a04")
    q = req["query"]
    try:
        limit = int(q.get("limit", "10"))
    except ValueError:
        return _r(400, {"error": "invalid_parameter", "detail": "limit must be a number"}, "req_a04")
    if not 1 <= limit <= 100:
        return _r(400, {"error": "invalid_parameter", "detail": "limit must be 1-100"}, "req_a04")
    status = q.get("status")
    items = [_ship(s, i) for i, s in enumerate(ACCOUNTS[key])]
    if status:
        items = [s for s in items if s["status"] == status]
    start = 0
    if "cursor" in q:
        parts = q["cursor"].split("_", 2)
        if len(parts) != 3 or parts[0] != "cur" or not parts[1].isdigit() or parts[2] != (status or "all"):
            return _r(400, {"error": "invalid_cursor", "detail": "Cursor does not match this query (keep limit and status the same)."}, "req_a04")
        start = int(parts[1])
    page = items[start:start + limit]
    more = start + limit < len(items)
    nxt = "cur_" + str(start + limit) + "_" + (status or "all") if more else None
    return _r(200, {"data": page, "has_more": more, "next_cursor": nxt}, "req_a04")
`)
  ],
  api: { start: { method: 'GET', path: '/v1/shipments', query: { limit: '10' }, headers: { Authorization: `Bearer ${A04_KEY}` } } },
  deliverables: [
    'A fixed `client.py`: all pages, no duplicates, stops when there are no more pages.',
    'The root cause, citing the evidence.',
    'A reply to Dana: what was wrong, what changed, how to confirm (and that past nights missed shipments).'
  ],
  hints: [
    'In the playground, send the first page. Which field holds the pointer to the next page?',
    'Which field does the loop read? What does `.get()` return for a key that is not there?',
    'Stop on `has_more` false (or no cursor) and guard against a server that never stops.'
  ],
  checks: [
    {
      name: 'all 23 shipments, in order, once each',
      check: `import client
got = [s['id'] for s in client.fetch_all_shipments('${A04_KEY}')]
assert len(got) == 23, f'expected 23 shipments, got {len(got)}'
assert got == ['shp_%04d' % i for i in range(1, 24)], 'wrong order or duplicates'`
    },
    {
      name: 'each page requested once',
      check: `import client, http_client
before = len(http_client.LOG)
client.fetch_all_shipments('${A04_KEY}')
assert len(http_client.LOG) - before == 3, f'23 shipments at 10 per page is 3 requests, made {len(http_client.LOG) - before}'`
    },
    {
      name: 'hidden: a filtered list on a larger account',
      hidden: true,
      check: `import client
got = [s['id'] for s in client.fetch_all_shipments('wp_test_hidden_ops', status='in_transit')]
want = ['shp_h%03d' % (i + 1) for i in range(37) if (i * 7) % 3 == 1]
assert got == want, f'expected {len(want)} in_transit shipments, got {len(got)}'`
    }
  ],
  diagnosis: {
    question: 'Why does the sync stop at 10?',
    options: [
      'The API caps each account at 10 shipments per day.',
      'The client reads a field named `next`, which does not exist; the API sends `next_cursor`, so the loop stops after the first page.',
      'The limit parameter is too low; raising it to 100 is the fix.',
      'The newest shipments are not created yet when the job runs.'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'resp-1', 'data-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Loop reads `next` instead of `next_cursor`, so `.get` returns None and the loop ends after page 1.', 'Rules out an API cap: has_more=true on the first page.'],
    evidence: ['req-1: only one request per night, and has_more=true.', 'data-1: 23 shipments exist; 23 at 10/page is 3 pages.'],
    resolution: ['Read `next_cursor`; stop on `has_more` false; keep limit/status the same across pages.', 'De-duplicate by id and bound the loop (a maximum page count).', 'Raising `limit` alone is not a fix: it hides the bug until the account grows past 100.'],
    verification: ['Ran the checks: 23 ids in order, 3 requests, filtered list correct.', 'Suggests a backfill run to import the shipments missed on previous nights.'],
    communication: ['Explains in one sentence why "always the newest" (oldest-first pages).', 'Gives the corrected loop and a backfill step.'],
    time: ['20–25 minutes.']
  },
  secrets: [A04_KEY],
  solution: {
    summary:
      'Client bug, not an API cap. The first page says has_more=true with next_cursor=cur_10_all, but the loop reads `body.get("next")`, which is None, so it stops after 10. Results are oldest first, so the newest 13 are always missing. The fix reads `next_cursor`, stops when has_more is false, keeps the same filter on every page, skips repeated ids and bounds the loop.',
    files: { 'client.py': a04Solution },
    customerUpdate: md(
      'Hi Dana,',
      '',
      'The API is not capping you. Each night your job fetches the first page of 10 shipments; that page says there are more (`has_more: true`) and gives a `next_cursor`, but your loop looks for a field called `next`, finds nothing, and stops. Because pages are oldest first, it is always the newest shipments that are missed.',
      '',
      'The fix is in `fetch_all_shipments`: read `next_cursor`, keep requesting with `cursor=<that value>` (same limit and status) until `has_more` is false. I tested the corrected loop against your account in our sandbox: it returns all 23 shipments in 3 requests, with no duplicates.',
      '',
      'After deploying, please run the sync once by hand to backfill the shipments missed on previous nights, then check the job log says "synced 23".'
    )
  },
  repair: { lessonIds: ['ap-p02-reliable-client'], repIds: ['ap-p02-follow-cursor'] },
  tags: ['pagination', 'client-code']
}

// ── A05 Rate limit ──────────────────────────────────────────────────────────

const A05_KEY = 'bc_test_5a0d7e2f9c1b6834'

const a05Client = `import http_client


class RateLimitError(Exception):
    """Raised when the API still says 429 after our retries, or asks us to wait too long."""

    def __init__(self, retry_after):
        super().__init__("rate limited; retry after " + str(retry_after) + "s")
        self.retry_after = retry_after


def fetch_report(api_key, date):
    """The daily report for date (YYYY-MM-DD) as a dict."""
    while True:
        resp = http_client.get("/v1/reports/daily", params={"date": date}, headers={"Authorization": "Bearer " + api_key})
        if resp.status_code == 429:
            continue
        return resp.json()
`

const a05Solution = `import http_client

MAX_RETRIES = 3
MAX_WAIT = 60


class RateLimitError(Exception):
    """Raised when the API still says 429 after our retries, or asks us to wait too long."""

    def __init__(self, retry_after):
        super().__init__("rate limited; retry after " + str(retry_after) + "s")
        self.retry_after = retry_after


def fetch_report(api_key, date):
    """The daily report for date (YYYY-MM-DD) as a dict."""
    retries = 0
    while True:
        resp = http_client.get("/v1/reports/daily", params={"date": date}, headers={"Authorization": "Bearer " + api_key})
        if resp.status_code == 200:
            return resp.json()
        if resp.status_code != 429:
            raise RuntimeError("report request failed: " + str(resp.status_code) + " " + resp.text)
        wait = int(resp.headers.get("Retry-After", "1"))
        if wait > MAX_WAIT or retries >= MAX_RETRIES:
            raise RateLimitError(wait)
        http_client.sleep(wait)
        retries += 1
`

const a05: AppliedCase = {
  id: 'a05-rate-limit',
  code: 'A05',
  unitIds: ['p02'],
  title: 'Report job hangs and gets the key throttled',
  kind: 'api',
  difficulty: 3,
  minutes: 30,
  customerReport: md(
    'Subject: report export hangs forever',
    '',
    'Our morning job pulls yesterday’s daily report from the Beacon API. Since we added more customers it sometimes hangs for an hour and our ops channel gets alerts about thousands of requests from our key. When it does finish the data is fine. Is your API unstable? client.py attached.',
    '',
    'Felix, Brightline Analytics'
  ),
  expectedBehavior: md(
    '`fetch_report(key, date)` returns the report. On 429 it waits `Retry-After` seconds with `http_client.sleep` and retries, at most 3 retries. If the API asks for more than 60 seconds, or is still 429 after 3 retries, it raises `RateLimitError` instead of waiting or looping. Other errors raise immediately (no retry).'
  ),
  docs: md(
    '# Beacon Analytics API (synthetic) — Rate limits',
    '',
    '`GET /v1/reports/daily?date=YYYY-MM-DD` with `Authorization: Bearer <key>`.',
    '',
    'Each key may make 10 requests per minute. Over the limit you get **429 Too Many Requests** with a `Retry-After` header in seconds. Requests sent before that time are also rejected and count against your limit.',
    '',
    'When the daily export quota is used up, `Retry-After` is the number of seconds until midnight UTC (often thousands). Clients should stop and try again tomorrow rather than wait.',
    '',
    'Invalid dates return 422 and should not be retried.'
  ),
  evidence: [
    {
      id: 'log-1',
      label: 'Beacon request log for this key, 2026-12-02 (summary)',
      kind: 'log',
      text: md(
        '07:00:00.112Z GET /v1/reports/daily?date=2026-12-01 → 429 Retry-After: 2',
        '07:00:00.118Z GET /v1/reports/daily?date=2026-12-01 → 429 Retry-After: 2',
        '07:00:00.121Z GET /v1/reports/daily?date=2026-12-01 → 429 Retry-After: 2',
        '… 4,812 more 429s within 2 seconds …',
        '07:00:02.140Z GET /v1/reports/daily?date=2026-12-01 → 429 Retry-After: 60  (abuse threshold: penalty window)'
      )
    },
    {
      id: 'log-2',
      label: 'Customer ops alert',
      kind: 'log',
      text: '07:01 ALERT outbound requests to api.beacon.example > 4000/min from report-exporter; 07:58 job still running'
    },
    { id: 'doc-1', label: 'Docs: rate limits', kind: 'doc', text: '429 includes Retry-After (seconds). Requests sent before that time are rejected and count against your limit.' }
  ],
  files: [
    { path: 'client.py', text: a05Client, editable: true },
    server(`${PY_HEAD}
import re
import http_client

KEY = "${A05_KEY}"
# For each date: the Retry-After values the server issues, in order, before it lets a request through.
PLAN = {
    "2026-12-01": [2],
    "2026-12-02": [1, 3],
    "2026-11-29": [],
    "2026-12-03": [1, 1, 1, 1, 1, 1],
    "2026-11-30": [5400],
}
STATE = {}
COUNT = [0]


def _now():
    return sum(http_client.SLEPT)


def handle(req):
    COUNT[0] += 1
    if COUNT[0] > 400:
        return _r(400, {"error": "sandbox_safety_stop", "detail": "Too many requests in one run (is a retry loop not ending?)."}, "req_a05")
    if req["method"] != "GET" or req["path"].rstrip("/") != "/v1/reports/daily":
        return _r(404, {"error": "not_found", "detail": "No route " + req["method"] + " " + req["path"]}, "req_a05")
    key, err = _bearer(req)
    if err or key != KEY:
        return _r(401, {"error": err or "invalid_api_key", "detail": "Send Authorization: Bearer <key>."}, "req_a05")
    date = req["query"].get("date", "")
    if not re.fullmatch("[0-9]{4}-[0-9]{2}-[0-9]{2}", date):
        return _r(422, {"error": "validation_failed", "errors": [{"field": "date", "message": "must be YYYY-MM-DD"}]}, "req_a05")
    st = STATE.setdefault(date, {"until": None, "plan": list(PLAN.get(date, [2]))})
    now = _now()
    if st["until"] is not None and now < st["until"]:
        wait = st["until"] - now
        return _r(429, {"error": "rate_limited", "detail": "Too many requests."}, "req_a05", {"Retry-After": str(int(wait + 0.999))})
    if st["plan"]:
        wait = st["plan"].pop(0)
        st["until"] = now + wait
        return _r(429, {"error": "rate_limited", "detail": "Too many requests."}, "req_a05", {"Retry-After": str(wait)})
    return _r(200, {"date": date, "active_users": 1284, "sessions": 5307, "exports": 12}, "req_a05")
`)
  ],
  api: { start: { method: 'GET', path: '/v1/reports/daily', query: { date: '2026-12-01' }, headers: { Authorization: `Bearer ${A05_KEY}` } } },
  deliverables: [
    'A fixed `client.py`: honours Retry-After, at most 3 retries, gives up on very long waits, no retry on other errors.',
    'Why the old loop made things worse (cite the log).',
    'A reply to Felix.'
  ],
  hints: [
    'Send the starting request. Which header tells you how long to wait?',
    'What does the old loop do between a 429 and the next request? How does it ever stop?',
    'Use `http_client.sleep(seconds)` (simulated here). Count retries. What should happen with Retry-After: 5400?'
  ],
  checks: [
    {
      name: 'waits Retry-After, then gets the report',
      check: `import client, http_client
s0, l0 = len(http_client.SLEPT), len(http_client.LOG)
r = client.fetch_report('${A05_KEY}', '2026-12-01')
assert r.get('date') == '2026-12-01', f'expected the report, got {r}'
assert http_client.SLEPT[s0:] == [2], f'should sleep exactly Retry-After (2s), slept {http_client.SLEPT[s0:]}'
assert len(http_client.LOG) - l0 == 2, f'one retry is enough, made {len(http_client.LOG) - l0} requests'`
    },
    {
      name: 'no rate limit: one request, no sleep',
      check: `import client, http_client
s0, l0 = len(http_client.SLEPT), len(http_client.LOG)
assert client.fetch_report('${A05_KEY}', '2026-11-29')['sessions'] == 5307
assert len(http_client.LOG) - l0 == 1 and http_client.SLEPT[s0:] == []`
    },
    {
      name: 'gives up after 3 retries',
      check: `import client, http_client
l0 = len(http_client.LOG)
try:
    client.fetch_report('${A05_KEY}', '2026-12-03')
    raise AssertionError('should raise RateLimitError when still limited after 3 retries')
except client.RateLimitError:
    pass
assert len(http_client.LOG) - l0 == 4, f'1 request + 3 retries = 4, made {len(http_client.LOG) - l0}'`
    },
    {
      name: 'does not wait 90 minutes',
      check: `import client, http_client
s0 = len(http_client.SLEPT)
try:
    client.fetch_report('${A05_KEY}', '2026-11-30')
    raise AssertionError('should raise RateLimitError for a huge Retry-After')
except client.RateLimitError as e:
    assert e.retry_after == 5400
assert http_client.SLEPT[s0:] == [], 'do not sleep for a quota reset'`
    },
    {
      name: 'hidden: two throttles in a row; a bad date is not retried',
      hidden: true,
      check: `import client, http_client
s0 = len(http_client.SLEPT)
assert client.fetch_report('${A05_KEY}', '2026-12-02')['date'] == '2026-12-02'
assert http_client.SLEPT[s0:] == [1, 3], http_client.SLEPT[s0:]
l0 = len(http_client.LOG)
try:
    client.fetch_report('${A05_KEY}', '01/12/2026')
    raise AssertionError('a 422 should raise')
except client.RateLimitError:
    raise AssertionError('a 422 is not a rate limit')
except AssertionError:
    raise
except Exception:
    pass
assert len(http_client.LOG) - l0 == 1, 'do not retry a 422'`
    }
  ],
  diagnosis: {
    question: 'Why does the job hang and flood the API?',
    options: [
      'Beacon’s API is unstable and drops requests.',
      'The client retries a 429 immediately in an unbounded loop, ignoring Retry-After; each early retry is rejected and counts against the limit, so it never recovers.',
      'The report is too large to download.',
      'The key is invalid.'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'doc-1', 'log-2'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Unbounded `while True` + `continue` on 429 with no sleep.', 'Each early retry is rejected and counts (doc-1), which escalates to a penalty window (log-1).'],
    evidence: ['log-1: thousands of 429s within 2 seconds, Retry-After ignored.', 'log-2: their own alert matches the timeline.'],
    resolution: ['Sleep Retry-After; cap retries (3); refuse very long waits; do not retry 4xx other than 429.', 'Optional: spread daily jobs, or request a higher limit if the volume is legitimate.'],
    verification: ['Checks pass: exactly one 2-second sleep, 4 requests max when persistently limited, no sleep on 5400.'],
    communication: ['Not "your fault": explains the limit, the loop and the fix plainly.', 'Gives what to watch for after deploying (request count, job duration).'],
    time: ['25–30 minutes.']
  },
  secrets: [A05_KEY],
  solution: {
    summary:
      'Client retry bug. On a 429 the loop immediately sends the same request again, forever, without reading Retry-After. Every early request is rejected and counts against the limit (doc-1), so thousands of requests pile up in seconds (log-1) and the key gets a longer penalty. The fix: on 429 sleep Retry-After, retry at most 3 times, give up with RateLimitError when the wait is huge (a quota reset) or retries run out, and raise immediately on other errors.',
    files: { 'client.py': a05Solution },
    customerUpdate: md(
      'Hi Felix,',
      '',
      'The API is stable; your exporter is tripping the rate limit and then making it worse. When we answer 429, we include a Retry-After header (2 seconds that morning). Your loop retries immediately instead, with no limit, so it sent about 4,800 requests in two seconds; each early request is rejected and counts against the limit, which is why it pushed the key into a 60-second penalty and ran for an hour.',
      '',
      'Changes to `fetch_report` (tested against our sandbox): wait the Retry-After time before retrying, retry at most 3 times, and stop with a clear error if we ask for a very long wait (that means the daily quota is used up). Errors such as a bad date are raised straight away, not retried.',
      '',
      'After deploying, the job should finish in seconds with at most a few requests. If your volume keeps growing, tell us your expected requests per minute and we can look at your limit.'
    )
  },
  repair: { lessonIds: ['ap-p02-reliable-client', 'ap-p02-errors'], repIds: ['ap-p02-retry-loop', 'ap-p02-backoff'] },
  tags: ['429', 'retries', 'client-code']
}

// ── A06 Accepted, not complete ──────────────────────────────────────────────

const A06_KEY = 'kl_test_70c3e9a2d5b18f46'

const a06: AppliedCase = {
  id: 'a06-accepted-not-complete',
  code: 'A06',
  unitIds: ['p02', 'p07'],
  title: 'Lab order “failed”, so they sent it three times',
  kind: 'api',
  difficulty: 2,
  minutes: 20,
  customerReport: md(
    'Subject: lab order did not go through?',
    '',
    'This morning we created a lab order for test patient pt_test_014. The API answered 202 and the results endpoint was empty, so we assumed it failed and sent it again. Still empty, so we sent it a third time. Now our coordinator sees three orders for one patient in your dashboard. Which one is real, and why is the result not there?',
    '',
    'Aisha, Oakridge Health (sandbox integration)'
  ),
  expectedBehavior: 'The learner checks the original order’s status with a GET (no new POST), finds it completed with a result, and explains 202 plus the duplicate orders.',
  docs: md(
    '# Kestrel Labs API (synthetic) — Lab orders',
    '',
    KESTREL_AUTH_DOC,
    '',
    '## Create — `POST /v1/lab-orders`',
    'Returns **202 Accepted** with `{"id": "lo_...", "status": "pending"}`. The order is processed asynchronously: kit shipped → sample received → completed. Results appear only when the order is `completed` (usually hours, not seconds).',
    '',
    '## Check — `GET /v1/lab-orders/{id}`',
    'Returns the order with `status` and `events`. When completed, it includes `result_id`. Subscribe to the `lab_order.completed` webhook instead of polling where possible.',
    '',
    '## Cancel — `POST /v1/lab-orders/{id}/cancel`',
    'Cancels a `pending` order (no kit is shipped). Completed orders cannot be cancelled (409).',
    '',
    '## Results — `GET /v1/results?order_id={id}` or `GET /v1/results/{result_id}`.'
  ),
  evidence: [
    {
      id: 'req-1',
      label: 'Request log for this key, 2026-12-03',
      kind: 'request',
      text: md(
        '09:00:02Z POST /v1/lab-orders  {"patient_ref": "pt_test_014", "panel": "metabolic"}  → 202  {"id": "lo_7Q2M", "status": "pending"}',
        '09:00:03Z GET  /v1/results?order_id=lo_7Q2M  → 200  {"data": []}',
        '09:00:10Z POST /v1/lab-orders  {"patient_ref": "pt_test_014", "panel": "metabolic"}  → 202  {"id": "lo_7Q2N", "status": "pending"}',
        '09:00:41Z POST /v1/lab-orders  {"patient_ref": "pt_test_014", "panel": "metabolic"}  → 202  {"id": "lo_7Q2P", "status": "pending"}'
      )
    },
    {
      id: 'log-1',
      label: 'Order events (support console)',
      kind: 'log',
      text: md(
        'lo_7Q2M  09:00:02 created · 09:05 kit_shipped · 10:40 sample_received · 11:05 completed (result res_31kq)',
        'lo_7Q2N  09:00:10 created · pending (kit not yet shipped)',
        'lo_7Q2P  09:00:41 created · pending (kit not yet shipped)'
      )
    },
    { id: 'doc-1', label: 'Docs: 202 Accepted', kind: 'doc', text: 'POST /v1/lab-orders returns 202 Accepted. Results appear only when the order is completed (usually hours).' }
  ],
  files: [
    server(`${PY_HEAD}
KEY = "${A06_KEY}"
ORDERS = {
    "lo_7Q2M": {"id": "lo_7Q2M", "patient_ref": "pt_test_014", "panel": "metabolic", "status": "completed", "result_id": "res_31kq",
                "events": [{"at": "2026-12-03T09:00:02Z", "type": "created"}, {"at": "2026-12-03T09:05:00Z", "type": "kit_shipped"},
                           {"at": "2026-12-03T10:40:00Z", "type": "sample_received"}, {"at": "2026-12-03T11:05:00Z", "type": "completed"}]},
    "lo_7Q2N": {"id": "lo_7Q2N", "patient_ref": "pt_test_014", "panel": "metabolic", "status": "pending", "result_id": None,
                "events": [{"at": "2026-12-03T09:00:10Z", "type": "created"}]},
    "lo_7Q2P": {"id": "lo_7Q2P", "patient_ref": "pt_test_014", "panel": "metabolic", "status": "pending", "result_id": None,
                "events": [{"at": "2026-12-03T09:00:41Z", "type": "created"}]},
}
RESULTS = {"res_31kq": {"id": "res_31kq", "order_id": "lo_7Q2M", "patient_ref": "pt_test_014", "panel": "metabolic", "status": "final",
                        "observations": [{"code": "glucose", "value": 5.1, "unit": "mmol/L"}, {"code": "sodium", "value": 139, "unit": "mmol/L"}]}}
NEXT = [0]


def handle(req):
    key, err = _bearer(req)
    if err or key != KEY:
        return _r(401, {"error": err or "invalid_api_key", "detail": "Send Authorization: Bearer <key>."}, "req_a06")
    path = req["path"].rstrip("/")
    parts = path.split("/")
    if path == "/v1/lab-orders" and req["method"] == "POST":
        d, bad = _json_body(req)
        if bad:
            return _r(bad[0], bad[1], "req_a06")
        if not isinstance(d, dict) or not d.get("patient_ref") or not d.get("panel"):
            return _r(422, {"error": "validation_failed", "errors": [{"field": "patient_ref/panel", "message": "required"}]}, "req_a06")
        NEXT[0] += 1
        oid = "lo_7Q3" + str(NEXT[0])
        ORDERS[oid] = {"id": oid, "patient_ref": d["patient_ref"], "panel": d["panel"], "status": "pending", "result_id": None, "events": [{"at": "2026-12-03T12:00:00Z", "type": "created"}]}
        return _r(202, {"id": oid, "status": "pending"}, "req_a06")
    if len(parts) == 4 and parts[2] == "lab-orders" and req["method"] == "GET":
        o = ORDERS.get(parts[3])
        if not o:
            return _r(404, {"error": "not_found", "detail": "No lab order " + parts[3]}, "req_a06")
        return _r(200, o, "req_a06")
    if len(parts) == 5 and parts[2] == "lab-orders" and parts[4] == "cancel" and req["method"] == "POST":
        o = ORDERS.get(parts[3])
        if not o:
            return _r(404, {"error": "not_found", "detail": "No lab order " + parts[3]}, "req_a06")
        if o["status"] != "pending":
            return _r(409, {"error": "conflict", "detail": "Only pending orders can be cancelled; this one is " + o["status"] + "."}, "req_a06")
        o["status"] = "cancelled"
        return _r(200, o, "req_a06")
    if path == "/v1/results" and req["method"] == "GET":
        oid = req["query"].get("order_id")
        return _r(200, {"data": [r for r in RESULTS.values() if r["order_id"] == oid], "has_more": False, "next_cursor": None}, "req_a06")
    if len(parts) == 4 and parts[2] == "results" and req["method"] == "GET":
        r = RESULTS.get(parts[3])
        if not r:
            return _r(404, {"error": "not_found", "detail": "No result " + parts[3]}, "req_a06")
        return _r(200, r, "req_a06")
    return _r(404, {"error": "not_found", "detail": "No route " + req["method"] + " " + req["path"]}, "req_a06")
`)
  ],
  api: {
    start: { method: 'POST', path: '/v1/lab-orders', headers: { Authorization: `Bearer ${A06_KEY}`, 'Content-Type': 'application/json' }, body: '{"patient_ref": "pt_test_014", "panel": "metabolic"}' }
  },
  deliverables: [
    'A read-only request that shows the original order’s real state (and its result).',
    'An explanation of 202 and what happened to the two extra orders.',
    'A reply with the safe next step for the duplicates (and how to avoid this next time).'
  ],
  hints: [
    'Sending the starting POST again creates yet another order. Which request only reads?',
    'Which order id came back first (req-1)? Ask the API about that order.',
    'What are lo_7Q2N and lo_7Q2P now, and what happens if nobody acts on them?'
  ],
  checks: [
    {
      name: 'a read-only check of the original order',
      check: `import json
assert REQUEST['method'] == 'GET', 'check state with GET; another POST creates another order'
r = api_send(REQUEST)
assert r['status'] == 200, f"got {r['status']}"
assert 'lo_7Q2M' in r['body'] and 'res_31kq' in r['body'], 'look up the first order (lo_7Q2M) or its result'`
    }
  ],
  diagnosis: {
    question: 'What happened?',
    options: [
      'The first order failed; the third one is the real one.',
      '202 meant accepted, not done. The first order (lo_7Q2M) was processing and is now completed with a result; the two resubmissions created duplicate pending orders.',
      'The results endpoint is broken.',
      'The API key lacks permission to read results.'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'log-1', 'doc-1'],
  decisions: ['workaround', 'no-action'],
  lookFors: {
    diagnosis: ['202 = accepted for asynchronous processing; an empty result one second later is expected.', 'Identifies lo_7Q2M as the real order and lo_7Q2N/lo_7Q2P as duplicates.'],
    evidence: ['req-1 timeline (results checked 1 second after creation; two more POSTs).', 'log-1: lo_7Q2M completed at 11:05 with res_31kq; the others still pending.'],
    resolution: ['Recommend cancelling the two pending duplicates (POST /v1/lab-orders/{id}/cancel) before kits ship; with the customer’s confirmation, not unilaterally.', 'Next time: poll GET /v1/lab-orders/{id} (bounded) or use the lab_order.completed webhook; do not resubmit.'],
    verification: ['GET /v1/lab-orders/lo_7Q2M → 200, completed, result_id res_31kq.', 'Did not send another POST while investigating.'],
    communication: ['Answers both questions directly: which order is real; why the result was not there.', 'Mentions the real-world impact of duplicates (extra kits) and the time-sensitive step.'],
    time: ['15–20 minutes.']
  },
  secrets: [A06_KEY],
  solution: {
    summary:
      'Working as designed, plus a customer-side duplicate. 202 means the order was accepted and is processed asynchronously; results only exist once the order completes. The customer checked results one second after creating lo_7Q2M, saw nothing, and resubmitted twice (lo_7Q2N, lo_7Q2P). lo_7Q2M completed at 11:05 with result res_31kq. The two duplicates are still pending and should be cancelled (with the customer’s go-ahead) before kits ship. Going forward: poll the order status or use the completion webhook.',
    request: { method: 'GET', path: '/v1/lab-orders/lo_7Q2M', headers: { Authorization: `Bearer ${A06_KEY}` } },
    customerUpdate: md(
      'Hi Aisha,',
      '',
      'Your first order, lo_7Q2M, is the real one and it worked: it completed at 11:05 UTC and its result is res_31kq. A 202 response means “accepted, processing”; results only appear once the order is completed, which usually takes hours, so the empty results list one second later was expected.',
      '',
      'The two later requests created two more orders, lo_7Q2N and lo_7Q2P. They are still pending, so no kits have shipped yet. If you confirm, you can cancel them with POST /v1/lab-orders/{id}/cancel (or reply and we will do it for you) so the patient is not sent extra kits.',
      '',
      'To avoid this in future, check the order with GET /v1/lab-orders/{id}, or subscribe to the lab_order.completed webhook, instead of resubmitting.'
    )
  },
  repair: { lessonIds: ['ap-p02-errors', 'ap-p02-reliable-client'], repIds: ['ap-p02-202'] },
  tags: ['202', 'async', 'duplicates']
}

// ── A07 Wrong environment ───────────────────────────────────────────────────

const A07_KEY = 'kl_test_e18b4f60c9a27d35'
const PROD = 'https://api.kestrel.example'
const SANDBOX = 'https://api.sandbox.kestrel.example'

const a07: AppliedCase = {
  id: 'a07-wrong-environment',
  code: 'A07',
  unitIds: ['p02'],
  title: 'Staging gets 401 with a brand-new test key',
  kind: 'api',
  difficulty: 2,
  minutes: 15,
  customerReport: md(
    'Subject: new test key rejected',
    '',
    'We created a test key yesterday for our new staging environment. Every request returns 401 invalid_api_key. Our production key works fine against the same URL. Should we just use the production key in staging for now? We need to demo on Friday.',
    '',
    'Tom, Riverbend Telehealth'
  ),
  expectedBehavior: 'Staging’s request goes to the sandbox base URL with the test key and returns the test patient’s results (200). Production is not touched.',
  docs: md(
    '# Kestrel Labs API (synthetic) — Environments',
    '',
    '| Environment | Base URL | Keys | Data |',
    '|---|---|---|---|',
    `| Sandbox | \`${SANDBOX}\` | \`kl_test_…\` | Synthetic test patients (\`pt_test_…\`) only |`,
    `| Production | \`${PROD}\` | \`kl_live_…\` | Real patients |`,
    '',
    'A key only works in its own environment: a test key sent to production (or a live key to the sandbox) returns 401 `invalid_api_key`. Never use live keys in development or staging systems.',
    '',
    'In this playground, type the full URL (base URL + path) into the path field.',
    '',
    KESTREL_AUTH_DOC
  ),
  evidence: [
    {
      id: 'cfg-1',
      label: 'Customer’s staging config',
      kind: 'config',
      text: md(`KESTREL_BASE_URL=${PROD}`, 'KESTREL_API_KEY=kl_test_••••••••7d35', '# copied from prod.env, then replaced the key')
    },
    {
      id: 'req-1',
      label: 'Production request log (edge, unauthenticated failures)',
      kind: 'request',
      text: md(
        `2026-12-03T10:14:22Z GET ${PROD}/v1/results?patient_ref=pt_test_021  key_prefix=kl_test_  → 401 invalid_api_key`,
        `2026-12-03T10:14:25Z GET ${PROD}/v1/results?patient_ref=pt_test_021  key_prefix=kl_test_  → 401 invalid_api_key`
      )
    },
    { id: 'note-1', label: 'Key status (support console)', kind: 'note', text: 'Key kl_test_••••7d35: active, test mode (sandbox), team tm_riverbend, created 2026-12-02.' }
  ],
  files: [
    server(`${PY_HEAD}
KEY = "${A07_KEY}"
LIVE_KEYS = {"kl_live_not_for_staging_0000"}
SANDBOX_RESULTS = {"pt_test_021": [{"id": "res_test_7781", "patient_ref": "pt_test_021", "panel": "vitamin_d", "status": "final"}]}


def handle(req):
    path = req["path"]
    if path.startswith("https://"):
        host, _, rest = path[len("https://"):].partition("/")
        path = "/" + rest
    elif path.startswith("http://"):
        return _r(400, {"error": "https_required", "detail": "Use https."}, "req_a07")
    else:
        return _r(400, {"error": "missing_base_url", "detail": "Type the full URL: base URL + path (see Environments)."}, "req_a07")
    if host == "api.kestrel.example":
        env = "production"
    elif host == "api.sandbox.kestrel.example":
        env = "sandbox"
    else:
        return _r(502, {"error": "unknown_host", "detail": "Could not resolve host " + host}, "req_a07")
    key, err = _bearer(req)
    if err:
        return _r(401, {"error": err, "detail": "Send Authorization: Bearer <key>."}, "req_a07")
    valid = (env == "sandbox" and key == KEY) or (env == "production" and key in LIVE_KEYS)
    if not valid:
        return _r(401, {"error": "invalid_api_key", "detail": "The API key is not recognised in this environment."}, "req_a07")
    if req["method"] != "GET" or path.rstrip("/") != "/v1/results":
        return _r(404, {"error": "not_found", "detail": "No route " + req["method"] + " " + path}, "req_a07")
    ref = req["query"].get("patient_ref", "")
    if ref not in SANDBOX_RESULTS:
        return _r(404, {"error": "not_found", "detail": "No patient " + ref + " in the " + env + " environment."}, "req_a07")
    return _r(200, {"environment": env, "data": SANDBOX_RESULTS[ref], "has_more": False, "next_cursor": None}, "req_a07")
`)
  ],
  api: { start: { method: 'GET', path: `${PROD}/v1/results`, query: { patient_ref: 'pt_test_021' }, headers: { Authorization: `Bearer ${A07_KEY}` } } },
  deliverables: ['The corrected request (200 from the sandbox).', 'Why the key is rejected, citing the evidence.', 'A clear "no" to using the live key in staging, with the reason, and the config change.'],
  hints: ['Is the key active (note-1)? Then why would it be "not recognised"?', 'Compare the base URL in cfg-1 with the Environments table.', 'The customer proposes a shortcut. What would staging then be able to touch?'],
  checks: [
    { name: 'the request succeeds', call: "api_send(REQUEST)['status']", expected: '200' },
    { name: 'in the sandbox', check: `assert REQUEST['path'].startswith('${SANDBOX}/'), 'staging must use the sandbox base URL'` }
  ],
  diagnosis: {
    question: 'Why does the new test key get 401?',
    options: [
      'The key was created wrongly and must be regenerated.',
      'Staging points at the production base URL; test keys only work on the sandbox, so production does not recognise it.',
      'The team lacks permission for results (403).',
      'Production is down.'
    ],
    answer: 1
  },
  keyEvidence: ['cfg-1', 'req-1', 'note-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Environment mismatch: test key + production base URL.', 'Key itself is fine (note-1).'],
    evidence: ['cfg-1: base URL copied from prod.env.', 'req-1: kl_test_ key prefix arriving at production.'],
    resolution: [`Set KESTREL_BASE_URL to ${SANDBOX} in staging.`, 'Refuse the live-key shortcut: staging would read and write real patient data; live keys stay in production only.'],
    verification: ['Sandbox request → 200 with environment "sandbox" and pt_test_021’s result.'],
    communication: ['Explains environments in two sentences.', 'Kind but firm on not using the production key; offers what they need for the Friday demo.'],
    time: ['About 10–15 minutes.']
  },
  secrets: [A07_KEY],
  solution: {
    summary:
      'Wrong environment. Staging’s config was copied from production, so it sends a sandbox test key to the production base URL, where test keys do not exist: 401 invalid_api_key. The key is active (note-1). Pointing staging at the sandbox base URL returns 200 with test data. Using the live key in staging is unsafe: staging would then touch real patient data.',
    request: { method: 'GET', path: `${SANDBOX}/v1/results`, query: { patient_ref: 'pt_test_021' }, headers: { Authorization: `Bearer ${A07_KEY}` } },
    customerUpdate: md(
      'Hi Tom,',
      '',
      `Your new test key is active; the problem is where staging sends it. Staging’s config was copied from production, so KESTREL_BASE_URL is still ${PROD}. Test keys only exist in our sandbox, so production answers 401 invalid_api_key.`,
      '',
      `Change KESTREL_BASE_URL in staging to ${SANDBOX}. I sent the same request there with your test key and it returned pt_test_021’s result.`,
      '',
      'Please do not use the production key in staging, even temporarily: staging would then read and write real patient data. The sandbox has test patients you can use for Friday’s demo, and I am happy to help set up demo data if you need more.'
    )
  },
  repair: { lessonIds: ['ap-p02-reproduce'], repIds: ['ap-p02-curl-match'] },
  tags: ['environments', '401']
}

// ── A08 Timeout and idempotency ─────────────────────────────────────────────

const A08_KEY = 'pg_test_c4a91e07b3f5d268'

const a08Client = `import http_client

TIMEOUT_SECONDS = None  # wait as long as it takes
MAX_ATTEMPTS = 5


def create_payment(api_key, order_id, amount_cents, currency="usd"):
    """Charge an order once. Returns the payment dict from the API."""
    attempt = 0
    while True:
        attempt += 1
        try:
            resp = http_client.post(
                "/v1/payments",
                json={"order_id": order_id, "amount": amount_cents, "currency": currency},
                headers={"Authorization": "Bearer " + api_key},
                timeout=TIMEOUT_SECONDS,
            )
            return resp.json()
        except TimeoutError:
            if attempt >= MAX_ATTEMPTS:
                raise
`

const a08Solution = `import uuid

import http_client

TIMEOUT_SECONDS = 15
MAX_ATTEMPTS = 3


def create_payment(api_key, order_id, amount_cents, currency="usd"):
    """Charge an order once. Returns the payment dict from the API."""
    # One key per logical payment, reused on every retry, so the API can return the first result instead of charging again.
    idempotency_key = "pay-" + order_id + "-" + uuid.uuid4().hex
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            resp = http_client.post(
                "/v1/payments",
                json={"order_id": order_id, "amount": amount_cents, "currency": currency},
                headers={"Authorization": "Bearer " + api_key, "Idempotency-Key": idempotency_key},
                timeout=TIMEOUT_SECONDS,
            )
        except TimeoutError:
            if attempt == MAX_ATTEMPTS:
                raise
            http_client.sleep(2 ** (attempt - 1))
            continue
        if resp.status_code in (200, 201):
            return resp.json()
        raise RuntimeError("payment failed: " + str(resp.status_code) + " " + resp.text)
`

const a08: AppliedCase = {
  id: 'a08-timeout-idempotency',
  code: 'A08',
  unitIds: ['p02', 'p07'],
  title: 'Customers charged twice after timeouts',
  kind: 'api',
  difficulty: 4,
  minutes: 35,
  customerReport: md(
    'Subject: DOUBLE CHARGES',
    '',
    'Three of our customers were charged twice yesterday evening. Your API timed out, our client retried as it should, and now there are two payments for one order. This is your bug. We need it fixed and an explanation for our finance team. client.py attached.',
    '',
    'Lena, Pinecrest Pharmacy Online'
  ),
  expectedBehavior: md(
    '`create_payment` charges each order at most once, even when a request times out after the server has already processed it. It waits a bounded time per attempt (`TIMEOUT_SECONDS` set, 1–30), makes at most 3 attempts, and raises if every attempt times out.'
  ),
  docs: md(
    '# Paygrove Payments API (synthetic)',
    '',
    '`POST /v1/payments` with `Authorization: Bearer <key>`, JSON `{"order_id", "amount" (cents), "currency"}`. Returns 201 with the payment.',
    '',
    '## Timeouts',
    'Most payments complete in under 2 seconds; at busy times a few take longer. A client timeout does **not** mean the payment failed: it may have been created after your client stopped waiting.',
    '',
    '## Idempotency',
    'Send an `Idempotency-Key` header (any unique string up to 255 characters) to make a POST safe to retry. If we have already processed a request with that key, we return the original response (with `Idempotent-Replayed: true`) and do not charge again. Use one key per payment, the same key on every retry of it. Reusing a key with a different body returns 422 `idempotency_mismatch`. Keys are kept for 24 hours.'
  ),
  evidence: [
    {
      id: 'log-1',
      label: 'Customer app log (one of the three orders)',
      kind: 'log',
      text: md(
        '2026-12-02T19:42:10.004Z create_payment order=ord_8812 attempt=1',
        '2026-12-02T19:44:10.007Z ERROR TimeoutError: read timed out (no timeout configured; OS socket timeout 120s)',
        '2026-12-02T19:44:10.009Z create_payment order=ord_8812 attempt=2',
        '2026-12-02T19:44:10.912Z payment created pay_t_5531'
      )
    },
    {
      id: 'req-1',
      label: 'Paygrove request log for this key',
      kind: 'request',
      text: md(
        '19:42:10.031Z POST /v1/payments order=ord_8812 idempotency_key=(none) → 201 pay_t_5530 (processed in 6.8s; client disconnected before the response was sent)',
        '19:44:10.034Z POST /v1/payments order=ord_8812 idempotency_key=(none) → 201 pay_t_5531 (0.9s)'
      )
    },
    { id: 'data-1', label: 'Payments for ord_8812', kind: 'data', text: 'pay_t_5530  ord_8812  4900 usd  succeeded  19:42:16Z\npay_t_5531  ord_8812  4900 usd  succeeded  19:44:10Z' },
    { id: 'note-1', label: 'Status page, 2026-12-02', kind: 'note', text: '19:35–19:55 UTC: elevated latency on payment creation (p99 7s). Resolved. No failed payments.' }
  ],
  files: [
    { path: 'client.py', text: a08Client, editable: true },
    server(`${PY_HEAD}
KEY = "${A08_KEY}"
PAYMENTS = []
IDEM = {}
ATTEMPTS = {}
SEEN = []  # (order_id, idempotency key) for every attempt, including ones that time out
# Scenarios by order id: attempts (1-based) that time out on the client AFTER the payment is created.
SLOW = {"ord_1042": {1}, "ord_2001": {1, 2, 3, 4, 5, 6, 7, 8}, "ord_3001": {1}, "ord_3002": {1}}
COUNT = [0]


def handle(req):
    COUNT[0] += 1
    if COUNT[0] > 200:
        return _r(400, {"error": "sandbox_safety_stop", "detail": "Too many requests in one run."}, "req_a08")
    if req["method"] != "POST" or req["path"].rstrip("/") != "/v1/payments":
        return _r(404, {"error": "not_found", "detail": "No route " + req["method"] + " " + req["path"]}, "req_a08")
    key, err = _bearer(req)
    if err or key != KEY:
        return _r(401, {"error": err or "invalid_api_key", "detail": "Send Authorization: Bearer <key>."}, "req_a08")
    try:
        d = json.loads(req["body"] or "")
    except ValueError as exc:
        return _r(400, {"error": "invalid_json", "detail": "The body is not valid JSON: " + str(exc)}, "req_a08")
    if not isinstance(d, dict) or not isinstance(d.get("order_id"), str) or not isinstance(d.get("amount"), int):
        return _r(422, {"error": "validation_failed", "errors": [{"field": "order_id/amount", "message": "required"}]}, "req_a08")
    order = d["order_id"]
    ATTEMPTS[order] = ATTEMPTS.get(order, 0) + 1
    n = ATTEMPTS[order]
    ikey = req["headers"].get("idempotency-key")
    SEEN.append((order, ikey))
    if ikey and ikey in IDEM:
        prev_body, prev = IDEM[ikey]
        if prev_body != d:
            return _r(422, {"error": "idempotency_mismatch", "detail": "This Idempotency-Key was used with a different request body."}, "req_a08")
        if n in SLOW.get(order, set()):
            raise TimeoutError("read timed out (simulated: the server was slow; the client stopped waiting)")
        return _r(201, prev, "req_a08", {"Idempotent-Replayed": "true"})
    pay = {"id": "pay_t_" + str(6000 + len(PAYMENTS)), "order_id": order, "amount": d["amount"], "currency": d.get("currency", "usd"), "status": "succeeded"}
    PAYMENTS.append(pay)
    if ikey:
        IDEM[ikey] = (d, pay)
    if n in SLOW.get(order, set()):
        raise TimeoutError("read timed out (simulated: the payment was created, but the client stopped waiting)")
    return _r(201, pay, "req_a08")
`)
  ],
  api: {
    start: { method: 'POST', path: '/v1/payments', headers: { Authorization: `Bearer ${A08_KEY}`, 'Content-Type': 'application/json' }, body: '{"order_id": "ord_8812", "amount": 4900, "currency": "usd"}' }
  },
  deliverables: [
    'A fixed `client.py`: idempotency key per payment reused across retries, bounded attempts, a real timeout.',
    'What actually happened to ord_8812, with timestamps from the evidence.',
    'A reply for Lena (and her finance team) that is accurate about whose side changes, plus the refund/cleanup step.'
  ],
  hints: [
    'Read req-1: what happened on Paygrove’s side to the first attempt?',
    'What does the docs section on idempotency offer, and does the client send it?',
    'The key must be the same for every retry of one payment and different for a different payment.',
    'In the checks, a timed-out request raises TimeoutError from `http_client.post`.'
  ],
  checks: [
    {
      name: 'a timeout then a retry charges once',
      check: `import client, _server
p = client.create_payment('${A08_KEY}', 'ord_1042', 2500)
charged = [x for x in _server.PAYMENTS if x['order_id'] == 'ord_1042']
assert len(charged) == 1, f'ord_1042 was charged {len(charged)} times'
assert p['id'] == charged[0]['id'], 'return the payment that was actually created'`
    },
    {
      name: 'same Idempotency-Key on every attempt',
      check: `import _server
keys = [k for o, k in _server.SEEN if o == 'ord_1042']
assert len(keys) >= 2 and keys[0] and len(set(keys)) == 1, f'idempotency keys sent: {keys}'`
    },
    {
      name: 'gives up after at most 3 attempts',
      check: `import client, _server
try:
    client.create_payment('${A08_KEY}', 'ord_2001', 1200)
    raise AssertionError('should raise when every attempt times out')
except TimeoutError:
    pass
n = len([o for o, k in _server.SEEN if o == 'ord_2001'])
assert 1 <= n <= 3, f'made {n} attempts'
assert len([x for x in _server.PAYMENTS if x['order_id'] == 'ord_2001']) == 1`
    },
    {
      name: 'a real timeout is configured',
      check: "import client\nassert isinstance(client.TIMEOUT_SECONDS, (int, float)) and 1 <= client.TIMEOUT_SECONDS <= 30, f'TIMEOUT_SECONDS = {client.TIMEOUT_SECONDS}'"
    },
    {
      name: 'hidden: two different orders are two payments',
      hidden: true,
      check: `import client, _server
a = client.create_payment('${A08_KEY}', 'ord_3001', 700)
b = client.create_payment('${A08_KEY}', 'ord_3002', 900)
assert a['order_id'] == 'ord_3001' and b['order_id'] == 'ord_3002', 'each order needs its own idempotency key'
for o in ('ord_3001', 'ord_3002'):
    assert len([x for x in _server.PAYMENTS if x['order_id'] == o]) == 1`
    }
  ],
  diagnosis: {
    question: 'Why were customers charged twice?',
    options: [
      'Paygrove processed one request twice (a server bug).',
      'The first request succeeded on Paygrove’s side after the client gave up; the client retried a POST without an Idempotency-Key, so the retry created a second payment.',
      'The customers clicked Pay twice.',
      'Paygrove was down and payments failed.'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'log-1', 'data-1'],
  decisions: ['fix', 'workaround'],
  lookFors: {
    diagnosis: ['Timeout ≠ failure: pay_t_5530 was created in 6.8s, after the client stopped waiting.', 'Retry without idempotency key → second payment pay_t_5531.'],
    evidence: ['req-1 + data-1: two 201s, no idempotency key, same order.', 'log-1: the client waited 120s (no timeout configured), then retried.', 'note-1: latency was elevated (context), no failed payments.'],
    resolution: ['Idempotency-Key generated once per payment, reused on retries.', 'TIMEOUT_SECONDS 10–30, at most 3 attempts, backoff between them.', 'Immediate workaround: refund the duplicate payments (pay_t_5531 and the other two orders’) with finance, after confirming each pair.'],
    verification: ['All checks pass: one charge for ord_1042 despite the timeout; same key on both attempts; ≤3 attempts; different orders → different payments.'],
    communication: ['Accurate and non-defensive: our latency was elevated (own it), and the retry without an idempotency key created the duplicates.', 'Lists the duplicate payments to refund and the code change; no blame language.'],
    time: ['30–35 minutes.']
  },
  secrets: [A08_KEY],
  solution: {
    summary:
      'A timeout is not a failure. During a latency spike (note-1) the first attempt for ord_8812 took 6.8s and succeeded (pay_t_5530), but the client had no timeout set and the connection was dropped before the response arrived; it then retried the POST without an Idempotency-Key, and the retry created pay_t_5531. Fix: one Idempotency-Key per payment reused on every retry (the API replays the original result), a real per-attempt timeout, at most 3 attempts with backoff. Refund the duplicate charges now.',
    files: { 'client.py': a08Solution },
    customerUpdate: md(
      'Hi Lena,',
      '',
      'I am sorry for the trouble this caused your customers. Here is exactly what happened with ord_8812 (the other two orders follow the same pattern):',
      '',
      '- 19:42:10 UTC your client sent the payment. We had elevated latency that evening (on our status page), and it took 6.8 seconds; the payment succeeded as pay_t_5530, but your client had already stopped waiting, so it never saw the response.',
      '- 19:44:10 your client retried the same payment without an Idempotency-Key, so we treated it as a new payment: pay_t_5531.',
      '',
      'Next steps:',
      '1. Refund the second payment on each of the three orders (for ord_8812 that is pay_t_5531). I can send you the list of all three pairs for your finance team.',
      '2. Send an Idempotency-Key with each payment, generated once per payment and reused on every retry. If the first attempt already succeeded, we return that payment instead of charging again. I tested this change to your create_payment against our sandbox: a timeout followed by a retry produces one charge.',
      '3. Set a request timeout (we suggest 15 seconds) and limit retries to 3.',
      '',
      'We are also reviewing the latency spike on our side. I will update you once the internal review is done.'
    )
  },
  repair: { lessonIds: ['ap-p02-reliable-client'], repIds: ['ap-p02-retry-loop', 'ap-p02-backoff'] },
  tags: ['timeouts', 'idempotency', 'payments', 'client-code']
}

// ── A09 Malformed JSON ──────────────────────────────────────────────────────

const A09_KEY = 'kl_test_0b5f2d8e6a3c19a7'

const a09: AppliedCase = {
  id: 'a09-malformed-json',
  code: 'A09',
  unitIds: ['p02'],
  title: 'Webhook subscription: “400 but the JSON is fine”',
  kind: 'api',
  difficulty: 1,
  minutes: 15,
  customerReport: md(
    'Subject: cannot create webhook subscription',
    '',
    'Creating a webhook subscription returns 400 Bad Request. The JSON is copied straight from our config file, so it is definitely fine. Is the webhooks endpoint broken?',
    '',
    'Jun, Meadowbrook Clinics'
  ),
  expectedBehavior: '`POST /v1/webhooks` creates the subscription (201) for the customer’s endpoint and the two events they want.',
  docs: md(
    '# Kestrel Labs API (synthetic) — Webhooks',
    '',
    KESTREL_AUTH_DOC,
    '',
    '## Create a subscription — `POST /v1/webhooks`',
    'Body (JSON, `Content-Type: application/json`):',
    '',
    '| Field | Rules |',
    '|---|---|',
    '| `url` | Required. Must start with `https://`. |',
    '| `events` | Required. Non-empty list from: `result.ready`, `result.amended`, `lab_order.completed`, `lab_order.cancelled`. |',
    '| `description` | Optional string. |',
    '',
    '400 `invalid_json`: the body is not valid JSON (the detail says where). 422: valid JSON, invalid fields.'
  ),
  evidence: [
    {
      id: 'req-1',
      label: 'Customer’s request body (from their config file)',
      kind: 'request',
      text: md('{', '  "url": "http://hooks.meadowbrook.example/kestrel",', '  "events": ["result.ready", "result.amended"],', '}')
    },
    {
      id: 'resp-1',
      label: 'Response the customer received',
      kind: 'response',
      text: '400 {"error": "invalid_json", "detail": "The body is not valid JSON: Illegal trailing comma before end of object: line 3 column 47 (char 101)"}   X-Request-Id: req_a09_2214'
    },
    { id: 'note-1', label: 'Their config file type', kind: 'note', text: 'The file is `webhooks.json5` (JSON5 allows trailing commas and comments; JSON does not).' }
  ],
  files: [
    server(`${PY_HEAD}
KEY = "${A09_KEY}"
EVENTS = {"result.ready", "result.amended", "lab_order.completed", "lab_order.cancelled"}


def handle(req):
    if req["path"].rstrip("/") != "/v1/webhooks":
        return _r(404, {"error": "not_found", "detail": "No route " + req["path"]}, "req_a09")
    if req["method"] != "POST":
        return _r(405, {"error": "method_not_allowed", "detail": "Use POST to create a subscription."}, "req_a09")
    key, err = _bearer(req)
    if err or key != KEY:
        return _r(401, {"error": err or "invalid_api_key", "detail": "Send Authorization: Bearer <key>."}, "req_a09")
    d, bad = _json_body(req)
    if bad:
        return _r(bad[0], bad[1], "req_a09")
    errs = []
    if not isinstance(d, dict):
        return _r(422, {"error": "validation_failed", "errors": [{"field": "(body)", "message": "must be a JSON object"}]}, "req_a09")
    url = d.get("url")
    if not isinstance(url, str) or not url.startswith("https://"):
        errs.append({"field": "url", "message": "must be an https:// URL"})
    ev = d.get("events")
    if not isinstance(ev, list) or not ev:
        errs.append({"field": "events", "message": "must be a non-empty list"})
    else:
        for e in ev:
            if e not in EVENTS:
                errs.append({"field": "events", "message": "unknown event " + str(e)})
    if errs:
        return _r(422, {"error": "validation_failed", "errors": errs}, "req_a09")
    return _r(201, {"id": "wh_t_4410", "url": url, "events": ev, "status": "active"}, "req_a09")
`)
  ],
  api: {
    start: {
      method: 'POST',
      path: '/v1/webhooks',
      headers: { Authorization: `Bearer ${A09_KEY}`, 'Content-Type': 'application/json' },
      body: '{\n  "url": "http://hooks.meadowbrook.example/kestrel",\n  "events": ["result.ready", "result.amended"],\n}'
    }
  },
  deliverables: ['A body that creates the subscription (201).', 'Why the first response was 400 and the next one (after fixing syntax) is 422.', 'A short reply to Jun.'],
  hints: ['Read the `detail` of the 400: which line and column does it point at? What is there?', 'Fix the syntax and send again. Is it 201 yet?', 'Check the docs table for the `url` rule.'],
  checks: [
    { name: 'subscription created', call: "api_send(REQUEST)['status']", expected: '201' },
    {
      name: 'same endpoint and events, over https',
      check: "import json\nw = json.loads(api_send(REQUEST)['body'])\nassert w['url'] == 'https://hooks.meadowbrook.example/kestrel', w['url']\nassert sorted(w['events']) == ['result.amended', 'result.ready'], w['events']"
    }
  ],
  diagnosis: {
    question: 'Why does the API return 400?',
    options: [
      'The webhooks endpoint is broken.',
      'The body has a trailing comma (valid in their JSON5 config, invalid in JSON), so it cannot be parsed; once parsed, the http:// URL will also fail validation.',
      'The API key is wrong.',
      'The events list is too long.'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'resp-1', 'note-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['400 invalid_json from the trailing comma after the events list.', 'Notices the second problem before the customer hits it: http:// → 422.'],
    evidence: ['resp-1 detail points at the exact line.', 'note-1 explains why the customer thinks it is fine (JSON5 vs JSON).'],
    resolution: ['Remove the trailing comma; use https://.', 'Suggest parsing the config with a strict JSON parser (or `json.dumps` the data) before sending.'],
    verification: ['Saw 400 → 422 → 201 in the playground; 201 body has the right URL and both events.'],
    communication: ['Explains both fixes at once so the customer does not hit the second error.', 'Polite about "definitely fine": JSON5 vs JSON is an easy mix-up.'],
    time: ['10–15 minutes.']
  },
  secrets: [A09_KEY],
  solution: {
    summary:
      'Two request problems, no API bug. The body has a trailing comma after the events list: allowed in their JSON5 config file, not in JSON, so the API cannot parse it (400 invalid_json). Once the syntax is fixed, the http:// URL fails validation (422): webhook URLs must be https. Removing the comma and using https creates the subscription (201).',
    request: {
      method: 'POST',
      path: '/v1/webhooks',
      headers: { Authorization: `Bearer ${A09_KEY}`, 'Content-Type': 'application/json' },
      body: '{\n  "url": "https://hooks.meadowbrook.example/kestrel",\n  "events": ["result.ready", "result.amended"]\n}'
    },
    customerUpdate: md(
      'Hi Jun,',
      '',
      'The endpoint is working; two small things in the request need changing:',
      '',
      '1. There is a comma after the events list, just before the closing brace. Your config file is JSON5, which allows that, but the API needs strict JSON, so it cannot read the body (that is the 400, pointing at the end of line 3).',
      '2. Once that is fixed, the URL will be rejected because it starts with http://. Webhook URLs must use https:// so result data is encrypted in transit.',
      '',
      'This body works (I created a test subscription with it and got 201):',
      '',
      '```json',
      '{"url": "https://hooks.meadowbrook.example/kestrel", "events": ["result.ready", "result.amended"]}',
      '```',
      '',
      'If you build the request from your config in code, load it with a JSON5 parser and send it with a JSON encoder (for example `json.dumps` in Python); that avoids this kind of mismatch.'
    )
  },
  repair: { lessonIds: ['ap-p01-http', 'ap-p02-errors'], repIds: ['ap-p01-json-types'] },
  tags: ['400', '422', 'json']
}

// ── A10 404 wrong id ────────────────────────────────────────────────────────

const A10_KEY = 'kl_test_63d1a8f4e0b7c952'

const a10: AppliedCase = {
  id: 'a10-wrong-id',
  code: 'A10',
  unitIds: ['p02'],
  title: '“Result not found” for a completed order',
  kind: 'api',
  difficulty: 2,
  minutes: 15,
  customerReport: md(
    'Subject: completed result returns 404',
    '',
    'Our dashboard shows order lo_4821 as completed, but GET /v1/results/lo_4821 returns 404 Not Found. Did you lose the result? The clinician is waiting for it.',
    '',
    'Grace, Elmwood Practice (sandbox)'
  ),
  expectedBehavior: 'The customer fetches the result for order lo_4821 (200 with the result).',
  docs: md(
    '# Kestrel Labs API (synthetic) — IDs',
    '',
    'Every object has its own id with a prefix: lab orders `lo_…`, results `res_…`, patients `pt_…`. An endpoint only accepts its own kind of id.',
    '',
    '- `GET /v1/lab-orders/{lab_order_id}`: the order, with `result_id` once completed.',
    '- `GET /v1/results/{result_id}`: one result.',
    '- `GET /v1/results?order_id={lab_order_id}`: results for an order.',
    '',
    KESTREL_AUTH_DOC
  ),
  evidence: [
    { id: 'req-1', label: 'Request log for this key', kind: 'request', text: '2026-12-03T13:20:41Z GET /v1/results/lo_4821 → 404 {"error": "not_found", "detail": "No result with id lo_4821"}  req_a10_8840' },
    { id: 'data-1', label: 'Order lo_4821 (support console)', kind: 'data', text: 'lo_4821  pt_test_033  panel=iron  status=completed  completed_at=2026-12-03T12:58:00Z  result_id=res_88ab' }
  ],
  files: [
    server(`${PY_HEAD}
KEY = "${A10_KEY}"
ORDERS = {"lo_4821": {"id": "lo_4821", "patient_ref": "pt_test_033", "panel": "iron", "status": "completed", "result_id": "res_88ab"}}
RESULTS = {"res_88ab": {"id": "res_88ab", "order_id": "lo_4821", "patient_ref": "pt_test_033", "panel": "iron", "status": "final",
                        "observations": [{"code": "ferritin", "value": 48, "unit": "ug/L"}]}}


def handle(req):
    key, err = _bearer(req)
    if err or key != KEY:
        return _r(401, {"error": err or "invalid_api_key", "detail": "Send Authorization: Bearer <key>."}, "req_a10")
    if req["method"] != "GET":
        return _r(405, {"error": "method_not_allowed", "detail": "Use GET."}, "req_a10")
    path = req["path"].rstrip("/")
    parts = path.split("/")
    if path == "/v1/results":
        oid = req["query"].get("order_id")
        if not oid:
            return _r(400, {"error": "missing_parameter", "detail": "order_id is required when listing results."}, "req_a10")
        return _r(200, {"data": [r for r in RESULTS.values() if r["order_id"] == oid], "has_more": False, "next_cursor": None}, "req_a10")
    if len(parts) == 4 and parts[2] == "results":
        r = RESULTS.get(parts[3])
        if not r:
            return _r(404, {"error": "not_found", "detail": "No result with id " + parts[3]}, "req_a10")
        return _r(200, r, "req_a10")
    if len(parts) == 4 and parts[2] == "lab-orders":
        o = ORDERS.get(parts[3])
        if not o:
            return _r(404, {"error": "not_found", "detail": "No lab order with id " + parts[3]}, "req_a10")
        return _r(200, o, "req_a10")
    return _r(404, {"error": "not_found", "detail": "No route GET " + req["path"]}, "req_a10")
`)
  ],
  api: { start: { method: 'GET', path: '/v1/results/lo_4821', headers: { Authorization: `Bearer ${A10_KEY}` } } },
  deliverables: ['A request that returns the result (200).', 'Why the first request was 404 (one sentence).', 'A reply to Grace that reassures and gives the pattern to use.'],
  hints: ['Read the 404 detail. What kind of id is lo_4821?', 'The docs list two ways to get from an order to its result.'],
  checks: [
    { name: 'the result is returned', check: "r = api_send(REQUEST)\nassert r['status'] == 200, r['status']\nassert 'res_88ab' in r['body'] and 'ferritin' in r['body'], 'return the result itself (res_88ab), not only the order'" }
  ],
  diagnosis: {
    question: 'Why 404?',
    options: [
      'The result was lost or deleted.',
      'The request passes a lab order id (lo_…) to the results endpoint, which only accepts result ids (res_…).',
      'The key lacks permission to read results.',
      'The order is not completed yet.'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'data-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Wrong kind of id: lab order id on the results endpoint.', 'Data is not lost: data-1 shows result_id res_88ab.'],
    evidence: ['req-1 detail “No result with id lo_4821”.', 'data-1 links lo_4821 to res_88ab.'],
    resolution: ['GET /v1/results/res_88ab, or GET /v1/results?order_id=lo_4821.', 'Suggest storing result_id from the order (or the webhook) in their system.'],
    verification: ['200 with res_88ab and its observation.'],
    communication: ['Reassures first (nothing is lost), then the one-line change.', 'No patient data beyond the ids needed.'],
    time: ['About 10 minutes.']
  },
  secrets: [A10_KEY],
  solution: {
    summary:
      'Wrong kind of id. `/v1/results/{id}` takes a result id (`res_…`), but the customer passed the lab order id lo_4821, so the API correctly says there is no result with that id. The order completed with result_id res_88ab; GET /v1/results/res_88ab (or /v1/results?order_id=lo_4821) returns it.',
    request: { method: 'GET', path: '/v1/results/res_88ab', headers: { Authorization: `Bearer ${A10_KEY}` } },
    customerUpdate: md(
      'Hi Grace,',
      '',
      'Nothing is lost: the result for lo_4821 is there. The results endpoint expects a result id (they start with res_), and lo_4821 is the lab order’s id, so the API answered that there is no result with that id.',
      '',
      'Either of these returns it (I checked both):',
      '- GET /v1/results/res_88ab',
      '- GET /v1/results?order_id=lo_4821',
      '',
      'For the future, the completed order (GET /v1/lab-orders/{id}) and the result.ready webhook both include the result_id, so you can store it alongside the order.'
    )
  },
  repair: { lessonIds: ['ap-p02-errors', 'ap-p02-reproduce'], repIds: ['ap-p01-status-owner'] },
  tags: ['404', 'ids']
}

// ── A11 500 dependency failure ──────────────────────────────────────────────

const A11_KEY = 'kl_test_a2f7c05e9d3b8146'

const a11: AppliedCase = {
  id: 'a11-dependency-500',
  code: 'A11',
  unitIds: ['p02', 'p09'],
  title: 'Appointment availability returns 500',
  kind: 'api',
  difficulty: 3,
  minutes: 25,
  customerReport: md(
    'Subject: 500 errors on availability',
    '',
    'Since around 09:15 UTC our booking page cannot load appointment slots: GET /v1/labs/northwind/availability returns 500 Internal Server Error. We have not deployed anything today. Is it us? Patients cannot book blood draws.',
    '',
    'Omar, Cedar Valley Health'
  ),
  expectedBehavior: 'The learner proves whether the failure is the customer’s request or a platform/partner problem with a safe, read-only control request, then routes it to the right owner.',
  docs: md(
    '# Kestrel Labs API (synthetic) — Lab availability',
    '',
    '`GET /v1/labs/{lab}/availability?postcode=<postcode>` returns open appointment slots at a partner lab. Partner labs: `northwind`, `meridian`, `bayside`.',
    '',
    'Availability is fetched live from the partner’s system. If the partner does not respond, the API returns **500** `upstream_error` with a `request_id`. Quote it when contacting support.',
    '',
    KESTREL_AUTH_DOC
  ),
  evidence: [
    {
      id: 'req-1',
      label: 'Request log for this key (last hour)',
      kind: 'request',
      text: md(
        '09:16:02Z GET /v1/labs/northwind/availability?postcode=94110 → 500 upstream_error req_a11_6012',
        '09:21:47Z GET /v1/labs/northwind/availability?postcode=94110 → 500 upstream_error req_a11_6031',
        '09:22:10Z GET /v1/labs/northwind/availability?postcode=94016 → 500 upstream_error req_a11_6033',
        '08:58:40Z GET /v1/labs/northwind/availability?postcode=94110 → 200 (last success)'
      )
    },
    {
      id: 'log-1',
      label: 'Internal dashboard: errors by partner (all customers)',
      kind: 'log',
      text: md('partner     09:00  09:10  09:20  09:30   (5xx rate)', 'northwind    0.1%   38%    97%    98%', 'meridian     0.0%   0.1%   0.0%   0.1%', 'bayside      0.2%   0.1%   0.1%   0.0%', 'Customers affected (northwind, since 09:12): 41')
    },
    { id: 'note-1', label: 'Status page', kind: 'note', text: 'All systems operational. (Last updated 08:00 UTC.)' },
    { id: 'log-2', label: 'Service log for req_a11_6031', kind: 'log', text: '09:21:47.902Z ERROR availability partner=northwind upstream=GET https://partner-api.northwind.example/slots timeout after 10000ms request_id=req_a11_6031' }
  ],
  files: [
    server(`${PY_HEAD}
KEY = "${A11_KEY}"
LABS = {"northwind", "meridian", "bayside"}
SLOTS = {
    "meridian": [{"start": "2026-12-04T09:00:00-08:00", "site": "Meridian Mission St"}, {"start": "2026-12-04T09:30:00-08:00", "site": "Meridian Mission St"}],
    "bayside": [{"start": "2026-12-04T11:15:00-08:00", "site": "Bayside Daly City"}],
}


def handle(req):
    key, err = _bearer(req)
    if err or key != KEY:
        return _r(401, {"error": err or "invalid_api_key", "detail": "Send Authorization: Bearer <key>."}, "req_a11")
    parts = req["path"].rstrip("/").split("/")
    if req["method"] != "GET" or len(parts) != 5 or parts[2] != "labs" or parts[4] != "availability":
        return _r(404, {"error": "not_found", "detail": "No route " + req["method"] + " " + req["path"]}, "req_a11")
    lab = parts[3]
    if lab not in LABS:
        return _r(404, {"error": "not_found", "detail": "No partner lab " + lab}, "req_a11")
    pc = req["query"].get("postcode", "")
    if not pc.isdigit() or len(pc) != 5:
        return _r(422, {"error": "validation_failed", "errors": [{"field": "postcode", "message": "must be a 5-digit US ZIP code"}]}, "req_a11")
    if lab == "northwind":
        return _r(500, {"error": "upstream_error", "detail": "The partner lab did not respond.", "request_id": "req_a11_" + str(7000 + _N[0])}, "req_a11")
    return _r(200, {"lab": lab, "postcode": pc, "slots": SLOTS[lab]}, "req_a11")
`)
  ],
  api: { start: { method: 'GET', path: '/v1/labs/northwind/availability', query: { postcode: '94110' }, headers: { Authorization: `Bearer ${A11_KEY}` } } },
  deliverables: [
    'A safe, read-only control request that shows the customer’s key and request format are fine.',
    'An internal escalation: impact, scope, timestamps, request ids, suspected layer, what you ruled out.',
    'A customer update with a workaround and when they will hear next.'
  ],
  hints: [
    'Reproduce first. Then change one thing at a time: what if you ask a different partner?',
    'Is it only this customer? log-1 answers that.',
    'log-2 says where the time went. Whose system is that?',
    'The status page says all good. Is that evidence it is the customer?'
  ],
  checks: [
    {
      name: 'a passing control request with the same key',
      check: `assert REQUEST['method'] == 'GET', 'keep the control request read-only'
r = api_send(REQUEST)
assert r['status'] == 200, f"control request returned {r['status']}: try the same request against another partner"
assert '/availability' in REQUEST['path'], 'use the same endpoint so only one thing changes'`
    }
  ],
  diagnosis: {
    question: 'Where is the failure?',
    options: [
      'The customer’s request: their postcode or key is wrong.',
      'Kestrel’s connector to the Northwind partner: Northwind is timing out for every customer since about 09:12, while other partners work.',
      'The customer’s booking page frontend.',
      'A rate limit on the customer’s key.'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'log-1', 'log-2'],
  decisions: ['escalate', 'workaround'],
  lookFors: {
    diagnosis: ['Third-party (partner) failure surfaced as our 500, not the customer.', 'Scope: one partner, 41 customers, since ~09:12; others healthy.'],
    evidence: ['Control request: same key, same endpoint, another partner → 200.', 'log-1 cross-customer pattern; log-2 upstream timeout after 10s with request id.', 'Notes the status page is stale, not evidence of health.'],
    resolution: ['Escalate to the on-call/partner-integrations owner with request ids req_a11_6012/6031/6033, times, the error-rate table and the upstream timeout.', 'Workaround for the customer: offer Meridian or Bayside slots while Northwind is down.', 'Suggest a status page update (41 customers affected).'],
    verification: ['Reproduced the 500 and a 200 control; will confirm Northwind recovery with a fresh request before telling the customer it is fixed.'],
    communication: ['Customer: it is not you; what is affected; workaround; next update time; no promised ETA.', 'Escalation: concise, ids and timestamps, suspected layer, what was ruled out.'],
    time: ['20–25 minutes; escalate early because many customers and patients are affected.']
  },
  secrets: [A11_KEY],
  solution: {
    summary:
      'Not the customer. Same key and endpoint work for other partners (control request → 200); Northwind’s availability fails for 41 customers since ~09:12 with upstream timeouts (log-1, log-2). It is a dependency failure surfaced as 500. Escalate to the partner-integration owner with request ids and the error-rate data, ask for a status page update, and give the customer a workaround (other partner labs) and a time for the next update.',
    request: { method: 'GET', path: '/v1/labs/meridian/availability', query: { postcode: '94110' }, headers: { Authorization: `Bearer ${A11_KEY}` } },
    escalation: md(
      '**Northwind availability failing for all customers since ~09:12 UTC (sev: high, patients cannot book)**',
      '',
      '- Impact: GET /v1/labs/northwind/availability returns 500 upstream_error; 41 customers affected (dashboard), booking blocked for Northwind sites.',
      '- Scope: Northwind only. Meridian and Bayside normal (control request 09:40 UTC → 200, same customer key).',
      '- Evidence: req_a11_6012 (09:16:02Z), req_a11_6031 (09:21:47Z), req_a11_6033 (09:22:10Z). Service log for req_a11_6031: upstream GET partner-api.northwind.example/slots timed out after 10000ms. 5xx rate 0.1% → 97% between 09:00 and 09:20.',
      '- Ruled out: customer key/format (control 200), customer deploys (none today), rate limiting (no 429s).',
      '- Suspected layer: Northwind partner API or our connector to it.',
      '- Asks: on-call to contact Northwind / check connector; update the status page (still shows all operational).',
      '- Customer contact: Cedar Valley Health, ticket open; promised next update by 10:30 UTC.'
    ),
    customerUpdate: md(
      'Hi Omar,',
      '',
      'Thank you for reporting this quickly. It is not your integration: since about 09:12 UTC our connection to the Northwind partner lab has been failing, for all customers who use Northwind. Your requests are correct; the same requests to our other partner labs work normally.',
      '',
      'Our engineering team is on it with the details from your requests. In the meantime, if patients can use another site, Meridian and Bayside are returning available slots near you.',
      '',
      'I will update you by 10:30 UTC, or sooner if it is resolved. I will check it myself with a fresh request before telling you it is fixed.'
    )
  },
  repair: { lessonIds: ['ap-p02-errors', 'ap-p01-journey'], repIds: ['ap-p01-status-owner'] },
  tags: ['500', 'dependency', 'escalation']
}

// ── A12 200 with a wrong filter ─────────────────────────────────────────────

const A12_KEY = 'kl_test_d97b1e3a5c0f2864'

const a12: AppliedCase = {
  id: 'a12-silent-wrong-filter',
  code: 'A12',
  unitIds: ['p02'],
  title: 'South clinic sees North clinic’s results',
  kind: 'api',
  difficulty: 3,
  minutes: 20,
  customerReport: md(
    'Subject: results from the wrong location!!',
    '',
    'Our South clinic’s inbox imports new results each morning with GET /v1/results?location=loc_south&updated_after=2026-12-01T00:00:00Z. Today the South team saw results that belong to our North clinic, and old results from November. The API returned 200 so it must be filtering wrongly on your side. This is a privacy issue, please treat it as urgent.',
    '',
    'Hannah, Willow Creek Medical Group'
  ),
  expectedBehavior: 'The request returns only loc_south results updated on or after 2026-12-01T00:00:00Z.',
  docs: md(
    '# Kestrel Labs API (synthetic) — List results',
    '',
    '`GET /v1/results` with these optional filters:',
    '',
    '| Query | Meaning |',
    '|---|---|',
    '| `location_id` | Only results for this location, e.g. `loc_south` |',
    '| `updated_since` | ISO 8601 UTC timestamp; results updated at or after it |',
    '| `status` | `partial` or `final` |',
    '',
    'Unknown query parameters are ignored (for forward compatibility). The response includes `applied_filters`, showing the filters that were actually applied.',
    '',
    KESTREL_AUTH_DOC
  ),
  evidence: [
    {
      id: 'req-1',
      label: 'Request log for this key, 2026-12-03',
      kind: 'request',
      text: '07:00:03Z GET /v1/results?location=loc_south&updated_after=2026-12-01T00:00:00Z → 200 (8 items, applied_filters={})  req_a12_1290'
    },
    {
      id: 'data-1',
      label: 'Results for this account (support console)',
      kind: 'data',
      text: md(
        'id        location   updated_at',
        'res_n101  loc_north  2026-11-20T09:00:00Z',
        'res_s102  loc_south  2026-11-25T14:30:00Z',
        'res_n103  loc_north  2026-12-01T08:10:00Z',
        'res_s104  loc_south  2026-12-01T00:00:00Z',
        'res_s105  loc_south  2026-12-02T11:45:00Z',
        'res_n106  loc_north  2026-12-02T16:20:00Z',
        'res_s107  loc_south  2026-12-03T06:05:00Z',
        'res_s108  loc_south  2026-11-30T23:59:59Z'
      )
    },
    { id: 'note-1', label: 'Account structure', kind: 'note', text: 'Willow Creek Medical Group is one account (team tm_willow) with two locations, loc_north and loc_south. One API key for the account.' }
  ],
  files: [
    server(`${PY_HEAD}
KEY = "${A12_KEY}"
ROWS = [
    ("res_n101", "loc_north", "2026-11-20T09:00:00Z"),
    ("res_s102", "loc_south", "2026-11-25T14:30:00Z"),
    ("res_n103", "loc_north", "2026-12-01T08:10:00Z"),
    ("res_s104", "loc_south", "2026-12-01T00:00:00Z"),
    ("res_s105", "loc_south", "2026-12-02T11:45:00Z"),
    ("res_n106", "loc_north", "2026-12-02T16:20:00Z"),
    ("res_s107", "loc_south", "2026-12-03T06:05:00Z"),
    ("res_s108", "loc_south", "2026-11-30T23:59:59Z"),
]
RESULTS = [{"id": i, "location_id": loc, "updated_at": ts, "status": "final"} for i, loc, ts in ROWS]


def handle(req):
    key, err = _bearer(req)
    if err or key != KEY:
        return _r(401, {"error": err or "invalid_api_key", "detail": "Send Authorization: Bearer <key>."}, "req_a12")
    if req["method"] != "GET" or req["path"].rstrip("/") != "/v1/results":
        return _r(404, {"error": "not_found", "detail": "No route " + req["method"] + " " + req["path"]}, "req_a12")
    q = req["query"]
    applied = {}
    items = list(RESULTS)
    if "location_id" in q:
        applied["location_id"] = q["location_id"]
        items = [r for r in items if r["location_id"] == q["location_id"]]
    if "updated_since" in q:
        ts = q["updated_since"]
        if len(ts) != 20 or not ts.endswith("Z") or ts[10] != "T":
            return _r(400, {"error": "invalid_parameter", "detail": "updated_since must be an ISO 8601 UTC timestamp like 2026-12-01T00:00:00Z"}, "req_a12")
        applied["updated_since"] = ts
        items = [r for r in items if r["updated_at"] >= ts]
    if "status" in q:
        applied["status"] = q["status"]
        items = [r for r in items if r["status"] == q["status"]]
    return _r(200, {"data": items, "applied_filters": applied, "has_more": False, "next_cursor": None}, "req_a12")
`)
  ],
  api: {
    start: { method: 'GET', path: '/v1/results', query: { location: 'loc_south', updated_after: '2026-12-01T00:00:00Z' }, headers: { Authorization: `Bearer ${A12_KEY}` } }
  },
  deliverables: [
    'The corrected request, and proof that every returned item matches the filter.',
    'Severity assessment: is this a cross-customer data leak or not? Cite evidence.',
    'A reply to Hannah that takes the privacy concern seriously and is precise.'
  ],
  hints: [
    'A 200 is not proof the filter worked. Look at `applied_filters` in the response.',
    'Compare the query parameter names with the docs table, letter by letter.',
    'note-1: whose data did the South team see? Same organisation or another customer?'
  ],
  checks: [
    {
      name: 'only South results updated since 1 Dec',
      check: `import json
r = api_send(REQUEST)
assert r['status'] == 200, r['status']
items = json.loads(r['body'])['data']
assert items and all(x['location_id'] == 'loc_south' for x in items), 'some results are not from loc_south'
assert all(x['updated_at'] >= '2026-12-01T00:00:00Z' for x in items), 'some results are older than 1 Dec'
assert sorted(x['id'] for x in items) == ['res_s104', 'res_s105', 'res_s107'], f"got {[x['id'] for x in items]}"`
    }
  ],
  diagnosis: {
    question: 'Why did the South inbox get North and November results?',
    options: [
      'Kestrel’s filtering is broken and leaks data between customers.',
      'The request uses parameter names the API does not know (`location`, `updated_after`), which are ignored, so the API returned every result for the account; `applied_filters` is empty.',
      'The South key has access to the North team.',
      'Timestamps are in the wrong timezone.'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'data-1', 'note-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Misnamed parameters silently ignored → unfiltered 200.', 'Notices `applied_filters: {}` in the response.'],
    evidence: ['req-1: 8 items, applied_filters empty.', 'data-1: exactly 3 South results since 1 Dec.', 'note-1: both locations are one customer, so no cross-customer exposure.'],
    resolution: ['Use location_id and updated_since.', 'Suggest the client asserts applied_filters (or every item’s location) before importing.', 'Notes the boundary: res_s104 at exactly 00:00:00Z is included (at or after).'],
    verification: ['Corrected request returns res_s104, res_s105, res_s107 only; all loc_south, all ≥ 1 Dec.'],
    communication: ['Takes privacy seriously but is accurate: no other organisation’s data; internal location mix-up; their own policy decides whether to record it.', 'Suggests clearing the wrongly imported items from the South inbox.', 'Product feedback: consider rejecting unknown parameters or warning in the response.'],
    time: ['15–20 minutes.']
  },
  secrets: [A12_KEY],
  solution: {
    summary:
      'Client request bug, no cross-customer leak. The documented filters are `location_id` and `updated_since`; the customer sends `location` and `updated_after`, which the API ignores (documented), so it returns all 8 results for the account with `applied_filters: {}`. Both locations belong to the same account (note-1), so no other organisation’s data was exposed. The corrected request returns exactly res_s104, res_s105, res_s107. Worth raising as product feedback: silently ignoring misspelled filters is risky with health data.',
    request: { method: 'GET', path: '/v1/results', query: { location_id: 'loc_south', updated_since: '2026-12-01T00:00:00Z' }, headers: { Authorization: `Bearer ${A12_KEY}` } },
    customerUpdate: md(
      'Hi Hannah,',
      '',
      'Thank you for flagging this straight away. I have looked into it and can confirm two things.',
      '',
      'First, no other organisation’s data was involved: every result returned belongs to your account (tm_willow); the South inbox received results from your own North location and from November.',
      '',
      'Second, the cause is the parameter names in the import request. Our filters are called `location_id` and `updated_since`; the request uses `location` and `updated_after`. Unknown parameters are ignored, so the API returned all of your account’s results. You can see this in the response: `applied_filters` is empty.',
      '',
      'Corrected request (I ran it: it returns only the three South results updated since 1 December):',
      '',
      '```',
      'GET /v1/results?location_id=loc_south&updated_since=2026-12-01T00:00:00Z',
      '```',
      '',
      'Please remove the North and November items from the South inbox, and you may want to record this under your internal privacy process. As a safeguard, your import can check that `applied_filters` contains the filters you sent before importing. I have also passed on feedback that silently ignoring a misspelled filter is easy to miss.'
    )
  },
  repair: { lessonIds: ['ap-p02-errors', 'ap-p02-reproduce'], repIds: ['ap-p02-curl-match', 'ap-p02-build-request'] },
  tags: ['200-but-wrong', 'filters', 'privacy']
}

export const CASES_API: AppliedCase[] = [a01, a02, a03, a04, a05, a06, a07, a08, a09, a10, a11, a12]
