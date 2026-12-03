import type { Lesson } from '@/data/course/types'

/**
 * Applied lessons for P04 (Data) and P06 (Debug workflow). Every `code` block runs in plain Python 3 and prints
 * exactly its `output` (verified by `npm run verify:content`). Shell, SQL-only and git examples live in fenced
 * markdown blocks inside `body`.
 */

const md = (...lines: string[]) => lines.join('\n')
const py = String.raw

// ═════════════════════════════════════════════════════════════════════════════
// P04 Data
// ═════════════════════════════════════════════════════════════════════════════

const P04_JOINS: Lesson = {
  id: 'ap-p04-joins-nulls',
  title: 'Schema, keys, joins and NULL',
  thread: 'applied',
  minutes: 14,
  concept:
    'A relational database stores each kind of thing in its own table. A primary key names one row; a foreign key in another table points at it. A JOIN puts rows back together by matching keys, and NULL means “no value here”.',
  mentalModel:
    'Tables are spreadsheets linked by id columns. An INNER JOIN keeps only rows that find a partner on both sides; a LEFT JOIN keeps every row on the left and fills the missing partner with NULL. NULL is “unknown”, so comparing anything to it is unknown too, and WHERE drops unknown rows.',
  whyItMatters:
    'Most “your report is missing records” and “the totals disagree” tickets come down to a join that silently dropped rows or a NULL that a filter quietly excluded. Finding which rows, and why, is the evidence a support engineer brings to an escalation.',
  sections: [
    {
      heading: 'The words',
      body: md(
        '- **Table**: rows of one kind of thing (`shipments`, `carriers`). **Schema**: the tables and their columns.',
        '- **Primary key (PK)**: the column that names a row uniquely, usually `id`.',
        '- **Foreign key (FK)**: a column that holds another table’s PK, e.g. `shipments.carrier_id → carriers.id`. SQLite does not enforce it unless told to, so it can point at a row that no longer exists.',
        '- **INNER JOIN** (`JOIN`): only pairs that match. **LEFT JOIN**: every left row, with NULLs when there is no match.',
        '- **Anti-join**: “left rows with no partner”: `LEFT JOIN … WHERE right.id IS NULL`.',
        '- **NULL**: no value. `x = NULL` is never true; use `IS NULL` / `IS NOT NULL`.'
      )
    },
    {
      heading: 'Worked trace: which rows does each join keep?',
      body: md(
        'Shipment 12 has no carrier yet (NULL). Shipment 13 points at carrier 9, which was deleted. Predict the three results before reading the output.'
      ),
      code: py`import sqlite3

db = sqlite3.connect(':memory:')
db.executescript("""
CREATE TABLE carriers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE shipments (id INTEGER PRIMARY KEY, carrier_id INTEGER REFERENCES carriers(id));
INSERT INTO carriers VALUES (1, 'SwiftPost'), (2, 'Parcelo');
INSERT INTO shipments VALUES (10, 1), (11, 2), (12, NULL), (13, 9);
""")
inner = db.execute('SELECT s.id, c.name FROM shipments s JOIN carriers c ON c.id = s.carrier_id').fetchall()
left = db.execute('SELECT s.id, c.name FROM shipments s LEFT JOIN carriers c ON c.id = s.carrier_id').fetchall()
print('inner:', inner)
print('left: ', left)
orphans = db.execute('SELECT s.id, s.carrier_id FROM shipments s LEFT JOIN carriers c ON c.id = s.carrier_id WHERE c.id IS NULL').fetchall()
print('no carrier row:', orphans)`,
      output: md(
        "inner: [(10, 'SwiftPost'), (11, 'Parcelo')]",
        "left:  [(10, 'SwiftPost'), (11, 'Parcelo'), (12, None), (13, None)]",
        'no carrier row: [(12, None), (13, 9)]'
      )
    },
    {
      heading: 'NULL is not a value, it is “unknown”',
      body: md(
        'SQL has three truth values: true, false and unknown. Any comparison with NULL is unknown, and WHERE keeps only true rows. So `status <> \'paid\'` does **not** return rows whose status is NULL. `COUNT(column)` skips NULLs too; `COUNT(*)` counts rows.',
        '',
        'A related trap: `carrier_id NOT IN (SELECT id FROM carriers)` skips rows where carrier_id is NULL, because `NULL NOT IN (…)` is unknown. Prefer the LEFT JOIN anti-join.'
      ),
      code: py`import sqlite3

db = sqlite3.connect(':memory:')
db.executescript("""
CREATE TABLE invoices (id INTEGER PRIMARY KEY, status TEXT);
INSERT INTO invoices VALUES (1, 'paid'), (2, 'open'), (3, NULL);
""")
for label, where in [('= paid', "status = 'paid'"), ('<> paid', "status <> 'paid'"),
                     ('IS NULL', 'status IS NULL'), ("COALESCE <> paid", "COALESCE(status, 'open') <> 'paid'")]:
    ids = [r[0] for r in db.execute(f'SELECT id FROM invoices WHERE {where}')]
    print(f'{label:17} -> {ids}')
print(db.execute("SELECT NULL = NULL, NULL IS NULL, COUNT(status), COUNT(*) FROM invoices").fetchone())`,
      output: md('= paid            -> [1]', '<> paid           -> [2]', 'IS NULL           -> [3]', 'COALESCE <> paid  -> [2, 3]', '(None, 1, 2, 3)')
    },
    {
      heading: 'Practice with a purpose',
      body: md(
        'SQLBolt lessons 1–4 and 6–7 (linked below) drill SELECT, WHERE and joins in the browser. Do them with one goal: for every join you write, say out loud which rows it could drop.',
        '',
        '**Guided rebuild.** Without looking above: create `customers(id, name)` and `orders(id, customer_id)` with one customer who has no orders and one order whose customer_id is NULL. Write (1) customers with their order count, including zero, and (2) orders with no matching customer. Check that both edge rows show up.'
      )
    }
  ],
  mistakes: [
    'Using an INNER JOIN in a report, so rows with a missing or deleted partner vanish without an error.',
    'Writing `= NULL` or `<> \'x\'` and expecting NULL rows to match.',
    'Using `NOT IN (subquery)` for “no partner” when the column can be NULL.',
    'Putting a filter on the right table in WHERE after a LEFT JOIN (`WHERE c.name = \'x\'`), which turns it back into an inner join. Put it in the ON clause instead.',
    'Assuming foreign keys are enforced: in SQLite they are off by default, so orphans exist.'
  ],
  resources: [
    { title: 'SQLBolt: interactive SQL lessons', url: 'https://sqlbolt.com/topics', note: 'Lessons 1–4 and 6–7 (joins, outer joins, NULLs). For each join, name the rows it could drop.' }
  ],
  checks: [
    {
      prompt: 'A report joins `orders` to `customers` with JOIN and shows 98 orders; the orders table has 100 rows for that day. Give two possible reasons and one query that tells them apart.',
      answer:
        'Either two orders have a NULL customer_id, or they point at customer ids that do not exist. `SELECT o.id, o.customer_id FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE c.id IS NULL AND <same day filter>` lists them; the customer_id column shows which reason applies to each.'
    },
    {
      prompt: 'Why does `WHERE status <> \'paid\'` miss invoices whose status is NULL, and what are two fixes?',
      answer: 'Comparing NULL with anything gives unknown, and WHERE keeps only true. Fix with `status IS NULL OR status <> \'paid\'`, or `COALESCE(status, \'open\') <> \'paid\'` if the docs say NULL means open.'
    },
    {
      prompt: 'COUNT(*) is 3 and COUNT(status) is 2 on the same table. What does that tell you?',
      answer: 'One row has status NULL: COUNT(column) skips NULLs, COUNT(*) counts rows.'
    }
  ]
}

