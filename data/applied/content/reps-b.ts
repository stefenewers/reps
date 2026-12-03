import type { Section, TestCase } from '@/lib/types'
import { choice, code, debug, explain, output, t, write } from '@/data/exercises/build'

/**
 * Micro-reps for P04 (Data) and P06 (Debug workflow). SQL reps run the learner's QUERY in an in-memory SQLite
 * database built inside the test, against the reference query, on a normal and an edge dataset.
 */

const py = String.raw

/** QUERY must return the same rows as the reference (any order) on each dataset. */
function sqlTests(solution: string, datasets: { name: string; ddl: string; hidden?: boolean }[]): TestCase[] {
  return datasets.map((d) =>
    t.check(
      d.name,
      [
        'import sqlite3 as _s',
        'def _rows(q, ddl):',
        "    _db = _s.connect(':memory:')",
        '    _db.executescript(ddl)',
        '    return sorted(_db.execute(q).fetchall(), key=repr)',
        `_ddl = ${JSON.stringify(d.ddl)}`,
        `_want = _rows(${JSON.stringify(solution)}, _ddl)`,
        '_got = _rows(QUERY, _ddl)',
        "assert _got == _want, f'got {_got}, expected {_want}'"
      ].join('\n'),
      d.hidden ?? false
    )
  )
}

const SQL_STARTER = 'QUERY = """\n\n"""\n'
const sqlSolution = (q: string) => `QUERY = """\n${q.trim()}\n"""\n`

// ── P04 ───────────────────────────────────────────────────────────────────────

const DUP_SOLUTION = `SELECT external_id, COUNT(*) FROM webhook_events
WHERE external_id IS NOT NULL
GROUP BY external_id
HAVING COUNT(*) > 1`
const DUP_DDL = 'CREATE TABLE webhook_events (id INTEGER PRIMARY KEY, account TEXT, external_id TEXT, type TEXT);'

const LATEST_SOLUTION = `SELECT parcel_id, status FROM (
  SELECT parcel_id, status,
         ROW_NUMBER() OVER (PARTITION BY parcel_id ORDER BY occurred_at DESC, id DESC) AS rn
  FROM events
) WHERE rn = 1`
const LATEST_DDL = 'CREATE TABLE events (id INTEGER PRIMARY KEY, parcel_id TEXT, status TEXT, occurred_at TEXT);'

