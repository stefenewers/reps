import type { Section } from '@/lib/types'
import { choice, debug, explain, output, t, write } from '@/data/exercises/build'

/**
 * Micro-reps for P03 (backend), P05 (frontend integration), P07 (integrations), P10 (practical assessment) and P11
 * (AI-assisted work). 2–6 minutes each, Python stdlib only. Lessons: data/applied/content/lessons-d.ts.
 */

const p = (...lines: string[]) => lines.join('\n')

const p03: Section = {
  id: 'ap-p03-reps-d',
  title: 'Backend: layers, validation, status codes',
  summary: 'Map failures to status codes, validate a request body, and put logic in the right layer.',
  exercises: [
    write({
      id: 'ap-p03-status-map',
      title: 'Exceptions become status codes',
      skills: ['backend_routes', 'http_basics'],
      minutes: 4,
      prompt: p(
        'The service raises these exceptions (already defined for you). Write `status_for(exc)` returning the HTTP status code the route should send:',
        '',
        '- `ValidationError` → 422, `NotFound` → 404, `Conflict` → 409, `Forbidden` → 403, `Unauthenticated` → 401',
        '- a subclass maps like its parent (e.g. `ParcelNotFound(NotFound)` → 404)',
        '- anything else → 500',
        '',
        'Examples: `status_for(NotFound("P9"))` → `404`, `status_for(ParcelNotFound("P9"))` → `404`, `status_for(KeyError("x"))` → `500`.'
      ),
      starterCode: p(
        'class ValidationError(Exception): pass',
        'class NotFound(Exception): pass',
        'class Conflict(Exception): pass',
        'class Forbidden(Exception): pass',
        'class Unauthenticated(Exception): pass',
        'class ParcelNotFound(NotFound): pass',
        '',
        '',
        'def status_for(exc):',
        '    pass',
        ''
      ),
      solution: p(
        'class ValidationError(Exception): pass',
        'class NotFound(Exception): pass',
        'class Conflict(Exception): pass',
        'class Forbidden(Exception): pass',
        'class Unauthenticated(Exception): pass',
        'class ParcelNotFound(NotFound): pass',
        '',
        'STATUS = [(ValidationError, 422), (NotFound, 404), (Conflict, 409), (Forbidden, 403), (Unauthenticated, 401)]',
        '',
        '',
        'def status_for(exc):',
        '    for kind, code in STATUS:',
        '        if isinstance(exc, kind):',
        '            return code',
        '    return 500',
        ''
      ),
      tests: [
        t.eq('status_for(ValidationError("weight"))', '422'),
        t.eq('status_for(NotFound("P9"))', '404'),
        t.eq('[status_for(Conflict()), status_for(Forbidden()), status_for(Unauthenticated())]', '[409, 403, 401]'),
        t.eq('status_for(ParcelNotFound("P9"))', '404', { name: 'a subclass maps like its parent' }),
        t.hidden('status_for(KeyError("x"))', '500'),
        t.hidden('status_for(ValueError("x"))', '500')
      ],
      hints: ['`isinstance(exc, NotFound)` is also true for subclasses of NotFound.', 'Loop over (class, code) pairs; fall through to 500.']
    }),
    write({
      id: 'ap-p03-validate-body',
      title: 'Validate a parcel body',
      skills: ['backend_routes', 'edge_cases'],
      minutes: 5,
      prompt: p(
        'Write `validate(body)` for `POST /parcels`. Return a list of error dicts `{"field": ..., "msg": ...}` in this order (empty list when valid):',
        '',
        '1. `recipient`: must be a non-blank string, else `"required"`.',
        '2. `weight_kg`: must be an int or float (not bool), else `"must be a number"`; if it is a number but not above 0 and at most 30, `"out of range"`.',
        '3. `service`: optional; if present it must be `"standard"` or `"express"`, else `"unknown service"`.',
        '',
        'Report every problem, not just the first.'
      ),
      starterCode: 'def validate(body):\n    errors = []\n    return errors\n',
      solution: p(
        'def validate(body):',
        '    errors = []',
        '    recipient = body.get("recipient")',
        '    if not isinstance(recipient, str) or not recipient.strip():',
        '        errors.append({"field": "recipient", "msg": "required"})',
        '    weight = body.get("weight_kg")',
        '    if isinstance(weight, bool) or not isinstance(weight, (int, float)):',
        '        errors.append({"field": "weight_kg", "msg": "must be a number"})',
        '    elif not 0 < weight <= 30:',
        '        errors.append({"field": "weight_kg", "msg": "out of range"})',
        '    if "service" in body and body["service"] not in ("standard", "express"):',
        '        errors.append({"field": "service", "msg": "unknown service"})',
        '    return errors',
        ''
      ),
      tests: [
        t.eq('validate({"recipient": "Ada", "weight_kg": 2})', '[]'),
        t.eq('validate({"recipient": "  ", "weight_kg": "2"})', '[{"field": "recipient", "msg": "required"}, {"field": "weight_kg", "msg": "must be a number"}]'),
        t.eq('validate({"recipient": "Ada", "weight_kg": 0})', '[{"field": "weight_kg", "msg": "out of range"}]'),
        t.eq('validate({"recipient": "Ada", "weight_kg": 30, "service": "overnight"})', '[{"field": "service", "msg": "unknown service"}]'),
        t.hidden('validate({"weight_kg": True})', '[{"field": "recipient", "msg": "required"}, {"field": "weight_kg", "msg": "must be a number"}]'),
        t.hidden('validate({"recipient": "Ada", "weight_kg": 30.01, "service": "express"})', '[{"field": "weight_kg", "msg": "out of range"}]')
      ],
      hints: ['`isinstance(True, int)` is True in Python: check bool first.', 'Check the type, and only if it is a number, the range (elif).']
    }),
    choice({
      id: 'ap-p03-which-layer',
      title: 'Which layer owns the bug?',
      skills: ['backend_routes', 'debug_workflow'],
      minutes: 2,
      prompt: 'Ticket: “`GET /parcels?status=delivered` with our key returns some parcels that belong to another organization.” The route passes `org_id` from the key to the service, and the service passes it to `repo.list(status, org_id)`. Which file do you open first?',
      code: p(
        'def list(self, status, org_id):',
        '    return self.con.execute(',
        '        "SELECT * FROM parcels WHERE status = ?", (status,)',
        '    ).fetchall()'
      ),
      options: [
        'The repository: the query ignores org_id, so every tenant’s rows match.',
        'The route: it should filter the JSON before returning it.',
        'The service: it should check each parcel’s org after loading it.',
        'The database: the parcels table needs an index on status.'
      ],
      answer: 0,
      explanation: 'The repository receives org_id and never uses it. The fix belongs in the query (`WHERE status = ? AND org_id = ?`), with a test that a second tenant’s parcels never appear. Filtering later works only until someone calls the repository from somewhere else.'
    })
  ]
}