const P04_AGG: Lesson = {
  id: 'ap-p04-aggregates-duplicates',
  title: 'Aggregates, duplicates and “latest per entity”',
  thread: 'applied',
  minutes: 14,
  concept:
    'Aggregates (COUNT, SUM, MIN, MAX) collapse many rows into one per group. GROUP BY picks the groups and HAVING filters them. Three questions come up in almost every data ticket: what is duplicated, what got counted twice, and what is the latest state of each thing.',
  mentalModel:
    'Before you aggregate, ask “what does one row mean here?” One row per event? Per invoice? Per invoice line? If a join changed the answer (one invoice became three rows), every SUM over the invoice is now three times too big.',
  whyItMatters:
    '“The number is wrong” tickets are usually one of these: a retry stored a duplicate, a join multiplied rows before summing, or the code took the last row received instead of the last thing that happened. You must find which, and prove it with a query.',
  sections: [
    {
      heading: 'The words',
      body: md(
        '- `COUNT(*)` counts rows; `COUNT(DISTINCT x)` counts different values of x.',
        '- `GROUP BY x` makes one output row per value of x. `HAVING` filters groups (WHERE filters rows before grouping).',
        '- **Duplicate**: two rows for one real-world thing. Define “same thing” by its natural key (a carrier’s event id), not by similar-looking columns.',
        '- **Fan-out**: a one-to-many join repeats the “one” side once per match.',
        '- **Window function**: `ROW_NUMBER() OVER (PARTITION BY p ORDER BY t DESC)` numbers rows within each group without collapsing them.'
      )
    },
    {
      heading: 'Worked trace: rows, things and duplicates',
      body: 'Events e2 and e3 are two real delivery attempts on P2. Event e1 was stored twice because the carrier retried it. Which counts answer “how many events happened”?',
      code: py`import sqlite3

db = sqlite3.connect(':memory:')
db.executescript("""
CREATE TABLE events (id INTEGER PRIMARY KEY, parcel_id TEXT, external_id TEXT, status TEXT);
INSERT INTO events VALUES
  (1, 'P1', 'e1', 'delivered'), (2, 'P1', 'e1', 'delivered'),
  (3, 'P2', 'e2', 'attempt'),   (4, 'P2', 'e3', 'attempt'),
  (5, 'P3', 'e4', 'delivered');
""")
print('rows:', db.execute('SELECT COUNT(*) FROM events').fetchone()[0])
print('distinct events:', db.execute('SELECT COUNT(DISTINCT external_id) FROM events').fetchone()[0])
print('parcels:', db.execute('SELECT COUNT(DISTINCT parcel_id) FROM events').fetchone()[0])
dupes = db.execute('''SELECT external_id, COUNT(*) FROM events
                      GROUP BY external_id HAVING COUNT(*) > 1''').fetchall()
print('duplicates:', dupes)`,
      output: md('rows: 5', 'distinct events: 4', 'parcels: 3', "duplicates: [('e1', 2)]")
    },
    {
      heading: 'Fan-out: the join that triples revenue',
      body: 'One $300 invoice with three line items. Join first, then sum the invoice total, and you count it three times. Aggregate at the level the number lives at.',
      code: py`import sqlite3

db = sqlite3.connect(':memory:')
db.executescript("""
CREATE TABLE invoices (id INTEGER PRIMARY KEY, account TEXT, total INTEGER);
CREATE TABLE lines (invoice_id INTEGER, amount INTEGER);
INSERT INTO invoices VALUES (1, 'oak', 300);
INSERT INTO lines VALUES (1, 250), (1, 30), (1, 20);
""")
wrong = db.execute('SELECT SUM(i.total) FROM invoices i JOIN lines l ON l.invoice_id = i.id').fetchone()[0]
right = db.execute('SELECT SUM(total) FROM invoices').fetchone()[0]
print('joined then summed:', wrong)
print('summed alone:      ', right)`,
      output: md('joined then summed: 900', 'summed alone:       300')
    },
    {
      heading: 'Latest per entity: by when it happened, not when it arrived',
      body: md(
        'Carriers send some events late. `MAX(id)` is the last one **received**. The current status is the one that **happened** last: rank by `occurred_at`, break ties by id, keep rank 1.',
        '',
        '**Guided rebuild.** Add a second parcel with two events at the same `occurred_at` and check that the tie-break picks the higher id.'
      ),
      code: py`import sqlite3

db = sqlite3.connect(':memory:')
db.executescript("""
CREATE TABLE events (id INTEGER PRIMARY KEY, parcel_id TEXT, status TEXT, occurred_at TEXT);
INSERT INTO events VALUES
  (1, 'P1', 'in_transit', '2026-11-29 09:00:00'),
  (2, 'P1', 'delivered',  '2026-11-30 11:00:00'),
  (3, 'P1', 'in_transit', '2026-11-29 18:00:00');
""")
by_id = db.execute('SELECT status FROM events WHERE id = (SELECT MAX(id) FROM events)').fetchone()[0]
latest = db.execute('''
SELECT parcel_id, status FROM (
  SELECT parcel_id, status,
         ROW_NUMBER() OVER (PARTITION BY parcel_id ORDER BY occurred_at DESC, id DESC) AS rn
  FROM events)
WHERE rn = 1''').fetchall()
print('last received:', by_id)
print('latest by time:', latest)`,
      output: md('last received: in_transit', "latest by time: [('P1', 'delivered')]")
    }
  ],
  mistakes: [
    'Calling two rows duplicates because they look alike (same parcel, same type) when they are two real events with different ids.',
    'GROUP BY on a column that can be NULL: all NULLs fall into one group and look like a duplicate.',
    'Summing a parent column (invoice total) after joining a child table (line items).',
    'Taking “latest” by insertion id or by MAX on one column while reading other columns from a different row.',
    'Fixing duplicates with a blind DELETE. List them read-only first, keep one per natural key, back up, and get the plan reviewed.'
  ],
  resources: [
    { title: 'SQLBolt: aggregates and GROUP BY', url: 'https://sqlbolt.com/topics', note: 'Lessons 10–11 (queries with aggregates). Then find a duplicate with GROUP BY … HAVING COUNT(*) > 1.' }
  ],
  checks: [
    {
      prompt: 'A dashboard’s delivered count jumped after a slow day for the webhook endpoint. What do you query first, and what result would confirm your guess?',
      answer: 'Group tracking events by the carrier’s external event id and keep groups with COUNT(*) > 1 (excluding NULL ids). Several groups with 2–3 copies whose received_at times are about the carrier’s timeout apart confirm retries were stored twice.'
    },
    {
      prompt: 'Revenue per account is exactly 2× or 3× too high for some accounts. What is the likely cause?',
      answer: 'Fan-out: a join to a one-to-many table (line items, payments) before SUM. The multiplier equals the number of child rows. Aggregate the parent table alone, or pre-aggregate the child in a subquery.'
    },
    {
      prompt: 'Why is `ORDER BY occurred_at DESC, id DESC` better than `ORDER BY occurred_at DESC` for “current status”?',
      answer: 'Two events can share a timestamp. Without a tie-break the result can change between runs; the id makes it deterministic and matches the documented rule.'
    }
  ]
}

