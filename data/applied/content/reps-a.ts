import type { Section } from '@/lib/types'
import { choice, code, debug, explain, output, t } from '@/data/exercises/build'

/**
 * Micro-reps for P01 (Web systems) and P02 (API consumer). Each is 2–6 minutes and practises one move from the
 * lessons ap-p01-* / ap-p02-*: classify a status, name the failing layer, read a header, parse JSON safely, build a
 * request, follow a cursor, bound a retry.
 */

const p01: Section = {
  id: 'ap-p01-reps-a',
  title: 'Web systems: layers, status codes, headers, JSON',
  summary: 'Name the failing layer from evidence, classify status codes, read headers and JSON bodies precisely.',
  exercises: [
    code({
      id: 'ap-p01-status-owner',
      title: 'Status code → whose move',
      skills: ['http_basics'],
      minutes: 4,
      prompt: [
        'Write `next_move(status)` that returns who acts next for an HTTP status code:',
        '',
        '- `None` (no HTTP response at all) → `"network"`',
        '- 200–299 → `"done"`, except **202** → `"wait"` (accepted, not finished)',
        '- **429** → `"slow down"`',
        '- any other 400–499 → `"fix request"`',
        '- 500–599 → `"server"`',
        '- anything else → `"unknown"`',
        '',
        '`next_move(404)` → `"fix request"`',
        '`next_move(None)` → `"network"`'
      ].join('\n'),
      starterCode: 'def next_move(status):\n    pass\n',
      solution: `def next_move(status):
    if status is None:
        return 'network'
    if status == 202:
        return 'wait'
    if 200 <= status < 300:
        return 'done'
    if status == 429:
        return 'slow down'
    if 400 <= status < 500:
        return 'fix request'
    if 500 <= status < 600:
        return 'server'
    return 'unknown'
`,
      tests: [
        t.eq('next_move(200)', "'done'"),
        t.eq('next_move(202)', "'wait'"),
        t.eq('next_move(422)', "'fix request'"),
        t.eq('next_move(429)', "'slow down'"),
        t.eq('next_move(503)', "'server'"),
        t.eq('next_move(None)', "'network'"),
        t.hidden('[next_move(s) for s in (201, 204, 401, 403, 404, 500, 302)]', "['done', 'done', 'fix request', 'fix request', 'fix request', 'server', 'unknown']")
      ],
      hints: ['Check `None` first: comparing None with a number raises an error.', 'Put the special cases (202, 429) before the ranges that contain them.']
    }),
    choice({
      id: 'ap-p01-layer-dns',
      title: 'Which layer: could not resolve host',
      skills: ['http_basics'],
      minutes: 2,
      prompt:
        'A customer’s script prints `curl: (6) Could not resolve host: api.kestrel-labs.exmaple`. They ask you to check our server logs for their request. What is the best response?',
      options: [
        'Search the server logs for their API key around that time.',
        'DNS failed because the host name is misspelled, so the request never reached our servers; ask them to fix the host and retry.',
        'Our TLS certificate expired; escalate to infrastructure.',
        'It is a rate limit; tell them to wait and retry.'
      ],
      answer: 1,
      explanation: '"Could not resolve host" is a DNS failure: no IP address, so no connection and no HTTP request. Server logs cannot contain it. The host has a typo ("exmaple").'
    }),
    choice({
      id: 'ap-p01-layer-render',
      title: 'Which layer: 200 but the page is wrong',
      skills: ['http_basics'],
      minutes: 2,
      prompt:
        'A user says their dashboard shows "0 results". The Network panel shows `GET /api/results?patient_ref=pt_test_004` → **200** with a body containing three results under `"data"`. Where is the failure most likely?',
      options: [
        'DNS: the browser could not find the server.',
        'The server: it returned the wrong status code.',
        'The client: the page reads the response incorrectly (for example, a different field name than `data`).',
        'Authentication: the user is not logged in.'
      ],
      answer: 2,
      explanation: 'The request reached the server and the body has the right data, so DNS, auth and the server worked. The bug is after the response arrives: the page’s code that reads and renders it.'
    }),
    code({
      id: 'ap-p01-header-get',
      title: 'Read a header case-insensitively',
      skills: ['http_basics'],
      minutes: 3,
      prompt: [
        'HTTP header names are case-insensitive. Write `get_header(headers, name, default=None)` that returns the value of `name` from the dict `headers` whatever the casing on either side, or `default` when it is absent.',
        '',
        '`get_header({"Retry-After": "30"}, "retry-after")` → `"30"`'
      ].join('\n'),
      starterCode: 'def get_header(headers, name, default=None):\n    return headers.get(name, default)\n',
      solution: `def get_header(headers, name, default=None):
    wanted = name.lower()
    for key, value in headers.items():
        if key.lower() == wanted:
            return value
    return default
`,
      tests: [
        t.eq('get_header({"Retry-After": "30"}, "retry-after")', "'30'"),
        t.eq('get_header({"x-request-id": "req_9"}, "X-Request-Id")', "'req_9'"),
        t.eq('get_header({}, "Retry-After")', 'None'),
        t.hidden('get_header({"Content-Type": "application/json"}, "ETag", "none")', "'none'")
      ],
      hints: ['Lower-case the name you want once, then compare it with each key lower-cased.']
    }),
    output({
      id: 'ap-p01-json-types',
      title: 'Predict: JSON to Python',
      skills: ['http_basics'],
      minutes: 2,
      prompt: 'Predict exactly what this prints.',
      code: `import json

body = '{"id": "res_7", "value": "5.4", "flagged": false, "reviewed_by": null, "units": ["mmol/L"]}'
r = json.loads(body)
print(type(r['value']).__name__, r['flagged'], r['reviewed_by'])
print('reviewed_by' in r, r.get('notes', 'absent'), len(r['units']))`,
      expectedOutput: 'str False None\nTrue absent 1',
      explanation: '`"5.4"` is quoted, so it stays a string. `false` → False, `null` → None. The key `reviewed_by` exists (its value is None); `notes` does not, so `.get` returns the default.'
    }),
    explain({
      id: 'ap-p01-form-trace',
      title: 'Trace a form submission',
      skills: ['http_basics', 'support_comms'],
      minutes: 5,
      prompt:
        'A clinic administrator says: "When I press Save on the new-patient form nothing happens." List, in order, the layers the click passes through. For each layer, say what evidence you would ask for. Then say how that evidence changes who acts next.',
      rubric: [
        'Names the layers in order: page/JavaScript, DNS, TLS/connection, HTTP request, server (auth, validation, database), response, rendering.',
        'Asks for the Network panel (or a redacted HAR): is there a request, what status, what body.',
        'No request → frontend; no status → network/DNS/TLS; 4xx → request content or permissions; 5xx → our side; 2xx → rendering.',
        'Mentions redacting headers/cookies and not collecting patient data unnecessarily.'
      ]
    })
  ]
}