const p05: Section = {
  id: 'ap-p05-reps-d',
  title: 'Frontend integration: fetch and the browser',
  summary: 'Spot what a fetch handler misses and read browser errors as layers.',
  exercises: [
    choice({
      id: 'ap-p05-fetch-miss',
      title: 'What does this fetch handler miss?',
      skills: ['http_basics', 'debug_workflow'],
      minutes: 3,
      prompt: 'A customer enters weight 0 and the page says “Created parcel undefined”. What is missing in the handler?',
      code: p(
        'async function create(body) {',
        '  try {',
        '    const response = await fetch("/parcels", {',
        '      method: "POST",',
        '      headers: { "Content-Type": "application/json" },',
        '      body: JSON.stringify(body),',
        '    })',
        '    const data = await response.json()',
        '    show(`Created parcel ${data.id}`)',
        '  } catch (err) {',
        '    show("Could not reach the server")',
        '  }',
        '}'
      ),
      options: [
        'A check of `response.ok` (or the status) before treating the body as a parcel: fetch does not throw on 422.',
        'An `await` before `JSON.stringify`.',
        'A CORS header on the request.',
        'The catch block should retry the request.'
      ],
      answer: 0,
      explanation: 'fetch resolves for any HTTP response, including 422 and 500; it rejects only when there is no response. The 422 body has `detail`, not `id`, so `data.id` is undefined. Add `if (!response.ok) { show the detail; return }`.'
    }),
    choice({
      id: 'ap-p05-cors-read',
      title: 'Read a CORS error',
      skills: ['http_basics', 'debug_workflow'],
      minutes: 3,
      prompt: p(
        'The page at `http://localhost:5500` calls `http://127.0.0.1:8000/parcels`. The console shows:',
        '',
        '`Access to fetch at "http://127.0.0.1:8000/parcels" from origin "http://localhost:5500" has been blocked by CORS policy: No "Access-Control-Allow-Origin" header is present.`',
        '',
        'The same request with curl returns 201. The server log shows `POST /parcels 201`. What is the most accurate diagnosis?'
      ),
      options: [
        'The server handled the request, but did not allow the page’s origin, so the browser hid the response from the page; add that exact origin to the API’s allowed origins.',
        'The API is down for browsers; restart the server.',
        'curl is wrong; the request never reached the server.',
        'The browser needs an API key header to pass CORS.'
      ],
      answer: 0,
      explanation: 'CORS is enforced by the browser on reading the response. The server log proves the POST arrived and succeeded (so the parcel was created). `localhost` and `127.0.0.1` are different origins. Allow the exact origin; do not allow `*` with credentials.'
    })
  ]
}