const P04_TIME: Lesson = {
  id: 'ap-p04-time-scope',
  title: 'Timestamps, read-only investigation and scoping impact',
  thread: 'applied',
  minutes: 15,
  concept:
    'An investigation query answers “which records, how many customers, since when” without changing anything. Two things make those answers wrong most often: time ranges that are off by a boundary or a timezone, and filters that are not scoped to the right customer (tenant).',
  mentalModel:
    'A day is a half-open range: start included, next start excluded, both in UTC. Impact is “COUNT(DISTINCT customer)”, not rows. Every query in a multi-tenant system starts from “which tenant am I looking at?” and filters on the real membership key, not something that looks related like an email domain.',
  whyItMatters:
    'Incident reports, customer refunds and outreach lists are built from these numbers. Off by one second or one timezone, you email the wrong people or miss the right ones. A query that crosses tenants is itself a data exposure.',
  sections: [
    {
      heading: 'The words',
      body: md(
        '- **UTC**: store and compare in UTC. Convert to the customer’s timezone only to decide the range or to display.',
        '- **Half-open range**: `t >= start AND t < end`. `BETWEEN` includes both ends, so it double-counts the boundary or (with `23:59`) misses the last minute.',
        '- **ISO text**: `YYYY-MM-DD HH:MM:SS` sorts correctly as text, so string comparison works when every value has the same format and timezone.',
        '- **Read-only**: SELECT or WITH only. No UPDATE or DELETE while investigating; a fix is a separate, reviewed change.',
        '- **Tenant**: one customer organisation. **Scope**: the filter that keeps a query inside one tenant (`org_id = ?`).',
        '- **Impact**: distinct customers, records and the time window, stated with the exact filter so others can reproduce it.'
      )
    },
    {
      heading: 'Worked trace: one customer’s day as a UTC range',
      body: 'A New York customer’s Nov 30 is not the UTC Nov 30. Build the range once, then compare boundary stamps.',
      code: py`from datetime import datetime, timedelta, timezone

# A New York day (UTC-5 in late November) as a half-open UTC range.
ny = timezone(timedelta(hours=-5))
start = datetime(2026, 11, 30, tzinfo=ny).astimezone(timezone.utc)
end = start + timedelta(days=1)
print(start.strftime('%Y-%m-%d %H:%M:%S'), '<= t <', end.strftime('%Y-%m-%d %H:%M:%S'))

stamps = ['2026-11-30 04:59:59', '2026-11-30 05:00:00', '2026-12-01 04:59:59', '2026-12-01 05:00:00']
lo, hi = start.strftime('%Y-%m-%d %H:%M:%S'), end.strftime('%Y-%m-%d %H:%M:%S')
for s in stamps:
    print(s, 'in' if lo <= s < hi else 'out')`,
      output: md('2026-11-30 05:00:00 <= t < 2026-12-01 05:00:00', '2026-11-30 04:59:59 out', '2026-11-30 05:00:00 in', '2026-12-01 04:59:59 in', '2026-12-01 05:00:00 out')
    },
    {
      heading: 'Worked trace: an impact number you can defend',
      body: md(
        'An incident ran from 14:00 until the fix at 16:30. Test labels never ship. The question is “how many customers, how many labels?”',
        '',
        'Write the filter in the incident report next to the number, so anyone can rerun it.'
      ),
      code: py`import sqlite3

db = sqlite3.connect(':memory:')
db.executescript("""
CREATE TABLE labels (id INTEGER PRIMARY KEY, customer_id INTEGER, created_at TEXT, is_test INTEGER);
INSERT INTO labels VALUES (1, 101, '2026-11-28 14:00:00', 0), (2, 101, '2026-11-28 14:30:00', 0),
  (3, 102, '2026-11-28 15:00:00', 0), (4, 103, '2026-11-28 15:10:00', 1), (5, 104, '2026-11-28 16:30:00', 0);
""")
q = '''SELECT COUNT(DISTINCT customer_id), COUNT(*) FROM labels
       WHERE is_test = 0 AND created_at >= '2026-11-28 14:00:00' AND created_at < '2026-11-28 16:30:00' '''
customers, labels = db.execute(q).fetchone()
print(f'{customers} customers, {labels} labels')`,
      output: '2 customers, 3 labels'
    },
    {
      heading: 'Scope every query to the tenant',
      body: md(
        'Membership lives in a membership table, not in an email domain or a name. Two organisations can share a domain; a contractor can use any address.',
        '',
        '```sql',
        '-- wrong: crosses tenants and ignores removals',
        "SELECT u.id FROM users u JOIN orgs o ON u.email LIKE '%@' || o.domain WHERE o.id = 12;",
        '-- right: the real membership, still active',
        'SELECT u.id FROM memberships m JOIN users u ON u.id = m.user_id',
        'WHERE m.org_id = 12 AND m.removed_at IS NULL;',
        '```',
        '',
        'In application code, watch `AND`/`OR` precedence: `org_id = ? AND name LIKE ? OR email LIKE ?` means `(org AND name) OR email`, which leaks every tenant’s matching emails. Parenthesise the OR.',
        '',
        '**Guided rebuild.** Write the impact query for “customers whose invoices were emailed twice between 09:00 and 09:45 UTC on Dec 2”: distinct customers, half-open window, scoped to live (non-test) accounts.'
      )
    }
  ],
  mistakes: [
    'Using `date(ts) = \'2026-11-30\'` for a customer whose day is not the UTC day.',
    'Using BETWEEN with an end like `23:59` or the exact fix time, so the boundary is counted wrongly.',
    'Hard-coding a timezone offset; daylight saving changes it. Use a timezone database in real code.',
    'Reporting COUNT(*) as “customers affected”.',
    'Running UPDATE/DELETE “just to check” during an investigation.',
    'Treating an email domain, a name or an account label as the tenant boundary.'
  ],
  checks: [
    {
      prompt: 'The fix deployed at 16:30:00. A teammate’s impact query uses `BETWEEN \'14:00:00\' AND \'16:30:00\'`. What is wrong and what do you write instead?',
      answer: 'BETWEEN includes 16:30:00, which is after the fix. Use `created_at >= \'… 14:00:00\' AND created_at < \'… 16:30:00\'`.'
    },
    {
      prompt: 'An admin sees a stranger in their user export. Name two queries you would run before replying.',
      answer: 'The export query itself, to see how it decides membership. Then a scoped query: that user’s memberships (org_id, removed_at), to show whether they belong to this org, another org, or were removed. Reply without exposing the other org’s details.'
    },
    {
      prompt: 'Why say the filter next to the impact number in an incident report?',
      answer: 'So anyone can rerun it and get the same number, and so a reviewer can spot a wrong boundary or a missing test-data exclusion.'
    }
  ]
}