const P04_REPS: Section = {
  id: 'ap-p04-reps-a',
  title: 'Data: joins, NULLs, duplicates and impact',
  summary: 'Predict what a join keeps, find duplicates, pick the latest event, and count affected customers correctly.',
  exercises: [
    output({
      id: 'ap-p04-left-join-nulls',
      title: 'Predict a LEFT JOIN with NULLs',
      skills: ['sql_investigation'],
      prompt: 'Predict exactly what this prints. Order 13 has no customer. Ben has no orders.',
      code: py`import sqlite3

db = sqlite3.connect(':memory:')
db.executescript("""
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER);
INSERT INTO customers VALUES (1, 'Ana'), (2, 'Ben'), (3, 'Cy');
INSERT INTO orders VALUES (10, 1), (11, 1), (12, 3), (13, NULL);
""")
rows = db.execute('''
SELECT c.name, COUNT(o.id)
FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.name ORDER BY c.name''').fetchall()
print(rows)
print(db.execute('SELECT COUNT(*) FROM customers c JOIN orders o ON o.customer_id = c.id').fetchone()[0])`,
      expectedOutput: "[('Ana', 2), ('Ben', 0), ('Cy', 1)]\n3",
      explanation: 'The LEFT JOIN keeps Ben with a NULL order, and COUNT(o.id) skips NULLs, so Ben gets 0. The inner join drops order 13 (no customer) and Ben, leaving 3 pairs.',
      difficulty: 2,
      minutes: 2
    }),
    output({
      id: 'ap-p04-null-logic',
      title: 'Predict NULL comparisons',
      skills: ['sql_investigation'],
      prompt: 'Predict the four printed lines. Two tickets have no priority (NULL).',
      code: py`import sqlite3

db = sqlite3.connect(':memory:')
db.executescript("""
CREATE TABLE tickets (id INTEGER PRIMARY KEY, priority TEXT);
INSERT INTO tickets VALUES (1, 'high'), (2, 'low'), (3, NULL), (4, NULL);
""")
print(db.execute("SELECT COUNT(*) FROM tickets WHERE priority <> 'high'").fetchone()[0])
print(db.execute("SELECT COUNT(*) FROM tickets WHERE priority IS NOT 'high'").fetchone()[0])
print(db.execute("SELECT COUNT(priority), COUNT(*) FROM tickets").fetchone())
print(db.execute("SELECT COUNT(*) FROM tickets WHERE priority NOT IN ('high', NULL)").fetchone()[0])`,
      expectedOutput: '1\n3\n(2, 4)\n0',
      explanation:
        "`<> 'high'` is unknown for NULL rows, so only 'low' counts. SQLite's `IS NOT` treats NULL as a value, so the NULLs count. COUNT(column) skips NULLs. `NOT IN` a list containing NULL is never true.",
      difficulty: 2,
      minutes: 2
    }),
    code({
      id: 'ap-p04-find-duplicates',
      title: 'Find duplicated webhook events',
      skills: ['sql_investigation', 'sql_aggregation'],
      prompt: `A provider retries webhooks with the same \`external_id\`. Return \`external_id\` and its number of copies for every event stored more than once.

Rows with a NULL \`external_id\` were added by hand and are never duplicates. Write the query between the triple quotes.

Table: \`webhook_events(id, account, external_id, type)\`.`,
      starterCode: SQL_STARTER,
      solution: sqlSolution(DUP_SOLUTION),
      tests: sqlTests(DUP_SOLUTION, [
        {
          name: 'retried events',
          ddl: `${DUP_DDL}
INSERT INTO webhook_events VALUES (1,'a','ev1','paid'),(2,'a','ev1','paid'),(3,'a','ev2','paid'),(4,'b','ev3','refund'),(5,'b','ev3','refund'),(6,'b','ev3','refund');`
        },
        {
          name: 'hidden: manual rows with NULL ids',
          hidden: true,
          ddl: `${DUP_DDL}
INSERT INTO webhook_events VALUES (1,'a',NULL,'note'),(2,'a',NULL,'note'),(3,'a','ev9','paid'),(4,'a','ev9','paid'),(5,'b','ev10','paid');`
        }
      ]),
      hints: ['GROUP BY the id that names one real event.', 'HAVING filters groups after counting.', 'GROUP BY puts all NULLs in one group: filter them out with WHERE first.'],
      difficulty: 2,
      minutes: 4
    }),
    choice({
      id: 'ap-p04-fanout-fix',
      title: 'Revenue counted three times',
      skills: ['sql_investigation'],
      prompt: 'This query reports $900 for an account with one $300 invoice that has three line items. Which change gives the right answer?',
      code: `SELECT i.account_id, SUM(i.total_cents)
FROM invoices i JOIN line_items li ON li.invoice_id = i.id
GROUP BY i.account_id`,
      options: [
        'Use SUM(DISTINCT i.total_cents)',
        'Drop the join to line_items and sum invoices alone',
        'Sum li.amount_cents instead of i.total_cents',
        'Use a LEFT JOIN instead of JOIN'
      ],
      answer: 1,
      explanation:
        'The join repeats each invoice once per line item. Summing invoices alone fixes it. SUM(DISTINCT) breaks when two invoices share a total. Line amounts can be before discounts. A LEFT JOIN still fans out.',
      difficulty: 2,
      minutes: 2
    }),
    code({
      id: 'ap-p04-latest-per-parcel',
      title: 'Current status of each parcel',
      skills: ['sql_investigation', 'sql_window'],
      prompt: `Return \`parcel_id, status\` for each parcel: the status of its latest event by \`occurred_at\`. If two events share \`occurred_at\`, the higher \`id\` wins.

Events can arrive late, so \`id\` order is not time order. Write the query between the triple quotes.

Table: \`events(id, parcel_id, status, occurred_at)\`.`,
      starterCode: SQL_STARTER,
      solution: sqlSolution(LATEST_SOLUTION),
      tests: sqlTests(LATEST_SOLUTION, [
        {
          name: 'late events',
          ddl: `${LATEST_DDL}
INSERT INTO events VALUES (1,'P1','in_transit','2026-11-29 09:00:00'),(2,'P1','delivered','2026-11-30 11:00:00'),(3,'P1','in_transit','2026-11-29 18:00:00'),(4,'P2','created','2026-11-30 08:00:00');`
        },
        {
          name: 'hidden: ties on occurred_at',
          hidden: true,
          ddl: `${LATEST_DDL}
INSERT INTO events VALUES (1,'A','exception','2026-11-30 12:00:00'),(2,'A','in_transit','2026-11-30 12:00:00'),(3,'B','delivered','2026-11-30 15:00:00'),(4,'B','out_for_delivery','2026-11-30 09:00:00');`
        }
      ]),
      hints: ['MAX(id) is the last event received, not the last one that happened.', 'ROW_NUMBER() OVER (PARTITION BY parcel_id ORDER BY occurred_at DESC, id DESC).', 'Wrap it in a subquery and keep rn = 1.'],
      difficulty: 3,
      minutes: 5
    }),
    write({
      id: 'ap-p04-count-affected',
      title: 'Count affected customers',
      skills: ['sql_investigation', 'edge_cases'],
      prompt: `Each label is a tuple \`(customer_id, created_at, is_test)\`, with \`created_at\` as \`'HH:MM'\` text. Return \`(customers, labels)\` affected in the window: distinct customers, then labels.

A label is affected when it is not a test (\`is_test == 0\`) and \`start <= created_at < end\`. The end is excluded because the fix shipped then.

Examples:
- \`affected([(1, '14:00', 0), (1, '14:30', 0), (2, '16:30', 0)], '14:00', '16:30')\` → \`(1, 2)\`
- \`affected([], '14:00', '16:30')\` → \`(0, 0)\``,
      solution: py`def affected(labels, start, end):
    hit = [(c, t) for c, t, is_test in labels if not is_test and start <= t < end]
    return (len({c for c, _ in hit}), len(hit))
`,
      tests: [
        t.eq("affected([(1, '14:00', 0), (1, '14:30', 0), (2, '16:30', 0)], '14:00', '16:30')", '(1, 2)'),
        t.eq("affected([], '14:00', '16:30')", '(0, 0)'),
        t.eq("affected([(5, '13:59', 0), (6, '15:00', 1), (7, '16:29', 0)], '14:00', '16:30')", '(1, 1)', { name: 'boundaries and test labels' }),
        t.hidden("affected([(1, '14:00', 0), (2, '14:00', 0), (1, '15:00', 0), (3, '16:30', 0)], '14:00', '16:30')", '(2, 3)')
      ],
      hints: ['Filter first: not a test, and inside the half-open window.', 'Count customers with a set; count labels with len.'],
      difficulty: 2,
      minutes: 4
    })
  ]
}