const p02: Section = {
  id: 'ap-p02-reps-a',
  title: 'API consumer: build, parse, paginate, retry',
  summary: 'Build correct requests, tell 401 from 403, parse responses safely, follow cursors and bound retries.',
  exercises: [
    code({
      id: 'ap-p02-build-request',
      title: 'Build a request dict',
      skills: ['api_client'],
      minutes: 4,
      prompt: [
        'The docs say: list results with `GET /v1/results`, auth header `Authorization: Bearer <key>`, query parameters `patient_ref` (required) and `limit` (optional, as a string).',
        '',
        'Write `build_request(api_key, patient_ref, limit=None)` that returns a dict with keys `method`, `path`, `query` and `headers`. Leave `limit` out of `query` entirely when it is None. Query values are strings.'
      ].join('\n'),
      starterCode: "def build_request(api_key, patient_ref, limit=None):\n    return {'method': 'GET', 'path': '/v1/results'}\n",
      solution: `def build_request(api_key, patient_ref, limit=None):
    query = {'patient_ref': patient_ref}
    if limit is not None:
        query['limit'] = str(limit)
    return {
        'method': 'GET',
        'path': '/v1/results',
        'query': query,
        'headers': {'Authorization': f'Bearer {api_key}'},
    }
`,
      tests: [
        t.eq("build_request('k1', 'pt_1')['query']", "{'patient_ref': 'pt_1'}"),
        t.eq("build_request('k1', 'pt_1', 20)['query']", "{'patient_ref': 'pt_1', 'limit': '20'}"),
        t.eq("build_request('k1', 'pt_1')['headers']", "{'Authorization': 'Bearer k1'}"),
        t.hidden("build_request('k2', 'pt_9', 0)['query']['limit']", "'0'")
      ],
      hints: ['`0` is a valid limit; test `is not None`, not truthiness.', 'Bearer auth is the word Bearer, a space, then the key.']
    }),
    choice({
      id: 'ap-p02-401-403',
      title: '401 or 403?',
      skills: ['api_client'],
      minutes: 2,
      prompt:
        'A customer’s key works for `GET /v1/teams/tm_north/results`. With the same key, `GET /v1/teams/tm_east/results` returns 403 `{"error": "forbidden"}`. They ask you to "turn off the check" for their key. What is going on and what do you do?',
      options: [
        'Authentication failed: the key is invalid; send them a new key.',
        'Authorization: the key is valid but not allowed to read team tm_east; confirm which team they should access and have that team’s owner grant access or use that team’s key. Do not bypass the check.',
        'The API is down for tm_east; escalate as an outage.',
        'Rate limiting: tell them to retry later.'
      ],
      answer: 1,
      explanation: 'The same key succeeds elsewhere, so authentication works (not 401). 403 is a permission boundary between teams, which may protect health data. The fix is the right access, never a bypass.'
    }),
    code({
      id: 'ap-p02-safe-field',
      title: 'Missing vs null vs wrong type',
      skills: ['api_client', 'http_basics'],
      minutes: 4,
      prompt: [
        'Write `check_amount(payload)` for a payment JSON already parsed into a dict. Return:',
        '',
        '- `"missing"` if there is no `amount` key,',
        '- `"null"` if it is present but None,',
        '- `"wrong type"` if it is not an int (a bool counts as wrong type, so does `"4900"`),',
        '- otherwise the int itself.'
      ].join('\n'),
      starterCode: "def check_amount(payload):\n    return payload.get('amount') or 'missing'\n",
      solution: `def check_amount(payload):
    if 'amount' not in payload:
        return 'missing'
    value = payload['amount']
    if value is None:
        return 'null'
    if isinstance(value, bool) or not isinstance(value, int):
        return 'wrong type'
    return value
`,
      tests: [
        t.eq('check_amount({})', "'missing'"),
        t.eq("check_amount({'amount': None})", "'null'"),
        t.eq("check_amount({'amount': '4900'})", "'wrong type'"),
        t.eq("check_amount({'amount': 4900})", '4900'),
        t.hidden("check_amount({'amount': 0})", '0'),
        t.hidden("check_amount({'amount': True})", "'wrong type'")
      ],
      hints: ['`in` tells missing from present.', '`bool` is a subclass of `int` in Python, so test for bool first.', '0 is a valid amount: do not use `or`.']
    }),
    code({
      id: 'ap-p02-follow-cursor',
      title: 'Follow the cursor to the last page',
      skills: ['api_client'],
      minutes: 5,
      prompt: [
        '`fetch_page(cursor)` returns a dict like `{"data": [{"id": ...}, ...], "has_more": bool, "next_cursor": str | None}`. Call it with `None` for the first page.',
        '',
        'Write `collect_ids(fetch_page)` that returns every `id` in order across all pages. Stop when `has_more` is false. If a page repeats an id already seen (a misbehaving server), skip the duplicate. Stop after 100 pages at most, so a broken server cannot loop forever.'
      ].join('\n'),
      starterCode: `def collect_ids(fetch_page):
    page = fetch_page(None)
    return [item['id'] for item in page['data']]
`,
      solution: `def collect_ids(fetch_page):
    ids, seen, cursor = [], set(), None
    for _ in range(100):
        page = fetch_page(cursor)
        for item in page['data']:
            if item['id'] not in seen:
                seen.add(item['id'])
                ids.append(item['id'])
        if not page.get('has_more') or not page.get('next_cursor'):
            break
        cursor = page['next_cursor']
    return ids
`,
      tests: [
        t.check(
          'three pages',
          `P = {None: {'data': [{'id': 'a'}, {'id': 'b'}], 'has_more': True, 'next_cursor': 'c1'},
     'c1': {'data': [{'id': 'c'}, {'id': 'd'}], 'has_more': True, 'next_cursor': 'c2'},
     'c2': {'data': [{'id': 'e'}], 'has_more': False, 'next_cursor': None}}
assert collect_ids(lambda c: P[c]) == ['a', 'b', 'c', 'd', 'e'], collect_ids(lambda c: P[c])`
        ),
        t.check(
          'duplicates skipped',
          `P = {None: {'data': [{'id': 'a'}, {'id': 'b'}], 'has_more': True, 'next_cursor': 'c1'},
     'c1': {'data': [{'id': 'b'}, {'id': 'c'}], 'has_more': False, 'next_cursor': None}}
assert collect_ids(lambda c: P[c]) == ['a', 'b', 'c']`
        ),
        t.check(
          'bounded on a looping server',
          `calls = []
def bad(c):
    calls.append(c)
    return {'data': [{'id': 'x'}], 'has_more': True, 'next_cursor': 'again'}
assert collect_ids(bad) == ['x']
assert len(calls) <= 100`,
          true
        )
      ],
      hints: ['Keep a cursor variable that starts as None.', 'A `for _ in range(100)` loop is a simple bound.']
    }),
    code({
      id: 'ap-p02-backoff',
      title: 'Compute a bounded wait',
      skills: ['api_client', 'integrations'],
      minutes: 4,
      prompt: [
        'Write `wait_seconds(attempt, retry_after=None, base=1, cap=30)` for retry number `attempt` (0, 1, 2, …):',
        '',
        '- If `retry_after` (a header string like `"12"`) is given, wait that many seconds.',
        '- Otherwise exponential backoff: `base * 2 ** attempt`.',
        '- Either way, never more than `cap`. Return an int.'
      ].join('\n'),
      starterCode: 'def wait_seconds(attempt, retry_after=None, base=1, cap=30):\n    return base * 2 ** attempt\n',
      solution: `def wait_seconds(attempt, retry_after=None, base=1, cap=30):
    if retry_after is not None:
        wait = int(retry_after)
    else:
        wait = base * 2 ** attempt
    return min(wait, cap)
`,
      tests: [
        t.eq('[wait_seconds(a) for a in range(4)]', '[1, 2, 4, 8]'),
        t.eq('wait_seconds(0, retry_after="12")', '12'),
        t.eq('wait_seconds(10)', '30'),
        t.hidden('wait_seconds(2, retry_after="3600", cap=60)', '60')
      ],
      hints: ['Header values are strings: convert with int().', '`min(wait, cap)` applies the cap to both branches.']
    }),
    debug({
      id: 'ap-p02-retry-loop',
      title: 'Fix the runaway retry loop',
      skills: ['api_client', 'integrations'],
      minutes: 5,
      prompt: [
        '`call()` returns `(status, headers)`. `get_with_retry(call, sleep, max_retries=3)` should:',
        '',
        '- return the status as soon as it is not 429,',
        '- on 429, call `sleep(seconds)` with the `Retry-After` header value (int) and try again,',
        '- retry at most `max_retries` times; if it is still 429 after that, raise `RuntimeError`.',
        '',
        'The current code works in the happy case but never sleeps and never stops. Fix it.'
      ].join('\n'),
      brokenCode: `def get_with_retry(call, sleep, max_retries=3):
    status, headers = call()
    tries = 0
    while status == 429 and tries < 1000:
        tries += 1
        status, headers = call()
    return status
`,
      solution: `def get_with_retry(call, sleep, max_retries=3):
    status, headers = call()
    retries = 0
    while status == 429:
        if retries >= max_retries:
            raise RuntimeError('still rate limited after retries')
        sleep(int(headers.get('Retry-After', 1)))
        retries += 1
        status, headers = call()
    return status
`,
      tests: [
        t.check(
          'sleeps Retry-After, then succeeds',
          `seq = [(429, {'Retry-After': '2'}), (200, {})]
slept = []
assert get_with_retry(lambda: seq.pop(0), slept.append) == 200
assert slept == [2], slept`
        ),
        t.check(
          'gives up after max_retries',
          `calls = []
def always():
    calls.append(1)
    return 429, {'Retry-After': '1'}
slept = []
try:
    get_with_retry(always, slept.append, max_retries=3)
    raise AssertionError('should raise RuntimeError')
except RuntimeError:
    pass
assert len(calls) == 4, len(calls)
assert slept == [1, 1, 1]`
        )
      ],
      hints: ['Count retries and compare with max_retries before sleeping.', 'Headers are strings: `int(...)`.']
    }),
    choice({
      id: 'ap-p02-202',
      title: '202 Accepted',
      skills: ['api_client'],
      minutes: 2,
      prompt:
        '`POST /v1/lab-orders` returns **202** with `{"id": "lo_51", "status": "pending"}`. A second later `GET /v1/results?order_id=lo_51` returns an empty list. The customer resubmits the order twice. What should you tell them?',
      options: [
        'The order failed; resubmitting was correct.',
        '202 means accepted for processing, not finished. Check `GET /v1/lab-orders/lo_51` (or wait for the webhook) until the status is final; the resubmissions created two extra orders that should be cancelled.',
        'The API is down; wait for an incident update.',
        'They need a new API key.'
      ],
      answer: 1,
      explanation: 'An empty result a second after a 202 is expected: the work is asynchronous. Resubmitting creates duplicates. The next check is the order’s own status.'
    }),
    choice({
      id: 'ap-p02-curl-match',
      title: 'Which curl matches?',
      skills: ['api_client'],
      minutes: 3,
      prompt:
        'Docs: `GET https://api.sandbox.example.test/v1/results` with `Authorization: Bearer <key>` and query `location_id=loc_9`. Which curl reproduces it **and** keeps the key out of the command text?',
      options: [
        'curl "https://api.example.test/v1/results?location_id=loc_9" -H "Authorization: Bearer $API_KEY"',
        'curl "https://api.sandbox.example.test/v1/results?location=loc_9" -H "Authorization: Bearer $API_KEY"',
        'curl "https://api.sandbox.example.test/v1/results?location_id=loc_9" -H "Authorization: Bearer $API_KEY"',
        'curl -X POST "https://api.sandbox.example.test/v1/results" -d "location_id=loc_9" -H "Authorization: Bearer $API_KEY"'
      ],
      answer: 2,
      explanation: 'Option 1 hits production, option 2 misspells the parameter (it would be silently ignored), option 4 uses POST with a form body. Option 3 matches the docs and reads the key from an environment variable.'
    })
  ]
}

export const REPS_A: { unitId: string; section: Section }[] = [
  { unitId: 'p01', section: p01 },
  { unitId: 'p02', section: p02 }
]