// ═════════════════════════════════════════════════════════════════════════════
// P06 Debug workflow
// ═════════════════════════════════════════════════════════════════════════════

const P06_REPRO: Lesson = {
  id: 'ap-p06-reproduce-scope',
  title: 'Reproduce, expected vs actual, scope, hypotheses',
  thread: 'applied',
  minutes: 13,
  concept:
    'Debugging an unfamiliar system is a loop: write down expected and actual, reproduce it with the smallest input, find out how wide it is (scope), list hypotheses, and test the cheapest one first with evidence. Logs joined by a correlation id are the fastest evidence you have.',
  mentalModel:
    'You are a detective with a notebook, not a mechanic swapping parts. Each step either narrows the search or proves a hypothesis wrong. If a step does neither, it is not a step.',
  whyItMatters:
    'Practical rounds for product and support engineers grade the process, not just the fix: did you reproduce it, did you scope it, did you change one thing at a time, and can you say what you know versus what you guess?',
  sections: [
    {
      heading: 'The words',
      body: md(
        '- **Expected / actual**: one sentence each, with real values. “Expected $0 shipping at $100.00; got $4.99.”',
        '- **Reproduction**: the smallest input that shows the bug every time. Turn it into a test.',
        '- **Scope**: who and what is affected. All customers or one? Since when (a deploy, a config change)? Only some inputs (a boundary, a timezone)?',
        '- **Hypothesis**: a guess that predicts something you can check. “If the boundary is wrong, $100.01 works and $100.00 fails.”',
        '- **Correlation id** (request id): a value stamped on every log line of one request, across services. Filter by it to read one request’s story.'
      )
    },
    {
      heading: 'Worked trace: reproduce at the boundary',
      body: 'Report: “orders over $100 get free shipping, but my $100.00 order was charged.” The docs say “$100 or more”. Test just below, at, and just above the boundary.',
      code: py`# The report: "orders over $100 get free shipping, but my $100.00 order was charged."
def shipping_cents(total_cents):
    return 0 if total_cents > 10000 else 499

cases = [(9999, 499), (10000, 0), (10001, 0)]  # (input, expected) — the boundary is the interesting one
for total, expected in cases:
    actual = shipping_cents(total)
    flag = 'ok' if actual == expected else 'MISMATCH'
    print(f'total={total:>5} expected={expected:>3} actual={actual:>3} {flag}')`,
      output: md('total= 9999 expected=499 actual=499 ok', 'total=10000 expected=  0 actual=499 MISMATCH', 'total=10001 expected=  0 actual=  0 ok')
    },
    {
      heading: 'Worked trace: one request’s story from a correlation id',
      body: 'Logs from many requests interleave. Pick the request id from the customer’s error (or the response header) and read only its lines.',
      code: py`LOG = """\
10:00:01 req=a1 POST /v1/scans parcel=P-7 code=DLV
10:00:01 req=b2 GET /v1/parcels/P-9
10:00:02 req=a1 service.advance P-7 out_for_delivery->delivered
10:00:02 req=b2 200 in 12ms
10:00:03 req=a1 db.save failed: lock timeout
10:00:03 req=a1 500 in 2003ms"""

# One request's story: filter every line by its correlation id.
for line in LOG.splitlines():
    if 'req=a1' in line:
        print(line)`,
      output: md(
        '10:00:01 req=a1 POST /v1/scans parcel=P-7 code=DLV',
        '10:00:02 req=a1 service.advance P-7 out_for_delivery->delivered',
        '10:00:03 req=a1 db.save failed: lock timeout',
        '10:00:03 req=a1 500 in 2003ms'
      )
    },
    {
      heading: 'Scope and hypotheses, on paper',
      body: md(
        'Before opening code, fill in this block in your notes. It is also the skeleton of your escalation.',
        '',
        '```text',
        'Expected: … (with values)        Actual: … (with values)',
        'Repro:    smallest input / request; steps',
        'Scope:    who (one customer / all), since when (deploy? config?), which inputs',
        'Evidence: log lines by request id, rows, response bodies (ids, not prose)',
        'Hypotheses (cheapest check first):',
        '  1. … → check: …',
        '  2. … → check: …',
        '```',
        '',
        '**Guided rebuild.** Take the free-shipping report above. Write expected/actual, a one-line repro, a scope question you would ask, and two hypotheses with the check for each.'
      )
    }
  ],
  mistakes: [
    'Changing code before you can reproduce the bug, then not knowing if your change fixed it.',
    'Writing “it doesn’t work” instead of expected vs actual with values.',
    'Skipping scope: fixing one customer’s symptom when every customer since Tuesday’s deploy is affected.',
    'Testing several hypotheses at once by changing several things.',
    'Reading the whole log instead of filtering by the request id.'
  ],
  resources: [
    { title: 'Python logging HOWTO', url: 'https://docs.python.org/3/howto/logging.html', note: 'Read “Basic Logging Tutorial” and “Logging to a file”. Then add a request id to every line of a small script.' }
  ],
  checks: [
    {
      prompt: 'A customer says “some webhooks are missing since yesterday”. Write the three scope questions you would answer first.',
      answer: 'Which events or endpoints (all types or one)? Since exactly when, and did anything change then (deploy, config, the customer’s endpoint)? Is it this customer only or several? Each answer comes from data: delivery logs filtered by customer and time.'
    },
    {
      prompt: 'What makes “the database is slow” a weak hypothesis, and how do you make it a good one?',
      answer: 'It predicts nothing specific. A good one: “the 500s are lock timeouts on db.save; if so, every failing request id has a ‘lock timeout’ line and the successful ones do not.” Then filter logs by request id to check.'
    }
  ]
}