const p07: Section = {
  id: 'ap-p07-reps-d',
  title: 'Integrations: duplicates, time, retries, signatures',
  summary: 'Idempotent event handling, UTC comparisons, bounded backoff and webhook signature checks.',
  exercises: [
    debug({
      id: 'ap-p07-idempotent-apply',
      title: 'Payment events applied twice',
      skills: ['integrations', 'debug_workflow'],
      minutes: 4,
      prompt: p(
        '`apply_all(events)` folds payment events into balances per account. The provider delivers at least once, so the same event (same `id`) can appear more than once. A customer reports their balance is double the real amount.',
        '',
        'Make `apply_all` count each event id once. Keep the result a dict of account → balance.'
      ),
      brokenCode: p(
        'def apply_all(events):',
        '    balances = {}',
        '    for e in events:',
        '        balances[e["account"]] = balances.get(e["account"], 0) + e["amount"]',
        '    return balances',
        ''
      ),
      solution: p(
        'def apply_all(events):',
        '    balances = {}',
        '    seen = set()',
        '    for e in events:',
        '        if e["id"] in seen:',
        '            continue',
        '        seen.add(e["id"])',
        '        balances[e["account"]] = balances.get(e["account"], 0) + e["amount"]',
        '    return balances',
        ''
      ),
      tests: [
        t.eq('apply_all([{"id": "e1", "account": "a", "amount": 50}, {"id": "e1", "account": "a", "amount": 50}])', '{"a": 50}', { name: 'a redelivered event counts once' }),
        t.eq('apply_all([{"id": "e1", "account": "a", "amount": 50}, {"id": "e2", "account": "a", "amount": 50}])', '{"a": 100}', { name: 'two real payments of the same amount both count' }),
        t.eq('apply_all([])', '{}'),
        t.hidden('apply_all([{"id": "e1", "account": "a", "amount": 5}, {"id": "e2", "account": "b", "amount": 7}, {"id": "e1", "account": "a", "amount": 5}, {"id": "e3", "account": "a", "amount": -2}])', '{"a": 3, "b": 7}')
      ],
      hints: ['What identifies a delivery as “the same event”? Not the amount.', 'Keep a set of ids you have already applied.']
    }),
    output({
      id: 'ap-p07-utc-compare',
      title: 'Which event happened first?',
      skills: ['integrations', 'edge_cases'],
      minutes: 3,
      prompt: 'Two carrier events for the same parcel. Predict exactly what this prints.',
      code: p(
        'from datetime import datetime, timezone',
        '',
        'a = "2026-12-03T10:30:00+01:00"',
        'b = "2026-12-03T10:00:00+00:00"',
        'print(a > b)',
        'ta, tb = datetime.fromisoformat(a), datetime.fromisoformat(b)',
        'print(ta > tb)',
        'print(ta.astimezone(timezone.utc).strftime("%H:%M"))'
      ),
      expectedOutput: 'True\nFalse\n09:30',
      explanation: 'As text, "10:30" sorts after "10:00". As moments, 10:30 at +01:00 is 09:30 UTC, half an hour before b. Compare parsed, offset-aware datetimes, never ISO strings with different offsets.'
    }),
    write({
      id: 'ap-p07-backoff',
      title: 'A bounded retry schedule',
      skills: ['integrations', 'api_client'],
      minutes: 4,
      prompt: p(
        'Write `plan_retries(statuses, base=1, cap=8)`. `statuses` is the sequence of results of successive attempts (an HTTP status, or `None` for a timeout). Return the list of seconds slept before each retry.',
        '',
        '- Stop as soon as an attempt succeeds (2xx) or fails in a way a retry cannot fix (any 4xx except 429).',
        '- Retry after `None`, 429 and 5xx. The wait before retry k (k = 0, 1, 2, …) is `min(cap, base * 2**k)`.',
        '- At most 4 retries in total, even if more statuses are given.'
      ),
      starterCode: 'def plan_retries(statuses, base=1, cap=8):\n    sleeps = []\n    return sleeps\n',
      solution: p(
        'def plan_retries(statuses, base=1, cap=8):',
        '    sleeps = []',
        '    for status in statuses:',
        '        retryable = status is None or status == 429 or status >= 500',
        '        if not retryable or len(sleeps) == 4:',
        '            break',
        '        sleeps.append(min(cap, base * 2 ** len(sleeps)))',
        '    return sleeps',
        ''
      ),
      tests: [
        t.eq('plan_retries([503, 503, 200])', '[1, 2]'),
        t.eq('plan_retries([200])', '[]'),
        t.eq('plan_retries([422, 200])', '[]', { name: '422 is not retried' }),
        t.eq('plan_retries([None, 429, 500, 502, 503, 504, 200])', '[1, 2, 4, 8]', { name: 'at most 4 retries' }),
        t.hidden('plan_retries([500, 500, 500, 500], base=3, cap=10)', '[3, 6, 10, 10]'),
        t.hidden('plan_retries([429, 404, 200])', '[1]')
      ],
      hints: ['The number of sleeps so far is k.', 'Check “should I retry?” before appending, and stop at 4.']
    }),
    write({
      id: 'ap-p07-verify-signature',
      title: 'Verify a webhook signature',
      skills: ['integrations', 'http_basics'],
      minutes: 5,
      prompt: p(
        'The provider sends a header `Signature: t=<unix seconds>,v1=<hex>` where hex is HMAC-SHA256 (key = your secret) of `"<t>." + raw_body`. Write `verify(secret, header, raw_body, now)` returning `True` only if:',
        '',
        '- the header has both `t` and `v1` parts (anything malformed: `False`, never an exception),',
        '- `t` is within 300 seconds of `now`,',
        '- the signature matches, compared with `hmac.compare_digest`.',
        '',
        '`secret` and `raw_body` are `str`.',
        '',
        'Examples: `verify("whsec_demo", header_signed_at_1000, "{}", 1010)` → `True`, `verify("whsec_demo", "t=1000", "{}", 1000)` → `False` (no v1 part).'
      ),
      starterCode: 'import hashlib\nimport hmac\n\n\ndef verify(secret, header, raw_body, now):\n    pass\n',
      solution: p(
        'import hashlib',
        'import hmac',
        '',
        '',
        'def verify(secret, header, raw_body, now):',
        '    parts = {}',
        '    for item in (header or "").split(","):',
        '        key, sep, value = item.strip().partition("=")',
        '        if sep:',
        '            parts[key] = value',
        '    if "t" not in parts or "v1" not in parts or not parts["t"].isdigit():',
        '        return False',
        '    t = int(parts["t"])',
        '    if abs(now - t) > 300:',
        '        return False',
        '    expected = hmac.new(secret.encode(), (parts["t"] + "." + raw_body).encode(), hashlib.sha256).hexdigest()',
        '    return hmac.compare_digest(expected, parts["v1"])',
        ''
      ),
      tests: [
        t.check('a valid signature passes', p(
          'import hashlib, hmac',
          'def _mk(secret, t, body):',
          '    return "t=" + str(t) + ",v1=" + hmac.new(secret.encode(), (str(t) + "." + body).encode(), hashlib.sha256).hexdigest()',
          'assert verify("whsec_demo", _mk("whsec_demo", 1000, "{}"), "{}", 1010) is True'
        )),
        t.check('a changed body or wrong secret fails', p(
          'import hashlib, hmac',
          'def _mk(secret, t, body):',
          '    return "t=" + str(t) + ",v1=" + hmac.new(secret.encode(), (str(t) + "." + body).encode(), hashlib.sha256).hexdigest()',
          'assert verify("whsec_demo", _mk("whsec_demo", 1000, "{\\"a\\": 1}"), "{\\"a\\": 2}", 1000) is False',
          'assert verify("whsec_demo", _mk("other", 1000, "{}"), "{}", 1000) is False'
        )),
        t.check('an old timestamp fails', p(
          'import hashlib, hmac',
          'def _mk(secret, t, body):',
          '    return "t=" + str(t) + ",v1=" + hmac.new(secret.encode(), (str(t) + "." + body).encode(), hashlib.sha256).hexdigest()',
          'assert verify("whsec_demo", _mk("whsec_demo", 1000, "{}"), "{}", 1301) is False',
          'assert verify("whsec_demo", _mk("whsec_demo", 1000, "{}"), "{}", 1300) is True'
        )),
        t.check('malformed headers return False', p(
          'for bad in ("", None, "v1=abc", "t=1000", "t=abc,v1=00", "garbage"):',
          '    assert verify("whsec_demo", bad, "{}", 1000) is False, bad'
        ), true)
      ],
      hints: ['Split on "," then partition each part on "=".', 'Check the timestamp before computing the HMAC; return False for anything missing.']
    })
  ]
}