// ── P06 ───────────────────────────────────────────────────────────────────────

const PAGES_FIXED = py`def fetch_all(get_page, per_page):
    """get_page(n) returns {'data': [...], 'total': int} for page n (1-based). Return every item once, in order."""
    first = get_page(1)
    items = list(first['data'])
    pages = (first['total'] + per_page - 1) // per_page
    for n in range(2, pages + 1):
        items.extend(get_page(n)['data'])
    return items
`
const PAGES_BROKEN = PAGES_FIXED.replace('(first[\'total\'] + per_page - 1) // per_page', "first['total'] // per_page")

const pagesCheck = (total: number, perPage: number) =>
  t.check(
    `${total} items, ${perPage} per page`,
    [
      `_items = list(range(1, ${total + 1}))`,
      '_calls = []',
      'def _get(n):',
      '    _calls.append(n)',
      `    return {'data': _items[(n - 1) * ${perPage}:n * ${perPage}], 'total': len(_items)}`,
      `_got = fetch_all(_get, ${perPage})`,
      "assert _got == _items, f'got {len(_got)} of {len(_items)} items'",
      "assert len(_calls) == len(set(_calls)), f'pages requested twice: {_calls}'"
    ].join('\n')
  )

const REGRESSION_TESTS: TestCase[] = [
  t.check(
    'passes on the fixed code',
    py`from datetime import datetime, timezone
def _fixed(ts):
    dt = datetime.fromisoformat(ts.replace('Z', '+00:00'))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).date().isoformat()
test_usage_day(_fixed)`
  ),
  t.check(
    'fails on the buggy code',
    py`from datetime import datetime
def _buggy(ts):
    return datetime.fromisoformat(ts.replace('Z', '+00:00')).date().isoformat()
try:
    test_usage_day(_buggy)
    _caught = False
except AssertionError:
    _caught = True
assert _caught, 'your test passes on the buggy version, so it would not catch the bug'`
  ),
  t.check(
    'passes on another correct version',
    py`from datetime import datetime, timezone
def _other(ts):
    dt = datetime.fromisoformat(ts.replace('Z', '+00:00'))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return datetime.fromtimestamp(dt.timestamp(), timezone.utc).strftime('%Y-%m-%d')
test_usage_day(_other)`,
    true
  )
]