const P06_TRACE: Lesson = {
  id: 'ap-p06-traceback-pdb',
  title: 'Reading a traceback, logging and pdb',
  thread: 'applied',
  minutes: 12,
  concept:
    'A traceback is the call chain at the moment of the error, oldest call at the top and the failing line at the bottom. Read it bottom-up: the error type and message, then the last frame in code you own. Logging and pdb let you see values at the point where expected and actual first differ.',
  mentalModel:
    'The traceback is a stack of “who called whom”. The bottom frame is where Python noticed the problem; the bug is often one or two frames up, where a bad value was created or passed in.',
  whyItMatters:
    'Customers and teammates paste tracebacks into tickets. Going from that paste to the right file and line in a minute is a visible, interview-tested skill.',
  sections: [
    {
      heading: 'How to read one',
      body: md(
        '```text',
        'Traceback (most recent call last):',
        '  File "app/handler.py", line 14, in handler',
        '    return sync(batch)',
        '  File "app/sync.py", line 9, in sync',
        '    out.append(load_payload(raw))',
        '  File "app/parser.py", line 5, in load_payload',
        "    return {'id': raw['id'], 'value': raw['value']}",
        "KeyError: 'value'",
        '```',
        '',
        '1. **Last line**: the error type and message. `KeyError: \'value\'` means a dict had no `value` key.',
        '2. **Last frame**: file, line, function where it was raised: parser.py line 5.',
        '3. **Walk up**: who passed that dict in? sync.py, called by the handler. The question becomes “which input lacks `value`, and is that allowed?”',
        '4. Library frames (`site-packages`) are rarely the bug: find the lowest frame in your code.'
      )
    },
    {
      heading: 'Worked trace: the call chain in code',
      code: py`import traceback


def load_payload(raw):
    return {'id': raw['id'], 'value': raw['value']}


def sync(batch):
    out = []
    for raw in batch:
        out.append(load_payload(raw))
    return out


def handler(batch):
    return sync(batch)


try:
    handler([{'id': 'smp_1', 'value': 3.1}, {'id': 'smp_2'}])
except KeyError as exc:
    frames = traceback.extract_tb(exc.__traceback__)
    print('call chain:', ' -> '.join(f.name for f in frames))
    print('raised in:', frames[-1].name)
    print('error:', type(exc).__name__, exc)`,
      output: md('call chain: <module> -> handler -> sync -> load_payload', 'raised in: load_payload', "error: KeyError 'value'"),
      body: 'The same chain, printed from the traceback object. The second payload is the one without `value`.'
    },
    {
      heading: 'See values: logging, then pdb',
      body: md(
        'Log the inputs and outputs of the function you suspect, at DEBUG level, with names. A wrong value shows up at the first line where it appears.',
        '',
        'For an interactive look, put `breakpoint()` on the line before the failure (or run `python -m pdb script.py`). Useful commands: `p expr` (print), `n` (next line), `s` (step into), `w` (where: the stack), `u`/`d` (up/down a frame), `c` (continue), `q` (quit). Remove the breakpoint before committing.'
      ),
      code: py`import logging
import sys

log = logging.getLogger('billing.fees')
handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(logging.Formatter('%(levelname)s %(name)s %(message)s'))
log.handlers = [handler]
log.setLevel(logging.DEBUG)
log.propagate = False


def fee_cents(amount_cents, rate):
    fee = int(amount_cents * rate)
    log.debug('amount=%d rate=%r fee=%d', amount_cents, rate, fee)
    return fee


fee_cents(1999, 0.029)
fee_cents(100, 0.029)`,
      output: md('DEBUG billing.fees amount=1999 rate=0.029 fee=57', 'DEBUG billing.fees amount=100 rate=0.029 fee=2')
    },
    {
      heading: 'Guided rebuild',
      body: 'Write three functions that call each other, make the innermost one divide by a value that can be 0, and trigger it. Read your own traceback bottom-up and write one sentence: which frame raised, and which frame created the bad value.'
    }
  ],
  mistakes: [
    'Reading the traceback top-down and fixing the first file named.',
    'Stopping at a library frame instead of the lowest frame in your own code.',
    'Fixing where the error was raised (adding a try/except) instead of where the bad value came from.',
    'Leaving `print` or `breakpoint()` calls in a commit.',
    'Logging secrets or personal data while debugging.'
  ],
  resources: [{ title: 'Python pdb documentation', url: 'https://docs.python.org/3/library/pdb.html', note: 'Read “Debugger commands” for p, n, s, w, u, d, c. Then step through the rebuild above.' }],
  checks: [
    {
      prompt: 'A traceback ends `TypeError: unsupported operand type(s) for +: \'int\' and \'str\'` in `totals.py line 22, in add_fee`, called from `importer.py line 40`. Where do you look first, and for what?',
      answer: 'totals.py line 22 to see which operand is a string, then importer.py line 40 to see where that value came from (probably an unparsed field from a file or API). Fix the parsing at the source; do not cast inside add_fee to hide it.'
    },
    {
      prompt: 'When is `breakpoint()` better than adding print statements?',
      answer: 'When you do not know which value to look at yet, or you need to walk up the stack (`u`) and inspect several frames. Prints are fine when you already know the one value you need and want it across many runs.'
    }
  ]
}