const p10: Section = {
  id: 'ap-p10-reps-d',
  title: 'Practical assessment habits',
  summary: 'Plan a level before typing and handle a rule change without breaking old checks.',
  exercises: [
    choice({
      id: 'ap-p10-first-move',
      title: 'The first five minutes',
      skills: ['support_comms', 'debug_workflow'],
      minutes: 2,
      prompt: 'A 60-minute build starts. Level 1 has six bullet points; you can already see a neat design that would also cover what level 3 might need. What do you do first?',
      options: [
        'Read all six bullets, write the method contracts and state in a comment, then make the plainest code pass the first check.',
        'Build the general design now so later levels are fast.',
        'Start coding the first bullet immediately and read the rest as you go.',
        'Write tests for every bullet before any code, including guesses about level 3.'
      ],
      answer: 0,
      explanation: 'Reading everything avoids rewrites when the last bullet changes the shape. Designing for unseen levels costs time you need later, and the next level may change the rule anyway. Plain code that passes, then refactor when a level demands it.'
    }),
    debug({
      id: 'ap-p10-rule-change',
      title: 'A rule change broke level 1',
      skills: ['debug_workflow', 'edge_cases'],
      minutes: 4,
      prompt: p(
        'Level 1: `price(weight_kg)` is 5 for parcels up to 2 kg, else 5 + 2 per extra started kg (2.5 kg → 7, 3 kg → 7, 3.1 kg → 9).',
        'Level 3 (rule change): express parcels cost double, via `price(weight_kg, express=False)`.',
        '',
        'Someone implemented level 3 and the level 1 checks now fail. Fix it so both levels pass.'
      ),
      brokenCode: p(
        'import math',
        '',
        '',
        'def price(weight_kg, express):',
        '    base = 5',
        '    if weight_kg > 2:',
        '        base += 2 * math.ceil(weight_kg - 2)',
        '    if express:',
        '        base *= 2',
        '    return base',
        ''
      ),
      solution: p(
        'import math',
        '',
        '',
        'def price(weight_kg, express=False):',
        '    base = 5',
        '    if weight_kg > 2:',
        '        base += 2 * math.ceil(weight_kg - 2)',
        '    if express:',
        '        base *= 2',
        '    return base',
        ''
      ),
      tests: [
        t.eq('[price(1), price(2), price(2.5), price(3), price(3.1)]', '[5, 5, 7, 7, 9]', { name: 'level 1 calls still work' }),
        t.eq('price(3, express=True)', '14'),
        t.eq('price(1, True)', '10'),
        t.hidden('price(10)', '21')
      ],
      hints: ['Level 1 calls `price(2.5)` with one argument.', 'Give the new parameter a default so old callers keep working.']
    })
  ]
}