const P06_REPS: Section = {
  id: 'ap-p06-reps-a',
  title: 'Debug workflow: tracebacks, logs, next steps and regression tests',
  summary: 'Read a traceback to the right line, follow one request by its id, choose the next step, and write a test that catches a bug.',
  exercises: [
    choice({
      id: 'ap-p06-read-traceback',
      title: 'Read a traceback to the failing line',
      skills: ['debug_workflow'],
      prompt: 'A customer pasted this traceback. Where do you look first?',
      code: `Traceback (most recent call last):
  File "/srv/app/routes.py", line 31, in post_results
    rows = sync_batch(payload["results"])
  File "/srv/app/sync.py", line 12, in sync_batch
    results.append(parse_result(p))
  File "/srv/app/parser.py", line 8, in parse_result
    return LabResult(p["id"], p["marker"], float(p["value"]), "final")
  File "/usr/lib/python3.12/site-packages/pydantic/main.py", line 212, in __init__
    validated_self = self.__pydantic_validator__.validate_python(data)
ValueError: could not convert string to float: 'pending'`,
      options: [
        'routes.py line 31, the first line of the traceback',
        'pydantic/main.py line 212, where the error was raised',
        'parser.py line 8: the lowest frame in our code, where a string reaches float()',
        'sync.py line 12, because it loops over the batch'
      ],
      answer: 2,
      explanation:
        'Read bottom-up and stop at the lowest frame in your own code. The library frame only reports it. parser.py line 8 calls float() on a value that can be the text "pending".',
      difficulty: 2,
      minutes: 2
    }),
    choice({
      id: 'ap-p06-next-step',
      title: 'Pick the next debugging step',
      skills: ['debug_workflow'],
      prompt: `A customer says some webhook deliveries fail with 500 since this morning. You have their request id \`req=9f2c\` and access to the logs. What do you do next?`,
      options: [
        'Restart the webhook service and ask them to retry',
        'Filter the logs by req=9f2c to read that request from start to error',
        'Read the whole webhook module from the top',
        'Ask the customer to send their server code'
      ],
      answer: 1,
      explanation:
        'You already hold the best evidence: one failing request id. Its log lines show where it failed and with what error. That points you at the code and scope. Restarting destroys evidence and fixes nothing known.',
      difficulty: 1,
      minutes: 1.5
    }),
    output({
      id: 'ap-p06-correlation-id',
      title: 'Follow one request through the logs',
      skills: ['debug_workflow'],
      prompt: 'Two requests are interleaved in this log. Predict the three printed lines.',
      code: py`logs = [
    '09:00:01 req=7a POST /v1/orders account=acme',
    '09:00:01 req=7b GET /v1/orders/9 account=beta',
    '09:00:02 req=7a validate ok',
    '09:00:02 req=7b 200 in 8ms',
    '09:00:03 req=7a charge failed: card_declined',
    '09:00:03 req=7a 402 in 1204ms',
]
mine = [line for line in logs if ' req=7a ' in line]
print(len(mine))
print(mine[-2].split(': ')[1])
print(mine[-1].split()[2])`,
      expectedOutput: '4\ncard_declined\n402',
      explanation: 'Filtering by the correlation id keeps the four req=7a lines. The second-to-last holds the cause and the last holds the status the customer saw.',
      difficulty: 1,
      minutes: 2
    }),
    write({
      id: 'ap-p06-request-lines',
      title: 'Filter a log by request id',
      skills: ['debug_workflow', 'string_methods'],
      prompt: `Return the lines of one request, in order. A line belongs to request \`rid\` when one of its space-separated words is exactly \`req=<rid>\`.

So \`req=a12\` is not request \`a1\`.

Examples:
- \`request_lines(['09:00 req=a1 start', '09:01 req=b2 start', '09:02 req=a1 500'], 'a1')\` → \`['09:00 req=a1 start', '09:02 req=a1 500']\`
- \`request_lines(['10:00 req=a12 ok'], 'a1')\` → \`[]\``,
      solution: py`def request_lines(lines, rid):
    token = 'req=' + rid
    return [line for line in lines if token in line.split()]
`,
      tests: [
        t.eq("request_lines(['09:00 req=a1 start', '09:01 req=b2 start', '09:02 req=a1 500'], 'a1')", "['09:00 req=a1 start', '09:02 req=a1 500']"),
        t.eq("request_lines(['10:00 req=a12 ok'], 'a1')", '[]'),
        t.eq("request_lines([], 'x')", '[]', { name: 'empty log' }),
        t.hidden("request_lines(['1 req=z9 a', '2 xreq=z9 b', '3 req=z9', '4 req=z99 c'], 'z9')", "['1 req=z9 a', '3 req=z9']")
      ],
      hints: ['A substring test matches req=a12 for a1. Compare whole words.', 'line.split() gives the words.'],
      difficulty: 2,
      minutes: 3
    }),
    debug({
      id: 'ap-p06-off-by-one',
      title: 'Debug: the missing last page',
      skills: ['debug_workflow', 'edge_cases'],
      prompt: `\`fetch_all\` pulls every item from a paginated API. A customer with 47 items gets 40. Customers with 40 or 20 items see no problem.

Reproduce it with the tests, find the cause, and fix it with the smallest change.`,
      brokenCode: PAGES_BROKEN,
      solution: PAGES_FIXED,
      tests: [pagesCheck(40, 20), pagesCheck(47, 20), pagesCheck(3, 20), t.check('hidden: 0 and 101 items', `${pagesCheck(0, 20).check}\n${pagesCheck(101, 20).check}`, true)],
      hints: ['Which totals fail? What do they have in common?', '47 // 20 is 2. How many pages do 47 items need?', 'Round the page count up.'],
      difficulty: 2,
      minutes: 4
    }),
    code({
      id: 'ap-p06-regression-test',
      title: 'Write a regression test that catches the bug',
      skills: ['debug_workflow', 'edge_cases'],
      prompt: `\`usage_day(ts)\` should return the UTC date of an ISO timestamp. The buggy version returns the date in the timestamp's own offset. So \`'2026-12-01T08:45:00+09:00'\` landed on Dec 1 instead of Nov 30.

Write \`test_usage_day(usage_day)\`. It takes the function under test as an argument and asserts with \`assert\`.

It must pass on a correct version and fail on the buggy one. Include the customer's case and one edge at exactly midnight UTC.`,
      starterCode: py`def test_usage_day(usage_day):
    pass
`,
      solution: py`def test_usage_day(usage_day):
    # The customer's case: 08:45 in Tokyo on Dec 1 is 23:45 UTC on Nov 30.
    assert usage_day('2026-12-01T08:45:00+09:00') == '2026-11-30'
    # Edge: exactly midnight UTC belongs to the new day.
    assert usage_day('2026-12-01T09:00:00+09:00') == '2026-12-01'
    assert usage_day('2026-12-01T00:00:00Z') == '2026-12-01'
`,
      tests: REGRESSION_TESTS,
      hints: ['Use the customer’s timestamp and the date it should give.', 'A good edge: the first second of the new UTC day, written with an offset.', 'Run your test against the bug in your head: does an assert fail?'],
      difficulty: 3,
      minutes: 5
    }),
    explain({
      id: 'ap-p06-expected-actual',
      title: 'Write expected, actual and scope',
      skills: ['debug_workflow', 'support_comms'],
      prompt: `Ticket: “Since yesterday, some of our invoices show the wrong tax. Invoice INV-2207 for €100.00 shows €0.00 tax, but it should be €19.00.”

Write expected vs actual with values, a one-line reproduction, three scope questions, and two hypotheses. Give the check for each hypothesis.`,
      rubric: [
        'Expected and actual each in one sentence with the values (€19.00 vs €0.00 on INV-2207)',
        'A reproduction: recompute tax for INV-2207’s inputs (country, amount, customer tax status) with the current code',
        'Scope: which invoices (all since a time, one country, one customer type), since exactly when, and what changed then',
        'Hypotheses that predict something checkable, e.g. a tax-rate config change (check config history) or a reverse-charge flag set wrongly (check the customer record)',
        'Says what is known vs guessed; no fix proposed before reproducing'
      ],
      difficulty: 2,
      minutes: 4
    })
  ]
}

export const REPS_B: { unitId: string; section: Section }[] = [
  { unitId: 'p04', section: P04_REPS },
  { unitId: 'p06', section: P06_REPS }
]