const P06_DIFF: Lesson = {
  id: 'ap-p06-diff-regression',
  title: 'Reading a git diff and writing a regression test',
  thread: 'applied',
  minutes: 12,
  concept:
    'Most new bugs arrive with a change. `git log` and `git diff` show what changed and when; reading the diff around the time the bug started is often the shortest path to the cause. A regression test reproduces the bug: it fails on the old code and passes on the fix, so the bug cannot quietly come back.',
  mentalModel:
    'A diff is the “before and after” of the crime scene. A regression test is the alarm you install afterwards: proven to ring for this exact intruder (it fails on the buggy code) and quiet otherwise (it passes on the fix and with the old tests).',
  whyItMatters:
    'A fix without a test is a guess. Interviewers and reviewers look for: smallest change, test that failed first, old tests still green, and a short explanation of why.',
  sections: [
    {
      heading: 'Reading a diff',
      body: md(
        '```diff',
        'diff --git a/catalog/service.py b/catalog/service.py',
        '@@ -10,7 +10,7 @@ class PriceService:',
        '     def _key(self, sku, currency):',
        "-        return f'price:{sku}'",
        "+        return f'price:{sku}:{currency}'",
        '```',
        '',
        '- `-` lines were removed, `+` lines added, the rest is context. `@@ -10,7 +10,7 @@` gives the line numbers.',
        '- Ask: what else used the old behaviour? Here, anything that builds or deletes `price:{sku}` keys now misses.',
        '- Useful commands: `git log --since="2 days ago" -- path`, `git diff <good>..<bad> -- path`, `git blame -L 10,20 path`, `git bisect` to find the first bad commit.'
      )
    },
    {
      heading: 'Worked trace: a test that rings for this bug',
      body: 'A pagination client computed pages with floor division and lost the last partial page. The test uses the customer’s numbers and an exact-multiple edge. Run it against both versions: it must fail on the old code.',
      code: py`def page_count_buggy(total, per_page):
    return total // per_page


def page_count_fixed(total, per_page):
    return (total + per_page - 1) // per_page


def test_regression(page_count):
    assert page_count(47, 20) == 3, page_count(47, 20)  # the customer's case
    assert page_count(40, 20) == 2                      # exact multiple: no extra page
    assert page_count(0, 20) == 0


for name, fn in [('buggy', page_count_buggy), ('fixed', page_count_fixed)]:
    try:
        test_regression(fn)
        print(name, 'PASS')
    except AssertionError as exc:
        print(name, 'FAIL', exc)`,
      output: md('buggy FAIL 2', 'fixed PASS')
    },
    {
      heading: 'What a good regression test has',
      body: md(
        '- The **customer’s case** (real-looking values from the ticket), named so a reader knows why it exists.',
        '- At least one **edge** next to it (the exact boundary, an empty input, a different timezone).',
        '- It **failed before** the fix: run it on the old code once, or it may test nothing.',
        '- It checks **behaviour** (status, rows, balance), not implementation details.',
        '- Old tests still pass: the fix did not break neighbours.',
        '',
        'With pytest the loop is: `pytest tests/test_regression.py` (red) → fix → (green) → `pytest` (everything green).',
        '',
        '**Guided rebuild.** For the free-shipping boundary bug in the reproduce lesson, write `test_free_shipping_boundary(shipping_cents)` with the customer’s $100.00 and one edge, and show it fails on the buggy version.'
      )
    }
  ],
  mistakes: [
    'Writing the test after the fix and never seeing it fail, so it may not test the bug at all.',
    'A regression test that only checks the status code when the bug was a side effect.',
    'Changing or deleting an old failing test to make the suite green without asking why it fails.',
    'Fixing more than the bug in the same change, so the diff is hard to review.',
    'Reading only the diff of the file that errors, not the callers that relied on the old behaviour.'
  ],
  resources: [
    { title: 'pytest: get started', url: 'https://docs.pytest.org/en/stable/getting-started.html', note: 'Run a first test, then make one fail on purpose and read the report.' },
    { title: 'git diff documentation', url: 'https://git-scm.com/docs/git-diff', note: 'Read the description and the “--stat” and “-- <path>” forms. Then diff two commits of any repo you have.' }
  ],
  checks: [
    {
      prompt: 'You fixed a bug and your new test passes. What one more step proves the test is a real regression test?',
      answer: 'Run it against the old code (stash the fix or check out the previous commit) and see it fail for the right reason.'
    },
    {
      prompt: 'A bug started on Tuesday. What two git commands narrow it down fastest?',
      answer: '`git log --since=… -- <suspected paths>` to list the changes around then, and `git diff <before>..<after> -- <path>` to read them. If many commits are candidates, `git bisect` with a reproduction finds the first bad one.'
    }
  ]
}

export const LESSONS_B: { unitId: string; lesson: Lesson }[] = [
  { unitId: 'p04', lesson: P04_JOINS },
  { unitId: 'p04', lesson: P04_AGG },
  { unitId: 'p04', lesson: P04_TIME },
  { unitId: 'p06', lesson: P06_REPRO },
  { unitId: 'p06', lesson: P06_TRACE },
  { unitId: 'p06', lesson: P06_DIFF }
]
