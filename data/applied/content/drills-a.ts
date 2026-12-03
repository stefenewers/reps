import type { Section } from '@/lib/types'
import { debug, t } from '@/data/exercises/build'

/**
 * Bug drills A: daily 10-minute warm-ups (two a day) for "find the bug" rounds. Each drill is a small piece of
 * service code with one planted bug, a symptom (failing test, traceback or a short report), and a 1–3 line fix.
 * The first fifteen cover one pattern each; the second fifteen repeat the patterns in new domains.
 */

const p = (...lines: string[]) => lines.join('\n')

export const DRILLS_A: Section = {
  id: 'ap-drills-a',
  title: 'Bug drills A',
  summary:
    'Five-minute find-the-bug warm-ups: read a symptom, find the one wrong line in small service code, fix it. Builds fast recognition of the classic bug shapes.',
  exercises: [
    // 1. Off-by-one: pagination
    debug({
      id: 'ap-drill-a01',
      title: 'Page 1 starts at invoice 21',
      skills: ['debug_workflow', 'slicing'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Bug report from a customer: "Page 1 of my invoice list starts at invoice 21. I can never see my first 20 invoices."',
        '',
        'The failing test:',
        '```',
        'page_of(list(range(1, 46)), 1)',
        'expected [1, 2, 3, ..., 20]',
        'got      [21, 22, 23, ..., 40]',
        '```',
        'Pages are numbered from 1. Fix it.'
      ),
      brokenCode: `def page_of(items, page, per_page=20):
    """Return one page of items. Pages are numbered from 1."""
    start = page * per_page
    end = start + per_page
    return items[start:end]


def page_count(items, per_page=20):
    return (len(items) + per_page - 1) // per_page
`,
      solution: `def page_of(items, page, per_page=20):
    """Return one page of items. Pages are numbered from 1."""
    start = (page - 1) * per_page
    end = start + per_page
    return items[start:end]


def page_count(items, per_page=20):
    return (len(items) + per_page - 1) // per_page
`,
      tests: [
        t.eq('page_of(list(range(1, 46)), 1)', 'list(range(1, 21))', { name: 'page 1 starts at the first item' }),
        t.eq('page_of(list(range(1, 46)), 3)', '[41, 42, 43, 44, 45]', { name: 'the last page is partial' }),
        t.eq('page_of(list(range(1, 46)), 2, per_page=10)', 'list(range(11, 21))'),
        t.eq('page_count(list(range(1, 46)))', '3'),
        t.hidden('page_of(list(range(1, 46)), 4)', '[]'),
        t.hidden('page_of([], 1)', '[]')
      ],
      hints: [
        'Look at how the first index of a page is computed.',
        'Compare the start index for page 1 with the index of the first item (0).',
        'Pages count from 1 but indexes count from 0: `start = (page - 1) * per_page`.'
      ],
      explanation:
        'One-based page numbers meet zero-based indexes. Check the boundary by hand: page 1 must start at index 0. Slices are half-open (`items[start:end]` excludes `end`), so `end = start + per_page` is already right.'
    }),

    // 2. Flipped comparison: rate limit
    debug({
      id: 'ap-drill-a02',
      title: 'Six requests got through a limit of five',
      skills: ['debug_workflow', 'edge_cases'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'A load test sent 6 requests from one client within 50 seconds. All 6 were accepted. The docs promise at most 5 per minute.',
        '',
        '```',
        'allow_request([100, 110, 120, 130, 140], now=150)',
        'expected False',
        'got      True',
        '```',
        '`timestamps` are the client\'s earlier requests. Fix it.'
      ),
      brokenCode: `def allow_request(timestamps, now, limit=5, window=60):
    """Allow a new request if fewer than \`limit\` requests were made in the last \`window\` seconds."""
    recent = [ts for ts in timestamps if now - ts < window]
    if len(recent) <= limit:
        return True
    return False
`,
      solution: `def allow_request(timestamps, now, limit=5, window=60):
    """Allow a new request if fewer than \`limit\` requests were made in the last \`window\` seconds."""
    recent = [ts for ts in timestamps if now - ts < window]
    if len(recent) < limit:
        return True
    return False
`,
      tests: [
        t.eq('allow_request([100, 110, 120, 130, 140], now=150)', 'False', { name: 'the sixth request in a minute is refused' }),
        t.eq('allow_request([100, 110, 120, 130], now=150)', 'True', { name: 'the fifth request is allowed' }),
        t.eq('allow_request([10, 20, 30, 40, 50], now=150)', 'True', { name: 'old requests do not count' }),
        t.eq('allow_request([], now=150)', 'True'),
        t.hidden('allow_request([90, 100, 110, 120, 130], now=150)', 'True'),
        t.hidden('allow_request([95, 100, 110, 120, 130, 140], now=150, limit=10)', 'True')
      ],
      hints: [
        'The window filter looks right. Look at the comparison with `limit`.',
        'With 5 recent requests already made, should a new one be allowed? What does the comparison say?',
        'Allow only while fewer than `limit` were made: `len(recent) < limit`.'
      ],
      explanation:
        '"At most N" counted before adding the new item means `count < N`. Test the exact boundary (count == limit), because that is the only input where `<` and `<=` disagree.'
    }),

    // 3. Early return inside a loop: permissions
    debug({
      id: 'ap-drill-a03',
      title: 'Read-only user issued a refund',
      skills: ['debug_workflow', 'early_return'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Security review finding: a user with only `billing:read` issued a refund. The refund endpoint requires both `billing:read` and `billing:refund`.',
        '',
        '```',
        'can_access(["billing:read"], ["billing:read", "billing:refund"])',
        'expected False',
        'got      True',
        '```',
        'Fix it.'
      ),
      brokenCode: `def can_access(user_roles, required_roles):
    """True when the user has every role in required_roles."""
    for role in required_roles:
        if role not in user_roles:
            return False
        return True
    return True


def can_refund(user):
    return can_access(user["roles"], ["billing:read", "billing:refund"])
`,
      solution: `def can_access(user_roles, required_roles):
    """True when the user has every role in required_roles."""
    for role in required_roles:
        if role not in user_roles:
            return False
    return True


def can_refund(user):
    return can_access(user["roles"], ["billing:read", "billing:refund"])
`,
      tests: [
        t.eq('can_access(["billing:read"], ["billing:read", "billing:refund"])', 'False', { name: 'missing the second role is refused' }),
        t.eq('can_access(["billing:refund"], ["billing:read", "billing:refund"])', 'False'),
        t.eq('can_access(["billing:read", "billing:refund", "admin"], ["billing:read", "billing:refund"])', 'True'),
        t.eq('can_refund({"roles": ["billing:read"]})', 'False'),
        t.hidden('can_access([], [])', 'True'),
        t.hidden('can_access(["a", "b"], ["a", "b", "c"])', 'False')
      ],
      hints: [
        'Trace the loop with two required roles. How many roles does it actually check?',
        'Compare where each `return` sits with where the loop ends.',
        'The `return True` inside the loop ends it after the first role. Delete it; the one after the loop is enough.'
      ],
      explanation:
        'An "all of them" check may return False early, but True only after the loop has seen every item. A `return` inside the loop body that is not under an `if` means the loop never gets past its first item.'
    }),

    // 4. Integer vs float division: splitting a bill
    debug({
      id: 'ap-drill-a04',
      title: 'Receipt shows $33.333333333333336',
      skills: ['debug_workflow', 'edge_cases'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Support screenshot: a shared booking of $100.00 split three ways shows each guest owing "$33.333333333333336".',
        '',
        'Amounts are integer cents. The first guests pay any leftover cents.',
        '```',
        'split_evenly(10000, 3)',
        'expected [3334, 3333, 3333]',
        'got      [3334.3333333333335, 3333.3333333333335, 3333.3333333333335]',
        '```',
        'Fix it.'
      ),
      brokenCode: `def split_evenly(total_cents, people):
    """Split a bill into whole cents; the first people pay the leftover cents."""
    base = total_cents / people
    extra = total_cents % people
    return [base + 1 if i < extra else base for i in range(people)]
`,
      solution: `def split_evenly(total_cents, people):
    """Split a bill into whole cents; the first people pay the leftover cents."""
    base = total_cents // people
    extra = total_cents % people
    return [base + 1 if i < extra else base for i in range(people)]
`,
      tests: [
        t.eq('split_evenly(10000, 3)', '[3334, 3333, 3333]', { name: '$100 three ways' }),
        t.eq('split_evenly(9000, 3)', '[3000, 3000, 3000]'),
        t.eq('split_evenly(5, 1)', '[5]'),
        t.check('every share is whole cents and they add up', 'r = split_evenly(2599, 4)\nassert all(isinstance(x, int) for x in r), r\nassert sum(r) == 2599, r'),
        t.hidden('split_evenly(101, 4)', '[26, 25, 25, 25]')
      ],
      hints: [
        'The leftover logic with `%` is fine. Look at how `base` is computed.',
        'Compare the type of `10000 / 3` with the type of `10000 // 3`.',
        'Use floor division for whole cents: `base = total_cents // people`.'
      ],
      explanation:
        'In Python 3, `/` always returns a float, even for two ints. Money stays in integer cents: use `//` for the share and `%` for the remainder, then hand the remainder out one cent at a time so the shares add up exactly.'
    }),

    // 5. Mutable default argument: request headers
    debug({
      id: 'ap-drill-a05',
      title: 'Request went out with the wrong token',
      skills: ['debug_workflow', 'api_client'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Incident note: a request built for customer A was sent with customer B\'s API token. Both were built in the same worker process.',
        '',
        '```',
        'a = build_headers("tok_live_a")',
        'b = build_headers("tok_live_b")',
        'a["Authorization"]',
        'expected "Bearer tok_live_a"',
        'got      "Bearer tok_live_b"',
        '```',
        'Fix it.'
      ),
      brokenCode: `def build_headers(token, headers={}):
    """Headers for one API request. Callers may pass extra headers."""
    headers["Authorization"] = "Bearer " + token
    headers.setdefault("Accept", "application/json")
    return headers
`,
      solution: `def build_headers(token, headers=None):
    """Headers for one API request. Callers may pass extra headers."""
    headers = dict(headers or {})
    headers["Authorization"] = "Bearer " + token
    headers.setdefault("Accept", "application/json")
    return headers
`,
      tests: [
        t.check('each call gets its own headers', 'a = build_headers("tok_live_a")\nb = build_headers("tok_live_b")\nassert a["Authorization"] == "Bearer tok_live_a", a'),
        t.eq('build_headers("tok_1", {"Idempotency-Key": "ord_77"})', '{"Idempotency-Key": "ord_77", "Authorization": "Bearer tok_1", "Accept": "application/json"}'),
        t.eq('build_headers("tok_2")', '{"Authorization": "Bearer tok_2", "Accept": "application/json"}'),
        t.hidden('len(build_headers("tok_3"))', '2')
      ],
      hints: [
        'The function body looks fine. Look at the parameter list.',
        'Compare `a is b` after two calls with no `headers` argument. When is the default `{}` created?',
        'Default to `None` and make a fresh dict inside: `headers = dict(headers or {})`.'
      ],
      explanation:
        'A default value is built once, when `def` runs, and shared by every call that omits the argument. Mutable defaults (`[]`, `{}`, `set()`) leak state between calls. Use `None` and create the object inside the function.'
    }),

    // 6. Mutating a list while iterating: sessions
    debug({
      id: 'ap-drill-a06',
      title: 'Expired sessions still look active',
      skills: ['debug_workflow', 'list_iterate'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Nightly job log: `drop_expired: 3 sessions in, 2 out, expected 1`. Users who logged out yesterday still show as active.',
        '',
        '```',
        'ids(drop_expired([s1 expires 100, s2 expires 120, s3 expires 500], now=200))',
        'expected ["s3"]',
        'got      ["s2", "s3"]',
        '```',
        'Fix it.'
      ),
      brokenCode: `def drop_expired(sessions, now):
    """Remove sessions that expired at or before \`now\`. Returns the same list."""
    for s in sessions:
        if s["expires_at"] <= now:
            sessions.remove(s)
    return sessions


def ids(sessions):
    return [s["id"] for s in sessions]
`,
      solution: `def drop_expired(sessions, now):
    """Remove sessions that expired at or before \`now\`. Returns the same list."""
    for s in list(sessions):
        if s["expires_at"] <= now:
            sessions.remove(s)
    return sessions


def ids(sessions):
    return [s["id"] for s in sessions]
`,
      tests: [
        t.eq('ids(drop_expired([{"id": "s1", "expires_at": 100}, {"id": "s2", "expires_at": 120}, {"id": "s3", "expires_at": 500}], 200))', '["s3"]', { name: 'two expired sessions in a row' }),
        t.eq('ids(drop_expired([{"id": "s1", "expires_at": 100}, {"id": "s2", "expires_at": 900}], 200))', '["s2"]'),
        t.eq('ids(drop_expired([], 200))', '[]'),
        t.hidden('ids(drop_expired([{"id": "a", "expires_at": 1}, {"id": "b", "expires_at": 2}, {"id": "c", "expires_at": 3}, {"id": "d", "expires_at": 4}], 200))', '[]'),
        t.hidden('ids(drop_expired([{"id": "a", "expires_at": 300}, {"id": "b", "expires_at": 200}], 200))', '["a"]')
      ],
      hints: [
        'It works when expired sessions are not next to each other. What changes when two are adjacent?',
        'After `remove(s1)`, every item shifts left by one. Which index does the loop visit next?',
        'Loop over a copy so removals do not shift what you are iterating: `for s in list(sessions):`.'
      ],
      explanation:
        'Removing from a list while a `for` loop walks it shifts the remaining items, so the item after each removal is skipped. Iterate over a copy, or build a new list with a comprehension.'
    }),

    // 7. Shallow copy shared between objects: plan template
    debug({
      id: 'ap-drill-a07',
      title: 'Customer got a feature they never bought',
      skills: ['debug_workflow', 'dict_assign'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Account manager: "Birch Dental\'s new custom plan lists `sso`. Only Acme Clinics bought SSO, and their plan was created first."',
        '',
        '```',
        'custom_plan("Acme Clinics", ["sso"])',
        'custom_plan("Birch Dental", ["audit_log"])["features"]',
        'expected ["invoices", "reports", "audit_log"]',
        'got      ["invoices", "reports", "sso", "audit_log"]',
        '```',
        'Fix it.'
      ),
      brokenCode: `BASE_PLAN = {"name": "Starter", "seats": 3, "features": ["invoices", "reports"]}


def custom_plan(name, extra_features):
    """A copy of the base plan with a new name and extra features."""
    plan = dict(BASE_PLAN)
    plan["name"] = name
    plan["features"].extend(extra_features)
    return plan
`,
      solution: `BASE_PLAN = {"name": "Starter", "seats": 3, "features": ["invoices", "reports"]}


def custom_plan(name, extra_features):
    """A copy of the base plan with a new name and extra features."""
    plan = dict(BASE_PLAN)
    plan["name"] = name
    plan["features"] = plan["features"] + list(extra_features)
    return plan
`,
      tests: [
        t.check('plans do not share features', 'custom_plan("Acme Clinics", ["sso"])\nf = custom_plan("Birch Dental", ["audit_log"])["features"]\nassert f == ["invoices", "reports", "audit_log"], f'),
        t.check('the base plan is unchanged', 'custom_plan("Cedar Vets", ["api"])\nassert BASE_PLAN["features"] == ["invoices", "reports"], BASE_PLAN'),
        t.eq('custom_plan("Dune Labs", [])["name"]', '"Dune Labs"'),
        t.hidden('custom_plan("Elm Care", ["sso", "api"])["features"]', '["invoices", "reports", "sso", "api"]')
      ],
      hints: [
        'The name change does not leak between plans. The features change does. What is different about those two values?',
        'Compare `custom_plan("X", [])["features"] is BASE_PLAN["features"]`. What does `dict(...)` copy?',
        'Build a new list instead of extending the shared one: `plan["features"] = plan["features"] + list(extra_features)`.'
      ],
      explanation:
        '`dict(x)`, `x.copy()` and `list(x)` are shallow: the new container holds the same inner objects. Reassigning a key is safe; mutating an inner list or dict changes every copy. Copy the nested value, or use `copy.deepcopy`.'
    }),

    // 8. `is` vs `==`: sold-out badge
    debug({
      id: 'ap-drill-a08',
      title: 'Full 300-seat event not shown as sold out',
      skills: ['debug_workflow', 'conditionals'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Events team: "The 300-seat conference filled up yesterday, but its badge still says Few seats left. Our 50-seat workshop shows Sold out correctly."',
        '',
        '```',
        'event_badge([{"status": "confirmed"}] * 300, 300)',
        'expected "Sold out"',
        'got      "Few seats left"',
        '```',
        'Fix it.'
      ),
      brokenCode: `def confirmed_count(bookings):
    return len([b for b in bookings if b["status"] == "confirmed"])


def event_badge(bookings, capacity):
    taken = confirmed_count(bookings)
    if taken is capacity:
        return "Sold out"
    if capacity - taken <= 10:
        return "Few seats left"
    return "Open"
`,
      solution: `def confirmed_count(bookings):
    return len([b for b in bookings if b["status"] == "confirmed"])


def event_badge(bookings, capacity):
    taken = confirmed_count(bookings)
    if taken >= capacity:
        return "Sold out"
    if capacity - taken <= 10:
        return "Few seats left"
    return "Open"
`,
      tests: [
        t.eq('event_badge([{"status": "confirmed"}] * 300, 300)', '"Sold out"', { name: 'a full 300-seat event' }),
        t.eq('event_badge([{"status": "confirmed"}] * 50, 50)', '"Sold out"', { name: 'a full 50-seat workshop' }),
        t.eq('event_badge([{"status": "confirmed"}] * 295, 300)', '"Few seats left"'),
        t.eq('event_badge([{"status": "confirmed"}] * 3 + [{"status": "cancelled"}] * 4, 40)', '"Open"'),
        t.hidden('event_badge([{"status": "confirmed"}] * 1000, 1000)', '"Sold out"')
      ],
      hints: [
        'Why would 50 work and 300 not? Look at how `taken` and `capacity` are compared.',
        '`is` asks "same object?", `==` asks "same value?". Python reuses objects only for small ints (up to 256).',
        'Compare values: `if taken >= capacity:` (or `==`).'
      ],
      explanation:
        '`is` checks identity. It only seems to work for small ints and some strings because CPython caches them. Use `==` (or `>=`) for values, and keep `is` for `None`, `True` and `False`.'
    }),

    // 9. Falsy 0 treated as missing: quantity
    debug({
      id: 'ap-drill-a09',
      title: 'Removed gift wrap still charged',
      skills: ['debug_workflow', 'edge_cases'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer: "I removed the gift wrap from my cart (quantity 0) but I was still charged $4.50 for it."',
        '',
        'A line with no `qty` key means one item.',
        '```',
        'order_total_cents([{"sku": "MUG-01", "qty": 2, "unit_cents": 1200}, {"sku": "WRAP", "qty": 0, "unit_cents": 450}])',
        'expected 2400',
        'got      2850',
        '```',
        'Fix it.'
      ),
      brokenCode: `def line_total_cents(item):
    qty = item.get("qty") or 1
    return qty * item["unit_cents"]


def order_total_cents(items):
    return sum(line_total_cents(item) for item in items)
`,
      solution: `def line_total_cents(item):
    qty = item.get("qty", 1)
    return qty * item["unit_cents"]


def order_total_cents(items):
    return sum(line_total_cents(item) for item in items)
`,
      tests: [
        t.eq('order_total_cents([{"sku": "MUG-01", "qty": 2, "unit_cents": 1200}, {"sku": "WRAP", "qty": 0, "unit_cents": 450}])', '2400', { name: 'a zero-quantity line costs nothing' }),
        t.eq('line_total_cents({"sku": "TEE-M", "unit_cents": 1999})', '1999', { name: 'a missing qty means one' }),
        t.eq('line_total_cents({"sku": "TEE-M", "qty": 3, "unit_cents": 1999})', '5997'),
        t.eq('order_total_cents([])', '0'),
        t.hidden('line_total_cents({"sku": "WRAP", "qty": 0, "unit_cents": 450})', '0')
      ],
      hints: [
        'Only the zero-quantity line is wrong. Where does `qty` get its value?',
        'Evaluate `0 or 1` in your head. Which values does `or` replace?',
        'Default only when the key is missing: `qty = item.get("qty", 1)`.'
      ],
      explanation:
        '`x or default` replaces every falsy value: `0`, `""`, `[]`, `False` and `None`. When 0 or an empty string is a real answer, test for absence explicitly (`.get(key, default)` or `if x is None`).'
    }),

    // 10. dict.get with the wrong default: error counts
    debug({
      id: 'ap-drill-a10',
      title: 'TypeError in the error report job',
      skills: ['debug_workflow', 'frequency_map'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'The hourly 5xx report crashed:',
        '```',
        'Traceback (most recent call last):',
        '  File "jobs/error_report.py", line 18, in run',
        '    counts = errors_by_endpoint(lines)',
        '  File "report.py", line 6, in errors_by_endpoint',
        '    counts[path] = counts.get(path) + 1',
        'TypeError: unsupported operand type(s) for +: \'NoneType\' and \'int\'',
        '```',
        'Fix it.'
      ),
      brokenCode: `def errors_by_endpoint(log_lines):
    """Count 5xx responses per path. Each line is 'METHOD PATH STATUS'."""
    counts = {}
    for line in log_lines:
        method, path, status = line.split()
        if int(status) >= 500:
            counts[path] = counts.get(path) + 1
    return counts
`,
      solution: `def errors_by_endpoint(log_lines):
    """Count 5xx responses per path. Each line is 'METHOD PATH STATUS'."""
    counts = {}
    for line in log_lines:
        method, path, status = line.split()
        if int(status) >= 500:
            counts[path] = counts.get(path, 0) + 1
    return counts
`,
      tests: [
        t.eq('errors_by_endpoint(["GET /invoices 500", "POST /refunds 502", "GET /invoices 200", "GET /invoices 503"])', '{"/invoices": 2, "/refunds": 1}', { name: 'counts 5xx per path' }),
        t.eq('errors_by_endpoint(["GET /health 200", "GET /invoices 404"])', '{}'),
        t.eq('errors_by_endpoint([])', '{}'),
        t.hidden('errors_by_endpoint(["PUT /plans 500", "PUT /plans 500", "PUT /plans 500"])', '{"/plans": 3}')
      ],
      hints: [
        'The traceback names the line. Which value on it is `None`?',
        'What does `counts.get(path)` return the first time a path is seen?',
        'Give `.get` a starting count: `counts.get(path, 0) + 1`.'
      ],
      explanation:
        '`d.get(key)` returns `None` when the key is missing. For counters and sums, the default must be the identity for the operation: `0` for `+`, `[]` for appending, `""` for joining.'
    }),

    // 11. Wrong variable: invoice total
    debug({
      id: 'ap-drill-a11',
      title: 'Invoice total smaller than its subtotal',
      skills: ['debug_workflow', 'accumulator'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer email: "My invoice says subtotal $120.00, tax $9.90, total $49.90. That cannot be right."',
        '',
        '```',
        'invoice_summary([{"qty": 2, "unit_cents": 4000}, {"qty": 1, "unit_cents": 4000}], 825)["total"]',
        'expected 12990',
        'got      4990',
        '```',
        'Tax rates are in basis points: 825 means 8.25%. Fix it.'
      ),
      brokenCode: `def invoice_summary(lines, tax_rate_bp):
    """Subtotal, tax and total in cents. tax_rate_bp is basis points (825 = 8.25%)."""
    subtotal = 0
    for line in lines:
        line_total = line["qty"] * line["unit_cents"]
        subtotal += line_total
    tax = (subtotal * tax_rate_bp + 5000) // 10000
    total = subtotal + tax
    return {"subtotal": subtotal, "tax": tax, "total": line_total + tax}
`,
      solution: `def invoice_summary(lines, tax_rate_bp):
    """Subtotal, tax and total in cents. tax_rate_bp is basis points (825 = 8.25%)."""
    subtotal = 0
    for line in lines:
        line_total = line["qty"] * line["unit_cents"]
        subtotal += line_total
    tax = (subtotal * tax_rate_bp + 5000) // 10000
    total = subtotal + tax
    return {"subtotal": subtotal, "tax": tax, "total": total}
`,
      tests: [
        t.eq('invoice_summary([{"qty": 2, "unit_cents": 4000}, {"qty": 1, "unit_cents": 4000}], 825)', '{"subtotal": 12000, "tax": 990, "total": 12990}', { name: 'a two-line invoice' }),
        t.eq('invoice_summary([{"qty": 1, "unit_cents": 2500}], 0)', '{"subtotal": 2500, "tax": 0, "total": 2500}'),
        t.eq('invoice_summary([{"qty": 3, "unit_cents": 999}], 1000)["tax"]', '300'),
        t.hidden('invoice_summary([], 825)', '{"subtotal": 0, "tax": 0, "total": 0}')
      ],
      hints: [
        'Subtotal and tax are right; only the total is wrong. Find where the total is put into the result.',
        'Compare the names `total`, `subtotal` and `line_total`. Which one is used in the return?',
        'Return the variable you computed: `"total": total`.'
      ],
      explanation:
        'Similar names (`total`, `line_total`, `subtotal`) invite a mix-up. A loop variable like `line_total` keeps its last value after the loop, so the code runs instead of failing loudly. Single-line test data hides it; use two or more lines.'
    }),

    // 12. String vs int comparison: CSV quantities
    debug({
      id: 'ap-drill-a12',
      title: 'Largest order of the day is the wrong one',
      skills: ['debug_workflow', 'sort_key'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Ops: "The daily summary says the largest order was A-101 with 9 units. A-102 had 10 units."',
        '',
        '```',
        'largest_order("order_id,qty\\nA-101,9\\nA-102,10\\nA-103,4\\n")',
        'expected "A-102"',
        'got      "A-101"',
        '```',
        'Fix it.'
      ),
      brokenCode: `import csv
import io


def largest_order(csv_text):
    """The order_id with the largest qty in an export with columns order_id,qty."""
    rows = list(csv.DictReader(io.StringIO(csv_text)))
    best = max(rows, key=lambda r: r["qty"])
    return best["order_id"]
`,
      solution: `import csv
import io


def largest_order(csv_text):
    """The order_id with the largest qty in an export with columns order_id,qty."""
    rows = list(csv.DictReader(io.StringIO(csv_text)))
    best = max(rows, key=lambda r: int(r["qty"]))
    return best["order_id"]
`,
      tests: [
        t.eq('largest_order("order_id,qty\\nA-101,9\\nA-102,10\\nA-103,4\\n")', '"A-102"', { name: '10 is more than 9' }),
        t.eq('largest_order("order_id,qty\\nB-1,3\\nB-2,7\\n")', '"B-2"'),
        t.eq('largest_order("order_id,qty\\nC-9,1\\n")', '"C-9"'),
        t.hidden('largest_order("order_id,qty\\nD-1,250\\nD-2,1000\\nD-3,99\\n")', '"D-2"')
      ],
      hints: [
        'It is right when all quantities have the same number of digits. What type does `csv` give you?',
        'Compare `"9" > "10"` with `9 > 10`.',
        'Convert before comparing: `key=lambda r: int(r["qty"])`.'
      ],
      explanation:
        'CSV, query strings, headers and form fields are all text. Strings compare character by character, so `"9" > "10"`. Convert to numbers at the boundary, before any comparison, sort or sum.'
    }),

    // 13. Sort direction: inbox order
    debug({
      id: 'ap-drill-a13',
      title: 'Oldest ticket on top of the inbox',
      skills: ['debug_workflow', 'sort_key'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Support agent: "The inbox shows a ticket from last Tuesday at the top. Today\'s tickets are at the bottom. It should be newest first."',
        '',
        '```',
        'inbox(tickets)',
        'expected ["T-3", "T-2", "T-1"]',
        'got      ["T-1", "T-2", "T-3"]',
        '```',
        'Fix it.'
      ),
      brokenCode: `def inbox(tickets):
    """Ids of open tickets, newest first. created_at is ISO 8601 in UTC."""
    open_tickets = [tk for tk in tickets if tk["status"] == "open"]
    ordered = sorted(open_tickets, key=lambda tk: tk["created_at"])
    return [tk["id"] for tk in ordered]
`,
      solution: `def inbox(tickets):
    """Ids of open tickets, newest first. created_at is ISO 8601 in UTC."""
    open_tickets = [tk for tk in tickets if tk["status"] == "open"]
    ordered = sorted(open_tickets, key=lambda tk: tk["created_at"], reverse=True)
    return [tk["id"] for tk in ordered]
`,
      tests: [
        t.eq('inbox([{"id": "T-1", "status": "open", "created_at": "2026-11-24T09:00:00Z"}, {"id": "T-2", "status": "open", "created_at": "2026-12-02T14:10:00Z"}, {"id": "T-3", "status": "open", "created_at": "2026-12-03T08:45:00Z"}])', '["T-3", "T-2", "T-1"]', { name: 'newest first' }),
        t.eq('inbox([{"id": "T-4", "status": "closed", "created_at": "2026-12-03T10:00:00Z"}, {"id": "T-5", "status": "open", "created_at": "2026-12-01T10:00:00Z"}])', '["T-5"]'),
        t.eq('inbox([])', '[]'),
        t.hidden('inbox([{"id": "a", "status": "open", "created_at": "2026-12-03T10:00:00Z"}, {"id": "b", "status": "open", "created_at": "2026-12-03T11:00:00Z"}])', '["b", "a"]')
      ],
      hints: [
        'The filter is right; the order is exactly backwards. Look at the sort.',
        'Which order does `sorted` use by default, and which does the docstring ask for?',
        'Add `reverse=True` to the `sorted` call.'
      ],
      explanation:
        '`sorted` is ascending by default. "Newest first", "highest first" and "most recent" all mean descending: `reverse=True`, or negate a numeric key. ISO 8601 UTC strings in one format sort correctly as text.'
    }),

    // 14. Case / whitespace normalization: email lookup
    debug({
      id: 'ap-drill-a14',
      title: 'Sign-in says "no account" for a real user',
      skills: ['debug_workflow', 'string_methods'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer: "Password reset says there is no account for Ana.Lima@Example.com. I have used it for two years."',
        '',
        'Emails are stored lower-case. Mobile keyboards often add a trailing space.',
        '```',
        'find_account(ACCOUNTS, "Ana.Lima@Example.com ")',
        'expected "usr_101"',
        'got      None',
        '```',
        'Fix it.'
      ),
      brokenCode: `ACCOUNTS = [
    {"id": "usr_101", "email": "ana.lima@example.com"},
    {"id": "usr_102", "email": "dev.patel@example.com"},
]


def find_account(accounts, email):
    """The account id for an email address, or None."""
    for acct in accounts:
        if acct["email"] == email:
            return acct["id"]
    return None
`,
      solution: `ACCOUNTS = [
    {"id": "usr_101", "email": "ana.lima@example.com"},
    {"id": "usr_102", "email": "dev.patel@example.com"},
]


def find_account(accounts, email):
    """The account id for an email address, or None."""
    email = email.strip().lower()
    for acct in accounts:
        if acct["email"] == email:
            return acct["id"]
    return None
`,
      tests: [
        t.eq('find_account(ACCOUNTS, "Ana.Lima@Example.com ")', '"usr_101"', { name: 'mixed case and a trailing space' }),
        t.eq('find_account(ACCOUNTS, "dev.patel@example.com")', '"usr_102"'),
        t.eq('find_account(ACCOUNTS, "nobody@example.com")', 'None'),
        t.hidden('find_account(ACCOUNTS, "  DEV.PATEL@EXAMPLE.COM")', '"usr_102"')
      ],
      hints: [
        'Exact input works. Compare what the user typed with what is stored, character by character.',
        'The stored side is already lower-case and trimmed. The typed side is not.',
        'Normalize the input once before the loop: `email = email.strip().lower()`.'
      ],
      explanation:
        'User-typed identifiers (emails, coupon codes, tags, usernames) need the same normalization on both sides: usually `.strip().lower()`. Normalize once on the way in and store the normalized form.'
    }),

    // 15. Bare except returning a default: settings
    debug({
      id: 'ap-drill-a15',
      title: 'Custom timeout ignored for every account',
      skills: ['debug_workflow', 'api_client'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Customers report that their custom timeout is ignored. Every account behaves as if it were set to 30 seconds. No errors in the logs.',
        '',
        '```',
        'load_settings(\'{"retries": 5, "timeout": 10}\')',
        'expected {"retries": 5, "timeout": 10}',
        'got      {"retries": 3, "timeout": 30}',
        '```',
        'Invalid JSON should still fall back to the defaults. Fix it.'
      ),
      brokenCode: `import json

DEFAULTS = {"retries": 3, "timeout": 30}


def load_settings(raw):
    """Parse an account's settings JSON. Missing keys use defaults; invalid JSON uses all defaults."""
    try:
        data = json.loads(raw)
        return {"retries": data.get("retries", 3), "timeout": data["timeout_seconds"]}
    except:
        return dict(DEFAULTS)
`,
      solution: `import json

DEFAULTS = {"retries": 3, "timeout": 30}


def load_settings(raw):
    """Parse an account's settings JSON. Missing keys use defaults; invalid JSON uses all defaults."""
    try:
        data = json.loads(raw)
        return {"retries": data.get("retries", 3), "timeout": data.get("timeout", 30)}
    except json.JSONDecodeError:
        return dict(DEFAULTS)
`,
      tests: [
        t.eq('load_settings(\'{"retries": 5, "timeout": 10}\')', '{"retries": 5, "timeout": 10}', { name: 'custom values are used' }),
        t.eq('load_settings(\'{"retries": 1}\')', '{"retries": 1, "timeout": 30}', { name: 'a missing key uses its default' }),
        t.eq('load_settings("not json")', '{"retries": 3, "timeout": 30}', { name: 'invalid JSON uses all defaults' }),
        t.hidden('load_settings(\'{"timeout": 5}\')', '{"retries": 3, "timeout": 5}'),
        t.hidden('load_settings("")', '{"retries": 3, "timeout": 30}')
      ],
      hints: [
        'Valid JSON is returning the invalid-JSON answer. Something inside the `try` raises. Which exception does the `except` hide?',
        'Run the `try` body by hand with `{"retries": 5, "timeout": 10}`. Compare the key it reads with the key in the JSON.',
        'Read the right key with a default, `data.get("timeout", 30)`, and catch only `json.JSONDecodeError`.'
      ],
      explanation:
        'A bare `except:` (or `except Exception:`) turns every bug inside the `try` into the fallback value, silently. Catch only the exception you expect (`json.JSONDecodeError`, `KeyError`, `ValueError`) and keep the `try` body small.'
    }),

    // 16. Off-by-one: hotel nights
    debug({
      id: 'ap-drill-a16',
      title: 'Two-night stay charged for three',
      skills: ['debug_workflow', 'range'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Guest complaint: "I booked Dec 4 to Dec 6, two nights, and was charged for three."',
        '',
        '```',
        'stay_price_cents(date(2026, 12, 4), date(2026, 12, 6), 12900)',
        'expected 25800',
        'got      38700',
        '```',
        'A guest sleeps on the check-in date but not the check-out date. Fix it.'
      ),
      brokenCode: `from datetime import date, timedelta


def nights(check_in, check_out):
    """The dates a guest sleeps over: from check-in up to, not including, check-out."""
    count = (check_out - check_in).days
    return [check_in + timedelta(days=i) for i in range(count + 1)]


def stay_price_cents(check_in, check_out, nightly_cents):
    return len(nights(check_in, check_out)) * nightly_cents
`,
      solution: `from datetime import date, timedelta


def nights(check_in, check_out):
    """The dates a guest sleeps over: from check-in up to, not including, check-out."""
    count = (check_out - check_in).days
    return [check_in + timedelta(days=i) for i in range(count)]


def stay_price_cents(check_in, check_out, nightly_cents):
    return len(nights(check_in, check_out)) * nightly_cents
`,
      tests: [
        t.eq('stay_price_cents(date(2026, 12, 4), date(2026, 12, 6), 12900)', '25800', { name: 'two nights' }),
        t.eq('nights(date(2026, 12, 4), date(2026, 12, 6))', '[date(2026, 12, 4), date(2026, 12, 5)]'),
        t.eq('nights(date(2026, 12, 4), date(2026, 12, 4))', '[]', { name: 'same-day check-out has no nights' }),
        t.hidden('len(nights(date(2026, 12, 30), date(2027, 1, 2)))', '3'),
        t.hidden('stay_price_cents(date(2027, 2, 27), date(2027, 3, 1), 10000)', '20000')
      ],
      hints: [
        'One extra night every time. Look at how many dates `nights` produces.',
        'Dec 6 minus Dec 4 is 2 days. How many values does `range(2 + 1)` give?',
        'The range is already half-open: `range(count)`.'
      ],
      explanation:
        'Half-open ranges: `[start, end)` contains `end - start` items. Nights, billing periods, time slots and slices all work this way. A `+ 1` belongs only where both ends are included.'
    }),

    // 17. Flipped comparison: free shipping
    debug({
      id: 'ap-drill-a17',
      title: 'Charged shipping at exactly $50.00',
      skills: ['debug_workflow', 'conditionals'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer: "Your banner says free shipping on orders of $50 or more. My cart is exactly $50.00 and checkout added $6.95."',
        '',
        '```',
        'checkout_total(5000)',
        'expected 5000',
        'got      5695',
        '```',
        'Fix it.'
      ),
      brokenCode: `FREE_SHIPPING_CENTS = 5000
SHIPPING_CENTS = 695


def shipping_cents(subtotal_cents):
    """Orders of $50.00 or more ship free."""
    if subtotal_cents > FREE_SHIPPING_CENTS:
        return 0
    return SHIPPING_CENTS


def checkout_total(subtotal_cents):
    return subtotal_cents + shipping_cents(subtotal_cents)
`,
      solution: `FREE_SHIPPING_CENTS = 5000
SHIPPING_CENTS = 695


def shipping_cents(subtotal_cents):
    """Orders of $50.00 or more ship free."""
    if subtotal_cents >= FREE_SHIPPING_CENTS:
        return 0
    return SHIPPING_CENTS


def checkout_total(subtotal_cents):
    return subtotal_cents + shipping_cents(subtotal_cents)
`,
      tests: [
        t.eq('checkout_total(5000)', '5000', { name: 'exactly $50.00 ships free' }),
        t.eq('checkout_total(4999)', '5694'),
        t.eq('checkout_total(7250)', '7250'),
        t.hidden('shipping_cents(5001)', '0'),
        t.hidden('shipping_cents(0)', '695')
      ],
      hints: [
        '$49.99 and $72.50 are right. Only the exact threshold is wrong.',
        'Compare the words "or more" in the docstring with the operator in the `if`.',
        '"Or more" includes the threshold: `subtotal_cents >= FREE_SHIPPING_CENTS`.'
      ],
      explanation:
        'Translate the words exactly: "or more" / "at least" is `>=`, "over" / "more than" is `>`. Always test the threshold value itself; it is the only input where the two differ.'
    }),

    // 18. Early return inside a loop: import validation
    debug({
      id: 'ap-drill-a18',
      title: 'Import reports one error at a time',
      skills: ['debug_workflow', 'early_return'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer: "I fixed the error your import reported and re-uploaded. Now it reports a different row. Can you list every problem at once?"',
        '',
        '```',
        'validate_rows([{"sku": "", "price_cents": 500}, {"sku": "CUP-2", "price_cents": 800}, {"sku": "CUP-3", "price_cents": -1}])',
        'expected ["row 2: missing sku", "row 4: bad price"]',
        'got      ["row 2: missing sku"]',
        '```',
        'Row 1 of the file is the header. Fix it.'
      ),
      brokenCode: `def validate_rows(rows):
    """Every problem in an uploaded price list, one message per bad row."""
    errors = []
    for i, row in enumerate(rows, start=2):
        if not row.get("sku"):
            errors.append(f"row {i}: missing sku")
        elif row.get("price_cents", -1) < 0:
            errors.append(f"row {i}: bad price")
        return errors
    return errors
`,
      solution: `def validate_rows(rows):
    """Every problem in an uploaded price list, one message per bad row."""
    errors = []
    for i, row in enumerate(rows, start=2):
        if not row.get("sku"):
            errors.append(f"row {i}: missing sku")
        elif row.get("price_cents", -1) < 0:
            errors.append(f"row {i}: bad price")
    return errors
`,
      tests: [
        t.eq('validate_rows([{"sku": "", "price_cents": 500}, {"sku": "CUP-2", "price_cents": 800}, {"sku": "CUP-3", "price_cents": -1}])', '["row 2: missing sku", "row 4: bad price"]', { name: 'reports every bad row' }),
        t.eq('validate_rows([{"sku": "CUP-1", "price_cents": 500}, {"sku": "CUP-2"}])', '["row 3: bad price"]', { name: 'a bad row after a good one' }),
        t.eq('validate_rows([{"sku": "CUP-1", "price_cents": 0}])', '[]'),
        t.hidden('validate_rows([])', '[]'),
        t.hidden('validate_rows([{"price_cents": 1}, {"sku": "A"}, {"sku": "B", "price_cents": 2}])', '["row 2: missing sku", "row 3: bad price"]')
      ],
      hints: [
        'Only the first row is ever checked. Find what stops the loop.',
        'Compare the indentation of the two `return errors` lines.',
        'Remove the `return errors` inside the loop; return once, after every row is checked.'
      ],
      explanation:
        'A `return` at loop-body level ends the loop after one pass. For "collect all" functions, the only return belongs after the loop. Test with the bad row in second place, not first.'
    }),

    // 19. Money rounding: discount
    debug({
      id: 'ap-drill-a19',
      title: 'Quote is one cent below the price sheet',
      skills: ['debug_workflow', 'edge_cases'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Finance: "A $29.95 item at 15% off shows $25.45 on the quote. The price sheet rounds to the nearest cent and says $25.46."',
        '',
        '```',
        'discounted_cents(2995, 15)',
        'expected 2546',
        'got      2545',
        '```',
        'Halves round up. Fix it with integer arithmetic only.'
      ),
      brokenCode: `def discounted_cents(price_cents, percent_off):
    """Price after a percentage discount, rounded to the nearest cent (halves round up)."""
    kept = price_cents * (100 - percent_off)
    return kept // 100


def quote_cents(prices, percent_off):
    return sum(discounted_cents(p, percent_off) for p in prices)
`,
      solution: `def discounted_cents(price_cents, percent_off):
    """Price after a percentage discount, rounded to the nearest cent (halves round up)."""
    kept = price_cents * (100 - percent_off)
    return (kept + 50) // 100


def quote_cents(prices, percent_off):
    return sum(discounted_cents(p, percent_off) for p in prices)
`,
      tests: [
        t.eq('discounted_cents(2995, 15)', '2546', { name: '2545.75 rounds up' }),
        t.eq('discounted_cents(2000, 15)', '1700'),
        t.eq('discounted_cents(1999, 10)', '1799', { name: '1799.1 rounds down' }),
        t.eq('quote_cents([2995, 2000], 15)', '4246'),
        t.hidden('discounted_cents(1001, 50)', '501'),
        t.hidden('discounted_cents(1234, 0)', '1234')
      ],
      hints: [
        'The amount before dividing is right (254575 hundredths of a cent). Look at the division.',
        'What does `//` do with 2545.75: round or cut off?',
        'Add half the divisor before floor-dividing: `return (kept + 50) // 100`.'
      ],
      explanation:
        '`//` floors, which is truncation for positive amounts. To round half up in integers, add half the divisor first: `(x + d // 2) // d`. Avoid `round()` on floats for money: it rounds halves to even and floats are inexact.'
    }),

    // 20. Mutable default argument: shopping cart class
    debug({
      id: 'ap-drill-a20',
      title: 'New cart already has items in it',
      skills: ['debug_workflow', 'list_append'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Support ticket: "I opened the shop for the first time and my cart already had 2 mugs I never added."',
        '',
        '```',
        'a = Cart("cus_801"); a.add("MUG-01", 2)',
        'b = Cart("cus_802")',
        'b.count()',
        'expected 0',
        'got      2',
        '```',
        'Fix it.'
      ),
      brokenCode: `class Cart:
    def __init__(self, customer_id, items=[]):
        self.customer_id = customer_id
        self.items = items

    def add(self, sku, qty=1):
        self.items.append((sku, qty))

    def count(self):
        return sum(qty for _, qty in self.items)
`,
      solution: `class Cart:
    def __init__(self, customer_id, items=None):
        self.customer_id = customer_id
        self.items = [] if items is None else list(items)

    def add(self, sku, qty=1):
        self.items.append((sku, qty))

    def count(self):
        return sum(qty for _, qty in self.items)
`,
      tests: [
        t.check('a new cart starts empty', 'a = Cart("cus_801")\na.add("MUG-01", 2)\nb = Cart("cus_802")\nassert b.count() == 0, b.items'),
        t.check('a cart counts its own items', 'c = Cart("cus_803")\nc.add("TEE-M")\nc.add("CAP-1", 3)\nassert c.count() == 4, c.items'),
        t.eq('Cart("cus_804", [("PEN-5", 5)]).count()', '5'),
        t.hidden('Cart("cus_805").items', '[]')
      ],
      hints: [
        'Each cart works on its own; two carts interfere. What could two `Cart` objects share?',
        'Check `Cart("x").items is Cart("y").items`. When is the default `[]` created?',
        'Default to `None` and build a new list: `self.items = [] if items is None else list(items)`.'
      ],
      explanation:
        'Mutable defaults are evaluated once at `def` time, and `__init__` is no exception: every instance created without `items` shares one list. Default to `None` and create the list inside.'
    }),

    // 21. Mutating a dict while iterating: cache sweep
    debug({
      id: 'ap-drill-a21',
      title: 'Cache sweep job crashes',
      skills: ['debug_workflow', 'dict_items'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'The cache sweep job fails every run, but only when something has expired:',
        '```',
        'Traceback (most recent call last):',
        '  File "jobs/cache_sweep.py", line 41, in run',
        '    removed = prune(cache, now)',
        '  File "cache.py", line 4, in prune',
        '    for key in cache:',
        'RuntimeError: dictionary changed size during iteration',
        '```',
        'Fix it.'
      ),
      brokenCode: `def prune(cache, now):
    """Delete entries that expired at or before \`now\`. Return how many were removed."""
    removed = 0
    for key in cache:
        if cache[key]["expires_at"] <= now:
            del cache[key]
            removed += 1
    return removed
`,
      solution: `def prune(cache, now):
    """Delete entries that expired at or before \`now\`. Return how many were removed."""
    removed = 0
    for key in list(cache):
        if cache[key]["expires_at"] <= now:
            del cache[key]
            removed += 1
    return removed
`,
      tests: [
        t.check('removes expired entries', 'c = {"plan:acme": {"expires_at": 100}, "plan:birch": {"expires_at": 900}, "user:42": {"expires_at": 150}}\nassert prune(c, 200) == 2\nassert list(c) == ["plan:birch"], c'),
        t.eq('prune({"plan:acme": {"expires_at": 900}}, 200)', '0', { name: 'nothing expired' }),
        t.eq('prune({}, 200)', '0'),
        t.hidden('prune({"a": {"expires_at": 1}, "b": {"expires_at": 2}}, 200)', '2')
      ],
      hints: [
        'The traceback points at the `for` line, but the cause is inside the loop. What happens to `cache` there?',
        'A dict cannot change size while you iterate over it. What could you iterate over instead?',
        'Iterate over a snapshot of the keys: `for key in list(cache):`.'
      ],
      explanation:
        'Adding or deleting dict keys during iteration raises `RuntimeError`; with lists it silently skips items. Iterate over a snapshot (`list(d)`), or collect the keys to delete first and delete them after the loop.'
    }),

    // 22. Shallow copy shared between objects: room schedule
    debug({
      id: 'ap-drill-a22',
      title: 'Booking one room books them all',
      skills: ['debug_workflow', 'grid_nested'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Office manager: "I booked room 0 on Tuesday for Design. Now every room shows Design on Tuesday and Sales cannot book room 1."',
        '',
        '```',
        's = empty_schedule(3); book(s, 0, "tue", "Design")',
        'book(s, 1, "tue", "Sales")',
        'expected True',
        'got      False',
        '```',
        'Fix it.'
      ),
      brokenCode: `DAYS = ["mon", "tue", "wed", "thu", "fri"]


def empty_schedule(rooms):
    """One row per room, one slot per weekday; None means free."""
    return [[None] * len(DAYS)] * rooms


def book(schedule, room, day, team):
    col = DAYS.index(day)
    if schedule[room][col] is not None:
        return False
    schedule[room][col] = team
    return True
`,
      solution: `DAYS = ["mon", "tue", "wed", "thu", "fri"]


def empty_schedule(rooms):
    """One row per room, one slot per weekday; None means free."""
    return [[None] * len(DAYS) for _ in range(rooms)]


def book(schedule, room, day, team):
    col = DAYS.index(day)
    if schedule[room][col] is not None:
        return False
    schedule[room][col] = team
    return True
`,
      tests: [
        t.check('rooms are booked independently', 's = empty_schedule(3)\nassert book(s, 0, "tue", "Design") is True\nassert book(s, 1, "tue", "Sales") is True\nassert s[2] == [None] * 5, s'),
        t.check('a taken slot is refused', 's = empty_schedule(2)\nbook(s, 0, "wed", "Design")\nassert book(s, 0, "wed", "Ops") is False'),
        t.eq('empty_schedule(2)', '[[None] * 5, [None] * 5]'),
        t.hidden('empty_schedule(0)', '[]')
      ],
      hints: [
        'Booking works for a single room. With several rooms, one write shows up in every row. How are the rows created?',
        'Check `s[0] is s[1]` after `s = empty_schedule(3)`.',
        'Build a new row for each room: `[[None] * len(DAYS) for _ in range(rooms)]`.'
      ],
      explanation:
        '`[row] * n` repeats a reference to the same inner list n times. Multiplying a list of immutables (`[None] * 5`) is fine; for rows of a grid, use a comprehension so each row is a new list.'
    }),

    // 23. `is` vs `==`: role check on strings
    debug({
      id: 'ap-drill-a23',
      title: 'No admin can issue refunds',
      skills: ['debug_workflow', 'string_methods'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'After a change that normalizes stored roles, admins get "Refund not allowed". Users with a refund override still can refund.',
        '',
        '```',
        'can_refund({"role": "Admin"})',
        'expected True',
        'got      False',
        '```',
        'Fix it.'
      ),
      brokenCode: `ADMIN = "admin"


def normalize_role(raw):
    return raw.strip().lower()


def can_refund(user):
    role = normalize_role(user["role"])
    return role is ADMIN or user.get("refund_override", False)
`,
      solution: `ADMIN = "admin"


def normalize_role(raw):
    return raw.strip().lower()


def can_refund(user):
    role = normalize_role(user["role"])
    return role == ADMIN or user.get("refund_override", False)
`,
      tests: [
        t.eq('can_refund({"role": "Admin"})', 'True', { name: 'an admin can refund' }),
        t.eq('can_refund({"role": " ADMIN "})', 'True'),
        t.eq('can_refund({"role": "agent", "refund_override": True})', 'True'),
        t.eq('can_refund({"role": "agent"})', 'False'),
        t.hidden('can_refund({"role": "administrator"})', 'False')
      ],
      hints: [
        '`normalize_role("Admin")` returns `"admin"`, yet the check fails. Look at the comparison operator.',
        'Compare `normalize_role("Admin") == ADMIN` with `normalize_role("Admin") is ADMIN`.',
        'Compare strings by value: `role == ADMIN`.'
      ],
      explanation:
        '`is` asks whether two names point to the same object. `.lower()` and `.strip()` build new strings, so identity fails even when the text matches. Use `==` for strings and numbers; `is` only for `None`, `True`, `False`.'
    }),

    // 24. Falsy 0 treated as missing: balance label
    debug({
      id: 'ap-drill-a24',
      title: 'Paid-up customers see "Balance unavailable"',
      skills: ['debug_workflow', 'edge_cases'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Several tickets this week: "My account page says Balance unavailable." All of these customers have paid in full.',
        '',
        '```',
        'balance_label({"balance_cents": 0})',
        'expected "$0.00"',
        'got      "Balance unavailable"',
        '```',
        '`None` means the balance has not loaded yet. Fix it.'
      ),
      brokenCode: `def balance_label(account):
    """The balance in dollars, or 'Balance unavailable' if it has not loaded (None)."""
    cents = account.get("balance_cents")
    if not cents:
        return "Balance unavailable"
    sign = "-" if cents < 0 else ""
    return "%s$%d.%02d" % (sign, abs(cents) // 100, abs(cents) % 100)
`,
      solution: `def balance_label(account):
    """The balance in dollars, or 'Balance unavailable' if it has not loaded (None)."""
    cents = account.get("balance_cents")
    if cents is None:
        return "Balance unavailable"
    sign = "-" if cents < 0 else ""
    return "%s$%d.%02d" % (sign, abs(cents) // 100, abs(cents) % 100)
`,
      tests: [
        t.eq('balance_label({"balance_cents": 0})', '"$0.00"', { name: 'a zero balance is a balance' }),
        t.eq('balance_label({"balance_cents": 12345})', '"$123.45"'),
        t.eq('balance_label({"balance_cents": -550})', '"-$5.50"'),
        t.eq('balance_label({})', '"Balance unavailable"'),
        t.hidden('balance_label({"balance_cents": None})', '"Balance unavailable"')
      ],
      hints: [
        'Every affected customer has a balance of exactly 0. Which check treats 0 like "not loaded"?',
        'Compare `not 0` with `0 is None`.',
        'Test for the missing value itself: `if cents is None:`.'
      ],
      explanation:
        '`if not x` is true for `None` and also for `0`, `""`, `[]` and `{}`. When zero or empty is a valid value (balances, counts, discounts, blank notes), check `is None` explicitly.'
    }),

    // 25. dict.get with the wrong default: plan limits
    debug({
      id: 'ap-drill-a25',
      title: 'Usage endpoint 500s for legacy accounts',
      skills: ['debug_workflow', 'dict_get'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Accounts migrated from the old system have no `plan` field. Their usage page fails with a 500:',
        '```',
        '  File "usage.py", line 6, in over_limit',
        '    return account["api_calls_this_month"] > limit',
        'TypeError: \'>\' not supported between instances of \'int\' and \'str\'',
        '```',
        'An account with no plan, or an unknown plan, gets the free plan\'s limit. Fix it.'
      ),
      brokenCode: `PLAN_LIMITS = {"free": 100, "team": 5000, "business": 50000}


def over_limit(account):
    """True when the account used more API calls this month than its plan allows."""
    limit = PLAN_LIMITS.get(account.get("plan"), "free")
    return account["api_calls_this_month"] > limit
`,
      solution: `PLAN_LIMITS = {"free": 100, "team": 5000, "business": 50000}


def over_limit(account):
    """True when the account used more API calls this month than its plan allows."""
    limit = PLAN_LIMITS.get(account.get("plan"), PLAN_LIMITS["free"])
    return account["api_calls_this_month"] > limit
`,
      tests: [
        t.eq('over_limit({"api_calls_this_month": 150})', 'True', { name: 'no plan uses the free limit' }),
        t.eq('over_limit({"plan": "team", "api_calls_this_month": 150})', 'False'),
        t.eq('over_limit({"plan": "free", "api_calls_this_month": 100})', 'False'),
        t.hidden('over_limit({"plan": "legacy_2019", "api_calls_this_month": 101})', 'True'),
        t.hidden('over_limit({"api_calls_this_month": 99})', 'False')
      ],
      hints: [
        'Accounts with a known plan work. Follow what `limit` becomes when `plan` is missing.',
        'Compare the default passed to `.get` with the values stored in `PLAN_LIMITS`. Are they the same kind of thing?',
        'The default should be a limit, not a plan name: `PLAN_LIMITS.get(account.get("plan"), PLAN_LIMITS["free"])`.'
      ],
      explanation:
        'The default in `d.get(key, default)` must have the same type as the dict\'s values. A key name as the default (`"free"`) is a common slip; it fails later, far from the lookup.'
    }),

    // 26. Wrong variable (leftover loop variable): ticket assignment
    debug({
      id: 'ap-drill-a26',
      title: 'Every new ticket goes to the same agent',
      skills: ['debug_workflow', 'for_loop'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Team lead: "Auto-assign always picks Ines, even when she has the most open tickets and Teo has none."',
        '',
        '```',
        'least_busy(["Mara", "Teo", "Ines"], [{"assignee": "Ines"}, {"assignee": "Ines"}, {"assignee": "Mara"}])',
        'expected "Teo"',
        'got      "Ines"',
        '```',
        'Fix it.'
      ),
      brokenCode: `def least_busy(agents, open_tickets):
    """The agent with the fewest open tickets; ties go to the earlier agent in the list."""
    load = {}
    for agent in agents:
        load[agent] = 0
    for ticket in open_tickets:
        load[ticket["assignee"]] += 1
    best = None
    for name in agents:
        if best is None or load[name] < load[best]:
            best = agent
    return best
`,
      solution: `def least_busy(agents, open_tickets):
    """The agent with the fewest open tickets; ties go to the earlier agent in the list."""
    load = {}
    for agent in agents:
        load[agent] = 0
    for ticket in open_tickets:
        load[ticket["assignee"]] += 1
    best = None
    for name in agents:
        if best is None or load[name] < load[best]:
            best = name
    return best
`,
      tests: [
        t.eq('least_busy(["Mara", "Teo", "Ines"], [{"assignee": "Ines"}, {"assignee": "Ines"}, {"assignee": "Mara"}])', '"Teo"', { name: 'picks the agent with no tickets' }),
        t.eq('least_busy(["Mara", "Teo", "Ines"], [{"assignee": "Mara"}, {"assignee": "Teo"}])', '"Ines"'),
        t.eq('least_busy(["Mara", "Teo"], [])', '"Mara"', { name: 'a tie goes to the first agent' }),
        t.hidden('least_busy(["Ana", "Bo", "Cy"], [{"assignee": "Bo"}, {"assignee": "Cy"}])', '"Ana"')
      ],
      hints: [
        'It always returns the last agent in the list. Which variable still holds the last agent after the first loop?',
        'Compare the loop variable of the last loop with the name assigned to `best`.',
        'Assign the current loop variable: `best = name`.'
      ],
      explanation:
        'Python loop variables outlive their loop, so a name from an earlier loop (`agent`) is still defined and the code runs without error. When a result is "always the last one", look for a leftover loop variable.'
    }),

    // 27. String vs int comparison: versions
    debug({
      id: 'ap-drill-a27',
      title: 'SDK 2.9.4 users not told to upgrade',
      skills: ['debug_workflow', 'string_methods'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Release manager: "We shipped SDK 2.10.0 last week. Customers on 2.9.4 never saw the upgrade banner. Customers on 2.8.1 also missed it."',
        '',
        '```',
        'needs_update("2.9.4", "2.10.0")',
        'expected True',
        'got      False',
        '```',
        'Fix it.'
      ),
      brokenCode: `def is_newer(candidate, current):
    """True when version \`candidate\` (like '2.10.1') is newer than \`current\`."""
    return candidate.split(".") > current.split(".")


def needs_update(installed, latest):
    return is_newer(latest, installed)
`,
      solution: `def is_newer(candidate, current):
    """True when version \`candidate\` (like '2.10.1') is newer than \`current\`."""
    return [int(x) for x in candidate.split(".")] > [int(x) for x in current.split(".")]


def needs_update(installed, latest):
    return is_newer(latest, installed)
`,
      tests: [
        t.eq('needs_update("2.9.4", "2.10.0")', 'True', { name: '2.10.0 is newer than 2.9.4' }),
        t.eq('needs_update("2.10.0", "2.10.0")', 'False'),
        t.eq('needs_update("1.2.3", "1.3.0")', 'True'),
        t.hidden('needs_update("10.0.0", "9.9.9")', 'False'),
        t.hidden('needs_update("2.8.1", "2.10.0")', 'True')
      ],
      hints: [
        'Splitting into parts is right. What type is each part?',
        'Compare `["2", "10", "0"] > ["2", "9", "4"]` with `[2, 10, 0] > [2, 9, 4]`.',
        'Convert each part to int before comparing: `[int(x) for x in candidate.split(".")]` (and the same for `current`).'
      ],
      explanation:
        'Strings compare character by character: `"10" < "9"`. Version numbers, invoice numbers and IDs with numeric parts need converting (or zero-padding) before comparing or sorting.'
    }),

    // 28. Sort tie-break: support queue
    debug({
      id: 'ap-drill-a28',
      title: 'Older ticket waits behind a newer one',
      skills: ['debug_workflow', 'sort_key'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Support lead: "Two P2 tickets in the queue. The one waiting since 08:15 sits below the one from 09:00. Our SLA says oldest first within a priority."',
        '',
        '```',
        'queue_order(tickets)',
        'expected ["T-2", "T-3", "T-1"]',
        'got      ["T-2", "T-1", "T-3"]',
        '```',
        'A higher `priority` number is more urgent. Fix it.'
      ),
      brokenCode: `def queue_order(tickets):
    """Ticket ids: highest priority first, then oldest first within a priority."""
    ordered = sorted(tickets, key=lambda tk: (tk["priority"], tk["created_at"]), reverse=True)
    return [tk["id"] for tk in ordered]
`,
      solution: `def queue_order(tickets):
    """Ticket ids: highest priority first, then oldest first within a priority."""
    ordered = sorted(tickets, key=lambda tk: (-tk["priority"], tk["created_at"]))
    return [tk["id"] for tk in ordered]
`,
      tests: [
        t.eq('queue_order([{"id": "T-1", "priority": 2, "created_at": "2026-12-03T09:00:00Z"}, {"id": "T-2", "priority": 3, "created_at": "2026-12-03T09:30:00Z"}, {"id": "T-3", "priority": 2, "created_at": "2026-12-03T08:15:00Z"}])', '["T-2", "T-3", "T-1"]', { name: 'oldest first within a priority' }),
        t.eq('queue_order([{"id": "A", "priority": 1, "created_at": "2026-12-01T10:00:00Z"}, {"id": "B", "priority": 4, "created_at": "2026-12-03T10:00:00Z"}])', '["B", "A"]', { name: 'higher priority first' }),
        t.eq('queue_order([])', '[]'),
        t.hidden('queue_order([{"id": "x", "priority": 1, "created_at": "2026-12-03T12:00:00Z"}, {"id": "y", "priority": 1, "created_at": "2026-12-03T11:00:00Z"}, {"id": "z", "priority": 1, "created_at": "2026-12-03T10:00:00Z"}])', '["z", "y", "x"]')
      ],
      hints: [
        'Priorities come out in the right order; ties do not. What does `reverse=True` do to the second part of the key?',
        'You need priority descending but time ascending. One `reverse` flag cannot do both.',
        'Negate only the number and drop `reverse`: `key=lambda tk: (-tk["priority"], tk["created_at"])`.'
      ],
      explanation:
        '`reverse=True` flips every part of a tuple key. For mixed directions, negate the numeric parts you want descending, or sort twice (secondary key first, then primary), relying on sort stability.'
    }),

    // 29. Normalization: tag dedupe
    debug({
      id: 'ap-drill-a29',
      title: 'Ticket shows the same tag three times',
      skills: ['debug_workflow', 'set_membership'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Agent: "This ticket\'s sidebar shows billing, billing, refund, billing. Tagging rules count it three times in the billing report."',
        '',
        '```',
        'clean_tags(["Billing", "billing ", "refund", "BILLING"])',
        'expected ["billing", "refund"]',
        'got      ["billing", "billing", "refund", "billing"]',
        '```',
        'Fix it.'
      ),
      brokenCode: `def clean_tags(tags):
    """Tags in first-seen order without duplicates. Tags are trimmed and case-insensitive."""
    seen = set()
    out = []
    for tag in tags:
        if tag not in seen:
            seen.add(tag)
            out.append(tag.strip().lower())
    return out
`,
      solution: `def clean_tags(tags):
    """Tags in first-seen order without duplicates. Tags are trimmed and case-insensitive."""
    seen = set()
    out = []
    for tag in tags:
        tag = tag.strip().lower()
        if tag not in seen:
            seen.add(tag)
            out.append(tag)
    return out
`,
      tests: [
        t.eq('clean_tags(["Billing", "billing ", "refund", "BILLING"])', '["billing", "refund"]', { name: 'case and spaces do not make a new tag' }),
        t.eq('clean_tags(["refund", "refund"])', '["refund"]'),
        t.eq('clean_tags([])', '[]'),
        t.hidden('clean_tags(["  VIP", "vip", "Churn-Risk", "churn-risk "])', '["vip", "churn-risk"]')
      ],
      hints: [
        'The output is normalized, but duplicates get through. What goes into `seen`?',
        'Compare the value checked against `seen` with the value appended to `out`.',
        'Normalize first, then check and store that same value: `tag = tag.strip().lower()` at the top of the loop.'
      ],
      explanation:
        'Deduplicate on the normalized form. If you normalize only for output, the membership check still sees `"Billing"` and `"billing "` as different. Normalize once, then use that one value everywhere.'
    }),

    // 30. Broad except returning a default: timestamps
    debug({
      id: 'ap-drill-a30',
      title: 'Newest events from the new provider ignored',
      skills: ['debug_workflow', 'integrations'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Since we added a second shipping provider, "last update" on parcels is often stale. Logs show no errors.',
        '',
        '```',
        'latest_event([{"id": "evt_1", "at": "2026-12-03T09:00:00Z"}, {"id": "evt_2", "at": "2026-12-03T11:30:00+00:00"}])',
        'expected "evt_2"',
        'got      "evt_1"',
        '```',
        'Both providers send UTC times. Fix it.'
      ),
      brokenCode: `from datetime import datetime


def parse_ts(value):
    try:
        return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ")
    except Exception:
        return datetime(1970, 1, 1)


def latest_event(events):
    """Id of the most recent event. Times are UTC in ISO 8601, ending in Z or +00:00."""
    return max(events, key=lambda e: parse_ts(e["at"]))["id"]
`,
      solution: `from datetime import datetime


def parse_ts(value):
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return datetime(1970, 1, 1)


def latest_event(events):
    """Id of the most recent event. Times are UTC in ISO 8601, ending in Z or +00:00."""
    return max(events, key=lambda e: parse_ts(e["at"]))["id"]
`,
      tests: [
        t.eq('latest_event([{"id": "evt_1", "at": "2026-12-03T09:00:00Z"}, {"id": "evt_2", "at": "2026-12-03T11:30:00+00:00"}])', '"evt_2"', { name: 'a +00:00 time is parsed' }),
        t.eq('latest_event([{"id": "evt_3", "at": "2026-12-03T10:00:00Z"}, {"id": "evt_4", "at": "2026-12-02T10:00:00Z"}])', '"evt_3"'),
        t.eq('parse_ts("2026-12-03T11:30:00+00:00")', 'datetime(2026, 12, 3, 11, 30)'),
        t.hidden('latest_event([{"id": "a", "at": "garbage"}, {"id": "b", "at": "2026-01-01T00:00:00Z"}])', '"b"'),
        t.hidden('parse_ts("2026-12-03T11:30:00Z")', 'datetime(2026, 12, 3, 11, 30)')
      ],
      hints: [
        'Only "+00:00" times lose. What does `parse_ts` return for one, and why do the logs stay quiet?',
        'Compare the strptime format with `"2026-12-03T11:30:00+00:00"`. The `except` turns the mismatch into 1970.',
        'Parse both forms: `datetime.fromisoformat(value.replace("Z", "+00:00")).replace(tzinfo=None)`, and catch only `ValueError`.'
      ],
      explanation:
        'A broad `except` that returns a plausible value (epoch, 0, empty list) hides parse failures as wrong answers. Catch the specific exception, and log or count the fallbacks so a new input format shows up in monitoring.'
    })
  ]
}