const p11: Section = {
  id: 'ap-p11-reps-d',
  title: 'AI-assisted work: review and ground',
  summary: 'Catch the bug in a generated diff and write a grounded, safe prompt.',
  exercises: [
    debug({
      id: 'ap-p11-review-generated',
      title: 'Review a generated pagination fix',
      skills: ['debug_workflow', 'api_client'],
      minutes: 5,
      prompt: p(
        'An assistant wrote `fetch_all(get_page)` to collect every item from a cursor-paginated API. `get_page(cursor)` returns `{"items": [...], "next_cursor": str or None}`; the first call uses `cursor=None`. The generated code passed the assistant’s one-page example.',
        '',
        'Review it: make it return every item from every page exactly once, in order, and stop when `next_cursor` is None.'
      ),
      brokenCode: p(
        'def fetch_all(get_page):',
        '    items = []',
        '    page = get_page(None)',
        '    while page["next_cursor"]:',
        '        items.extend(page["items"])',
        '        page = get_page(page["next_cursor"])',
        '    return items',
        ''
      ),
      solution: p(
        'def fetch_all(get_page):',
        '    items = []',
        '    cursor = None',
        '    while True:',
        '        page = get_page(cursor)',
        '        items.extend(page["items"])',
        '        cursor = page["next_cursor"]',
        '        if not cursor:',
        '            return items',
        ''
      ),
      tests: [
        t.check('three pages, all items once', p(
          'PAGES = {None: {"items": [1, 2], "next_cursor": "c2"}, "c2": {"items": [3, 4], "next_cursor": "c3"}, "c3": {"items": [5], "next_cursor": None}}',
          'got = fetch_all(lambda c: PAGES[c])',
          'assert got == [1, 2, 3, 4, 5], got'
        )),
        t.check('a single page is not dropped', p(
          'got = fetch_all(lambda c: {"items": ["a"], "next_cursor": None})',
          'assert got == ["a"], got'
        )),
        t.check('an empty result', p(
          'got = fetch_all(lambda c: {"items": [], "next_cursor": None})',
          'assert got == [], got'
        ), true)
      ],
      hints: ['Trace it by hand with one page: what does the loop add?', 'Add the page’s items before deciding whether to stop.']
    }),
    explain({
      id: 'ap-p11-grounded-prompt',
      title: 'Write a grounded prompt',
      skills: ['support_comms', 'debug_workflow'],
      minutes: 5,
      prompt: p(
        'A customer writes: “Since this morning, our webhook endpoint rejects every event with `invalid signature`. Our key is `sk_live_4f…` and here is a log line with patient_name=…”.',
        '',
        'Write the prompt you would give an AI assistant to help find the cause in your receiver code. Then list two things you would check in whatever it proposes.'
      ),
      rubric: [
        'Removes the API key and the patient data (placeholders instead); never pastes them.',
        'Gives context: language/framework, how the signature is computed (raw body, timestamp, header format).',
        'States observed vs expected and the time it started (a deploy, a secret rotation, a framework upgrade?).',
        'Asks for a minimal diff plus a test that fails before and passes after, with an explanation of each line.',
        'Review plan: checks it verifies over the raw bytes and uses a constant-time compare; runs the test with a tampered body.'
      ]
    })
  ]
}

export const REPS_D: { unitId: string; section: Section }[] = [
  { unitId: 'p03', section: p03 },
  { unitId: 'p05', section: p05 },
  { unitId: 'p07', section: p07 },
  { unitId: 'p10', section: p10 },
  { unitId: 'p11', section: p11 }
]
