import type { AppliedCase } from '@/data/applied/types'
import type { TestCase } from '@/lib/types'

/**
 * SQL investigation cases S01–S08 (unit P04). Each has a visible dataset (`sNN`) and a hidden variant (`sNN_hidden`)
 * with the NULLs, ties, duplicates and boundary timestamps a careless query gets wrong. The learner's read-only query
 * (`QUERY`) is checked against the reference query on both, so any correct style passes. All data is synthetic.
 */

const pyStr = (s: string) => JSON.stringify(s.trim())

function sqlChecks(ds: string, solution: string, ordered = false): TestCase[] {
  const cmp = ordered ? {} : { compare: 'unordered' as const }
  return [
    { name: 'your query on the visible data', call: `run_sql(QUERY, '${ds}')`, expected: `run_sql(${pyStr(solution)}, '${ds}')`, ...cmp },
    {
      name: 'hidden variant (NULLs, ties, duplicates, boundary timestamps)',
      call: `run_sql(QUERY, '${ds}_hidden')`,
      expected: `run_sql(${pyStr(solution)}, '${ds}_hidden')`,
      hidden: true,
      ...cmp
    }
  ]
}

const READ_ONLY = 'Write one read-only query (SELECT or WITH). Row order does not matter unless the task says so.'

// ── S01 Missing joined record ─────────────────────────────────────────────────
const S01_DDL = `CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE carriers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE shipments (id INTEGER PRIMARY KEY, customer_id INTEGER REFERENCES customers(id), carrier_id INTEGER, created_at TEXT, status TEXT);`
const S01_SOLUTION = `SELECT s.id, s.carrier_id
FROM shipments s
LEFT JOIN carriers c ON c.id = s.carrier_id
WHERE s.customer_id = 7
  AND s.created_at >= '2026-11-30' AND s.created_at < '2026-12-01'
  AND c.id IS NULL`

const S01: AppliedCase = {
  id: 's01-missing-joined-record',
  code: 'S01',
  unitIds: ['p04'],
  title: 'The daily report is short by two shipments',
  kind: 'sql',
  difficulty: 2,
  minutes: 20,
  customerReport:
    'Hi, this is Priya at Northwind Pharmacy (customer 7). We created 6 shipments on Nov 30 — I can see all six in our own system — but your "Daily shipments" report for Nov 30 lists only 4. Our finance team reconciles against that report, so right now it looks like two shipments never happened. Can you tell us which ones are missing and why?',
  expectedBehavior: 'The daily report lists every shipment the customer created that day, whether or not a carrier is assigned yet.',
  docs: `### Daily shipments report (internal notes)
- One row per shipment created that day (UTC), with the carrier name.
- A shipment gets a carrier when a label is bought. Until then \`carrier_id\` is NULL.
- In October we offboarded the carrier **Kestrel** (id 4) and deleted its row from \`carriers\`. Old shipments may still point at id 4.`,
  evidence: [
    { id: 'rep-1', label: 'The report query (from the reporting service)', kind: 'config', text: `SELECT s.id, c.name AS carrier
FROM shipments s
JOIN carriers c ON c.id = s.carrier_id
WHERE s.customer_id = ? AND date(s.created_at) = ?` },
    { id: 'rep-2', label: 'Report output, customer 7, 2026-11-30', kind: 'response', text: 'id  | carrier\n501 | SwiftPost\n502 | Parcelo\n505 | SwiftPost\n506 | RoadRunner\n(4 rows)' },
    { id: 'tkt-1', label: 'Customer’s own list', kind: 'ticket', text: 'Northwind’s export shows shipments 501, 502, 503, 504, 505, 506 created on 2026-11-30.' },
    { id: 'note-1', label: 'Carrier offboarding note', kind: 'note', text: '2026-10-14: Kestrel (carrier 4) removed from the carriers table. No migration was run for shipments that reference it.' }
  ],
  sql: {
    datasets: {
      s01: `${S01_DDL}
INSERT INTO customers VALUES (7,'Northwind Pharmacy'),(8,'Bluebell Florist');
INSERT INTO carriers VALUES (1,'SwiftPost'),(2,'Parcelo'),(3,'RoadRunner');
INSERT INTO shipments VALUES
  (501,7,1,'2026-11-30 08:10:00','in_transit'),(502,7,2,'2026-11-30 09:25:00','in_transit'),
  (503,7,NULL,'2026-11-30 11:40:00','created'),(504,7,4,'2026-11-30 13:05:00','in_transit'),
  (505,7,1,'2026-11-30 15:30:00','in_transit'),(506,7,3,'2026-11-30 17:45:00','in_transit'),
  (507,8,4,'2026-11-30 10:00:00','in_transit'),(508,7,NULL,'2026-11-29 16:00:00','created'),
  (509,8,2,'2026-11-30 12:00:00','in_transit');`,
      s01_hidden: `${S01_DDL}
INSERT INTO customers VALUES (7,'Northwind Pharmacy'),(8,'Bluebell Florist'),(9,'Cedar Labs');
INSERT INTO carriers VALUES (1,'SwiftPost'),(2,'Parcelo'),(5,'Kite Freight');
INSERT INTO shipments VALUES
  (601,7,1,'2026-11-30 00:00:00','in_transit'),(602,7,NULL,'2026-11-30 23:59:59','created'),
  (603,7,3,'2026-11-30 06:00:00','in_transit'),(604,7,NULL,'2026-12-01 00:00:00','created'),
  (605,7,4,'2026-11-29 23:59:59','in_transit'),(606,7,5,'2026-11-30 12:00:00','in_transit'),
  (607,9,NULL,'2026-11-30 12:00:00','created'),(608,7,2,'2026-11-30 13:00:00','in_transit'),
  (609,7,NULL,'2026-11-30 14:00:00','created');`
    },
    dataset: 's01',
    schema: `- \`customers(id, name)\`
- \`carriers(id, name)\`
- \`shipments(id, customer_id, carrier_id, created_at, status)\`: \`carrier_id\` is NULL until a label is bought and may point at a carrier that no longer exists; \`created_at\` is UTC text \`YYYY-MM-DD HH:MM:SS\`.

**Task:** return \`id, carrier_id\` for every shipment of customer 7 created on 2026-11-30 (UTC) that the report drops. ${READ_ONLY}`,
    starter: `SELECT s.id, c.name AS carrier
FROM shipments s
JOIN carriers c ON c.id = s.carrier_id
WHERE s.customer_id = 7 AND date(s.created_at) = '2026-11-30'`
  },
  deliverables: [
    'A read-only query that returns the shipments the report drops',
    'The reason each one is dropped (no carrier yet, or a carrier row that no longer exists)',
    'A customer update and a note for the reporting team'
  ],
  hints: [
    'Compare the report’s 4 ids with the customer’s 6. Which two are missing, and what do they have in common?',
    'An inner JOIN keeps only rows that match on both sides. What happens to a shipment whose carrier_id is NULL, or 4?',
    'LEFT JOIN carriers and keep the rows where the carrier side is NULL (`c.id IS NULL`). Careful: `carrier_id NOT IN (SELECT id FROM carriers)` silently skips NULL carrier ids.'
  ],
  checks: sqlChecks('s01', S01_SOLUTION),
  diagnosis: {
    question: 'Why does the report show 4 shipments instead of 6?',
    options: [
      'Two shipments were never created: the customer’s system is wrong',
      'The report’s inner join to carriers drops shipments with no carrier yet or a deleted carrier',
      'The report filters by the wrong date, so two shipments fall on Nov 29',
      'A caching layer serves an older copy of the report'
    ],
    answer: 1
  },
  keyEvidence: ['rep-1', 'rep-2', 'note-1'],
  decisions: ['fix', 'workaround'],
  lookFors: {
    diagnosis: ['Names the inner join as the cause, not missing data', 'Separates the two reasons: NULL carrier (503) and a deleted carrier (504)'],
    evidence: ['Cites the report query (rep-1) and the offboarding note (note-1)', 'Shows the two dropped ids from a query, not from guessing'],
    resolution: ['Report should LEFT JOIN carriers and show “No carrier yet” / “Unknown carrier”', 'Flags that other customers are affected too (507 points at carrier 4)'],
    verification: ['Re-counts with the corrected join: 6 rows for customer 7 on Nov 30', 'Checks that NULL carrier ids are not lost by a NOT IN anti-join'],
    communication: ['Tells the customer both shipments exist and are moving or awaiting a label', 'No blame on the customer; says when the report will be corrected'],
    time: ['Under 20 minutes: compare ids first, then one query']
  },
  solution: {
    summary:
      'The report inner-joins shipments to carriers. Shipment 503 has no carrier yet (carrier_id NULL) and 504 points at the deleted carrier 4, so neither has a matching row and both vanish. A LEFT JOIN with `c.id IS NULL` finds them; the report fix is a LEFT JOIN with a placeholder carrier name, plus a data fix for shipments still pointing at carrier 4.',
    query: S01_SOLUTION,
    customerUpdate:
      'Hi Priya, thanks for the clear comparison. All six shipments exist. Our Nov 30 report left out two of them: 503, which has no carrier label yet, and 504, which uses a carrier we retired in October. Both are still in our system and 504 is in transit. We are correcting the report so it lists every shipment; I will confirm here when the fix is live (expected within two working days). Until then, please reconcile against your shipment export.',
    escalation:
      'Reporting: the daily shipments report inner-joins carriers, so shipments with carrier_id NULL or pointing at deleted carrier 4 (Kestrel) disappear. Customer 7 is missing 503 and 504 for 2026-11-30; customer 8’s 507 is affected too. Suggest LEFT JOIN with a placeholder name, and a reviewed data migration for shipments referencing carrier 4.'
  },
  repair: { lessonIds: ['ap-p04-joins-nulls'], repIds: ['ap-p04-left-join-nulls'] },
  tags: ['sql', 'joins', 'null']
}

// ── S02 Duplicate event ───────────────────────────────────────────────────────
const S02_DDL = `CREATE TABLE tracking_events (id INTEGER PRIMARY KEY, parcel_id TEXT, external_id TEXT, event_type TEXT, occurred_at TEXT, received_at TEXT);`
const S02_SOLUTION = `SELECT external_id, parcel_id, COUNT(*) AS copies
FROM tracking_events
WHERE external_id IS NOT NULL
GROUP BY external_id, parcel_id
HAVING COUNT(*) > 1`

const S02: AppliedCase = {
  id: 's02-duplicate-event',
  code: 'S02',
  unitIds: ['p04'],
  title: 'Delivered twice',
  kind: 'sql',
  difficulty: 2,
  minutes: 20,
  customerReport:
    'Our tracking page shows "Delivered" two or three times for some parcels, and our "deliveries this week" number went up by more than we shipped. Did something double-count? We need to know which parcels are affected before we send our weekly numbers to our client.',
  expectedBehavior: 'Each carrier event is stored once. A carrier may retry a webhook; the retry must not create a second copy.',
  docs: `### Tracking events
- Carriers push events by webhook. Each carrier event has a unique \`external_id\`.
- If our endpoint is slow, the carrier **retries the same event** with the same \`external_id\`.
- Events added by hand by support (\`event_type = 'note'\`) have no \`external_id\` (NULL).
- Two \`delivery_attempt\` events with **different** \`external_id\`s are two real attempts, not a duplicate.`,
  evidence: [
    { id: 'log-1', label: 'Webhook endpoint log, Nov 30', kind: 'log', text: `10:12:03 POST /webhooks/swiftpost external_id=sp_evt_0003 -> 200 in 38.2s (carrier timeout is 30s)
10:12:44 POST /webhooks/swiftpost external_id=sp_evt_0003 -> 200 in 0.4s
11:00:02 POST /webhooks/swiftpost external_id=sp_evt_0007 -> 200 in 41.0s
11:00:41 POST /webhooks/swiftpost external_id=sp_evt_0007 -> 200 in 52.7s
11:01:52 POST /webhooks/swiftpost external_id=sp_evt_0007 -> 200 in 0.3s` },
    { id: 'cfg-1', label: 'Carrier retry policy (SwiftPost docs excerpt)', kind: 'doc', text: 'SwiftPost waits 30 seconds for a 2xx. On timeout it retries the same event, same external_id, up to 5 times.' },
    { id: 'data-1', label: 'Schema note', kind: 'data', text: 'tracking_events has no UNIQUE constraint on external_id.' }
  ],
  sql: {
    datasets: {
      s02: `${S02_DDL}
INSERT INTO tracking_events VALUES
  (1,'PCL-1001','sp_evt_0001','picked_up','2026-11-29 08:00:00','2026-11-29 08:00:05'),
  (2,'PCL-1001','sp_evt_0002','in_transit','2026-11-29 14:00:00','2026-11-29 14:00:04'),
  (3,'PCL-1001','sp_evt_0003','delivered','2026-11-30 10:12:00','2026-11-30 10:12:03'),
  (4,'PCL-1001','sp_evt_0003','delivered','2026-11-30 10:12:00','2026-11-30 10:12:44'),
  (5,'PCL-1002','sp_evt_0004','picked_up','2026-11-29 09:00:00','2026-11-29 09:00:03'),
  (6,'PCL-1002','sp_evt_0005','delivery_attempt','2026-11-30 09:00:00','2026-11-30 09:00:02'),
  (7,'PCL-1002','sp_evt_0006','delivery_attempt','2026-11-30 16:00:00','2026-11-30 16:00:02'),
  (8,'PCL-1003','sp_evt_0007','delivered','2026-11-30 11:00:00','2026-11-30 11:00:02'),
  (9,'PCL-1003','sp_evt_0007','delivered','2026-11-30 11:00:00','2026-11-30 11:00:41'),
  (10,'PCL-1003','sp_evt_0007','delivered','2026-11-30 11:00:00','2026-11-30 11:01:52'),
  (11,'PCL-1004',NULL,'note','2026-11-30 12:00:00','2026-11-30 12:00:00');`,
      s02_hidden: `${S02_DDL}
INSERT INTO tracking_events VALUES
  (1,'PCL-2001','sp_evt_1001','picked_up','2026-11-29 08:00:00','2026-11-29 08:00:01'),
  (2,'PCL-2001',NULL,'note','2026-11-29 09:00:00','2026-11-29 09:00:00'),
  (3,'PCL-2001',NULL,'note','2026-11-29 10:00:00','2026-11-29 10:00:00'),
  (4,'PCL-2002','sp_evt_1002','delivered','2026-11-30 10:00:00','2026-11-30 10:00:02'),
  (5,'PCL-2002','sp_evt_1002','delivered','2026-11-30 10:00:00','2026-11-30 10:00:40'),
  (6,'PCL-2003','sp_evt_1003','delivery_attempt','2026-11-30 09:00:00','2026-11-30 09:00:01'),
  (7,'PCL-2003','sp_evt_1004','delivery_attempt','2026-11-30 15:00:00','2026-11-30 15:00:01'),
  (8,'PCL-2003','sp_evt_1004','delivery_attempt','2026-11-30 15:00:00','2026-11-30 15:00:35'),
  (9,'PCL-2004','sp_evt_1005','in_transit','2026-11-30 11:00:00','2026-11-30 11:00:01');`
    },
    dataset: 's02',
    schema: `- \`tracking_events(id, parcel_id, external_id, event_type, occurred_at, received_at)\`: \`id\` is our row id; \`external_id\` is the carrier’s event id (NULL for notes added by support).

**Task:** return \`external_id, parcel_id, copies\` for every carrier event stored more than once. ${READ_ONLY}`,
    starter: `SELECT parcel_id, event_type, COUNT(*) AS copies
FROM tracking_events
GROUP BY parcel_id, event_type
HAVING COUNT(*) > 1`
  },
  deliverables: ['A read-only query listing each duplicated carrier event and how many copies exist', 'The cause, from the logs', 'A safe clean-up and prevention plan (no blind DELETE)'],
  hints: [
    'What makes two rows “the same event”? Same parcel and type is not enough: look at PCL-1002.',
    'Group by the carrier’s id for the event, `external_id`, and keep groups with more than one row.',
    'What does GROUP BY do with NULLs? Support notes have no external_id, and two of them are not duplicates.'
  ],
  checks: sqlChecks('s02', S02_SOLUTION),
  diagnosis: {
    question: 'What created the extra “Delivered” rows?',
    options: [
      'The carrier sent two different delivery events for the same parcel',
      'Our endpoint took longer than the carrier’s 30 s timeout, so the carrier retried the same event and we stored every retry',
      'Support added the events by hand',
      'The tracking page renders each event twice'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'cfg-1', 'data-1'],
  decisions: ['fix', 'escalate'],
  lookFors: {
    diagnosis: ['Retries of the same external_id after slow 200s, stored without dedupe', 'Distinguishes real repeated attempts (PCL-1002) from duplicates'],
    evidence: ['Matches log timestamps (log-1) to received_at of the copies', 'Cites the retry policy (cfg-1) and the missing UNIQUE constraint (data-1)'],
    resolution: ['Dedupe on external_id at ingest (idempotent handler) and speed up / ack the webhook before slow work', 'Clean-up keeps the earliest copy per external_id after a backup and a reviewed SELECT of what would go; no blind DELETE'],
    verification: ['Re-run the query after the clean-up: zero rows', 'Weekly delivery count recomputed with COUNT(DISTINCT external_id)'],
    communication: ['Tells the customer which parcels were double-counted and the corrected number', 'Says the parcels were delivered once; nothing happened twice physically'],
    time: ['Group and count first; read the logs second']
  },
  solution: {
    summary:
      'The webhook handler took longer than SwiftPost’s 30 s timeout, so SwiftPost retried the same event (same external_id) and every retry was stored. Duplicates are external_ids with more than one row: sp_evt_0003 (2 copies) and sp_evt_0007 (3). Repeated delivery attempts with different ids are real; notes with NULL external_id must be excluded.',
    query: S02_SOLUTION,
    customerUpdate:
      'Thanks for flagging this. Parcels PCL-1001 and PCL-1003 were each delivered once, but our system stored the carrier’s retried delivery message more than once, which inflated your weekly delivery count by 3. We are removing the extra copies and changing our intake so a retried message is recognised. Corrected numbers will be on your dashboard by tomorrow; I will confirm when they are.',
    escalation:
      'Webhook ingest is not idempotent: SwiftPost retries after 30 s and our handler takes 38–53 s, so retries are stored (sp_evt_0003 ×2, sp_evt_0007 ×3). Asks: unique index on external_id + skip on conflict; ack fast and process async; clean-up plan keeping MIN(id) per external_id, reviewed and backed up first.'
  },
  repair: { lessonIds: ['ap-p04-aggregates-duplicates'], repIds: ['ap-p04-find-duplicates'] },
  tags: ['sql', 'duplicates', 'webhooks']
}

// ── S03 NULL status ───────────────────────────────────────────────────────────
const S03_DDL = `CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE invoices (id INTEGER PRIMARY KEY, account_id INTEGER REFERENCES accounts(id), number TEXT, amount_cents INTEGER, status TEXT, due_date TEXT);`
const S03_SOLUTION = `SELECT id, amount_cents
FROM invoices
WHERE account_id = 42
  AND (status IS NULL OR status NOT IN ('paid', 'void'))`

const S03: AppliedCase = {
  id: 's03-null-status',
  code: 'S03',
  unitIds: ['p04'],
  title: 'Two different balances',
  kind: 'sql',
  difficulty: 2,
  minutes: 20,
  customerReport:
    'Lumen Physio here (account 42). Your billing dashboard says we owe $144.00 on 2 invoices. Then your reminder email says we owe $444.00. Which is right? We want to pay the correct amount today.',
  expectedBehavior: 'The dashboard and the reminder email show the same amount owed: every invoice that is not paid and not void.',
  docs: `### Invoice status
- \`open\`: sent, not paid. \`failed\`: a payment attempt failed. \`paid\`, \`void\`: nothing owed.
- Invoices imported from the old billing system in September have **status NULL** until the first payment attempt. They are owed.`,
  evidence: [
    { id: 'cfg-1', label: 'Dashboard “amount owed” query', kind: 'config', text: `SELECT COUNT(*), SUM(amount_cents) FROM invoices
WHERE account_id = ? AND status NOT IN ('paid', 'void')` },
    { id: 'cfg-2', label: 'Reminder email job filter', kind: 'config', text: `WHERE account_id = ? AND COALESCE(status, 'open') NOT IN ('paid', 'void')` },
    { id: 'note-1', label: 'Migration note, Sept 2026', kind: 'note', text: 'Legacy invoices imported with status = NULL. Status is set on the first payment attempt.' }
  ],
  sql: {
    datasets: {
      s03: `${S03_DDL}
INSERT INTO accounts VALUES (42,'Lumen Physio'),(43,'Oakridge Dental');
INSERT INTO invoices VALUES
  (1,42,'INV-1001',12000,'paid','2026-10-15'),(2,42,'INV-1002',12000,'paid','2026-11-15'),
  (3,42,'INV-1003',4500,'open','2026-12-15'),(4,42,'INV-1004',9900,'failed','2026-11-30'),
  (5,42,'INV-0877',15000,NULL,'2026-09-30'),(6,42,'INV-0878',15000,NULL,'2026-10-31'),
  (7,42,'INV-1005',3000,'void','2026-11-20'),(8,43,'INV-2001',8000,'open','2026-12-01'),
  (9,43,'INV-2002',8000,NULL,'2026-11-01');`,
      s03_hidden: `${S03_DDL}
INSERT INTO accounts VALUES (42,'Lumen Physio'),(43,'Oakridge Dental');
INSERT INTO invoices VALUES
  (1,42,'A-1',100,NULL,'2026-09-30'),(2,42,'A-2',200,'paid','2026-10-30'),(3,42,'A-3',300,'void','2026-10-31'),
  (4,42,'A-4',400,'open','2026-11-30'),(5,42,'A-5',500,NULL,'2026-09-15'),(6,43,'B-1',600,NULL,'2026-09-15'),
  (7,42,'A-6',700,'failed','2026-11-15');`
    },
    dataset: 's03',
    schema: `- \`accounts(id, name)\`
- \`invoices(id, account_id, number, amount_cents, status, due_date)\`: status is 'open', 'failed', 'paid', 'void' or NULL (legacy, not yet attempted).

**Task:** return \`id, amount_cents\` for every invoice account 42 still owes. ${READ_ONLY}`,
    starter: `SELECT id, amount_cents
FROM invoices
WHERE account_id = 42 AND status NOT IN ('paid', 'void')`
  },
  deliverables: ['A read-only query of the invoices account 42 owes', 'Which number is right and why the other is wrong', 'A customer reply with the correct amount'],
  hints: [
    'Compare the two filters in cfg-1 and cfg-2. They differ in one place.',
    'What is `NULL NOT IN (\'paid\', \'void\')`? Not true, not false: unknown, and WHERE keeps only true.',
    'Add `status IS NULL OR …`, or use COALESCE.'
  ],
  checks: sqlChecks('s03', S03_SOLUTION),
  diagnosis: {
    question: 'Why does the dashboard show less than the email?',
    options: [
      'The email double-counts paid invoices',
      'The dashboard’s `status NOT IN (…)` drops invoices whose status is NULL, so legacy invoices vanish from it',
      'Void invoices are counted in the email',
      'A payment is still processing and will clear the difference'
    ],
    answer: 1
  },
  keyEvidence: ['cfg-1', 'cfg-2', 'note-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Three-valued logic: comparisons with NULL are unknown and filtered out', 'The email is right; the dashboard is wrong'],
    evidence: ['Quotes both filters (cfg-1, cfg-2) and the migration note (note-1)', 'Lists the two NULL-status invoices (INV-0877, INV-0878)'],
    resolution: ['Fix the dashboard filter (IS NULL OR …, or COALESCE)', 'Checks other accounts with NULL status (43 is affected too)'],
    verification: ['Both views agree on $444.00 for account 42 after the fix'],
    communication: ['Gives the correct amount and the invoice numbers, plainly', 'Apologises for the confusion; no jargon about NULLs to the customer'],
    time: ['Compare the two filters before writing any SQL']
  },
  solution: {
    summary:
      'The dashboard filter `status NOT IN (\'paid\',\'void\')` evaluates to unknown for NULL status, so the two legacy invoices (INV-0877 and INV-0878, $150 each) are left out. The email treats NULL as open, which matches the docs. Account 42 owes four invoices: $45 + $99 + $150 + $150 = $444.00.',
    query: S03_SOLUTION,
    customerUpdate:
      'Hi, the reminder email is correct: you owe $444.00 across four invoices (INV-1003, INV-1004, INV-0877 and INV-0878). Our dashboard left out the two older invoices carried over from our previous billing system. We are fixing the dashboard so both show the same figure. Sorry for the confusion.',
    escalation:
      'Billing dashboard “amount owed” drops invoices with status NULL (legacy import): `status NOT IN (…)` is unknown for NULL. Account 42 shows $144 vs $444; account 43 also affected. Fix: COALESCE(status, \'open\') to match the reminder job.'
  },
  repair: { lessonIds: ['ap-p04-joins-nulls'], repIds: ['ap-p04-null-logic'] },
  tags: ['sql', 'null', 'billing']
}

// ── S04 Timestamp boundary ────────────────────────────────────────────────────
const S04_DDL = `CREATE TABLE deliveries (id INTEGER PRIMARY KEY, account_id TEXT, parcel_id TEXT, delivered_at TEXT);`
const S04_SOLUTION = `SELECT id
FROM deliveries
WHERE account_id = 'acct_ny'
  AND delivered_at >= '2026-11-30 05:00:00'
  AND delivered_at < '2026-12-01 05:00:00'`

const S04: AppliedCase = {
  id: 's04-timestamp-boundary',
  code: 'S04',
  unitIds: ['p04'],
  title: 'Nov 30, but whose Nov 30?',
  kind: 'sql',
  difficulty: 3,
  minutes: 25,
  customerReport:
    'We are a courier partner in New York. Our drivers made 5 deliveries on Monday Nov 30. Your daily report says 4, and one of them is from Sunday evening. We pay drivers from this report, so it needs to be right.',
  expectedBehavior: 'The daily report counts deliveries in the account’s own day (New York time), not the UTC day.',
  docs: `### Daily delivery report
- \`delivered_at\` is stored in **UTC**.
- Reports use the **account timezone**. acct_ny is America/New_York, which is UTC−5 in late November (no daylight saving).
- A New York day D runs from \`D 05:00:00\` UTC up to, but not including, \`D+1 05:00:00\` UTC.`,
  evidence: [
    { id: 'cfg-1', label: 'Report filter', kind: 'config', text: `WHERE account_id = ? AND date(delivered_at) = ?   -- ? = '2026-11-30'` },
    { id: 'data-1', label: 'Driver log from the customer (local time)', kind: 'ticket', text: 'Sun 29 Nov 22:00 PCL-3001\nMon 30 Nov 00:00 PCL-3002\nMon 30 Nov 09:20 PCL-3003\nMon 30 Nov 18:30 PCL-3004\nMon 30 Nov 21:10 PCL-3005\nMon 30 Nov 23:59:59 PCL-3008\nTue 1 Dec 00:00 PCL-3006' },
    { id: 'doc-1', label: 'Account settings', kind: 'config', text: 'acct_ny: timezone = America/New_York' }
  ],
  sql: {
    datasets: {
      s04: `${S04_DDL}
INSERT INTO deliveries VALUES
  (1,'acct_ny','PCL-3001','2026-11-30 03:00:00'),(2,'acct_ny','PCL-3002','2026-11-30 05:00:00'),
  (3,'acct_ny','PCL-3003','2026-11-30 14:20:00'),(4,'acct_ny','PCL-3004','2026-11-30 23:30:00'),
  (5,'acct_ny','PCL-3005','2026-12-01 02:10:00'),(6,'acct_ny','PCL-3006','2026-12-01 05:00:00'),
  (7,'acct_la','PCL-3007','2026-11-30 15:00:00'),(8,'acct_ny','PCL-3008','2026-12-01 04:59:59');`,
      s04_hidden: `${S04_DDL}
INSERT INTO deliveries VALUES
  (1,'acct_ny','A','2026-11-30 04:59:59'),(2,'acct_ny','B','2026-11-30 05:00:00'),(3,'acct_ny','C','2026-12-01 04:59:59'),
  (4,'acct_ny','D','2026-12-01 05:00:00'),(5,'acct_la','E','2026-11-30 12:00:00'),(6,'acct_ny','F','2026-11-30 00:00:00'),
  (7,'acct_ny','G','2026-12-01 00:00:00');`
    },
    dataset: 's04',
    schema: `- \`deliveries(id, account_id, parcel_id, delivered_at)\`: \`delivered_at\` is UTC text \`YYYY-MM-DD HH:MM:SS\`.

**Task:** return the \`id\` of every acct_ny delivery made on 2026-11-30 **New York time** (UTC−5). ${READ_ONLY}`,
    starter: `SELECT id
FROM deliveries
WHERE account_id = 'acct_ny' AND date(delivered_at) = '2026-11-30'`
  },
  deliverables: ['A read-only query for the New York day', 'Which rows the report got wrong and why', 'A customer update; a fix note for the report'],
  hints: [
    'Convert the driver log to UTC. Sunday 22:00 in New York is what in UTC?',
    'A local day is a half-open UTC range: start inclusive, next start exclusive.',
    '`>= \'2026-11-30 05:00:00\' AND < \'2026-12-01 05:00:00\'`. Avoid BETWEEN with an end time like 23:59: it misses the last second and fractions.'
  ],
  checks: sqlChecks('s04', S04_SOLUTION),
  diagnosis: {
    question: 'Why is the report off?',
    options: [
      'Two deliveries were recorded twice',
      'The report filters by the UTC calendar day, not the account’s New York day, so the window is shifted by 5 hours',
      'The drivers’ phones have the wrong clock',
      'The report ignores deliveries after 23:00'
    ],
    answer: 1
  },
  keyEvidence: ['cfg-1', 'doc-1', 'data-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Report uses the UTC day; the account day is UTC−5', 'Names both errors: PCL-3001 (Sunday evening) included, PCL-3005 and PCL-3008 (Monday night) excluded'],
    evidence: ['Converts the driver log (data-1) to UTC and matches rows', 'Cites the report filter (cfg-1) and account timezone (doc-1)'],
    resolution: ['Half-open UTC range computed from the account timezone', 'Uses a real timezone library in the report, not a hard-coded −5 (daylight saving changes it in March)'],
    verification: ['Boundary rows: exactly 05:00:00 is in, the next day’s 05:00:00 is out', 'Count is 5 for Nov 30'],
    communication: ['Confirms 5 deliveries and that driver pay should use the corrected list', 'States which earlier daily reports may also be shifted'],
    time: ['Convert times before writing SQL']
  },
  solution: {
    summary:
      'The report uses `date(delivered_at)`, the UTC day. New York’s Nov 30 is 05:00 UTC Nov 30 to 05:00 UTC Dec 1. So PCL-3001 (Sunday 22:00 local) was wrongly included and PCL-3005 and PCL-3008 (Monday night local) were left out. Correct: ids 2, 3, 4, 5, 8.',
    query: S04_SOLUTION,
    customerUpdate:
      'You are right: there were 5 deliveries on Monday Nov 30 your time (PCL-3002, 3003, 3004, 3005 and 3008). Our report used the UTC day instead of New York time, so it included a Sunday-evening delivery and left out two late Monday ones. We are fixing the report to use your account’s timezone; please use this list for driver pay. Earlier daily reports may have the same shift and we will send corrected copies.',
    escalation:
      'Daily delivery report filters with date(delivered_at) (UTC day) and ignores the account timezone. For acct_ny (America/New_York) every day is shifted 5 h. Fix: compute [local midnight, next local midnight) in UTC with a tz library (DST-safe) and filter >= start AND < end.'
  },
  repair: { lessonIds: ['ap-p04-time-scope'], repIds: ['ap-p04-count-affected'] },
  tags: ['sql', 'timestamps', 'timezones']
}

// ── S05 Tenant mismatch ───────────────────────────────────────────────────────
const S05_DDL = `CREATE TABLE orgs (id INTEGER PRIMARY KEY, name TEXT, domain TEXT);
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT, name TEXT);
CREATE TABLE memberships (user_id INTEGER REFERENCES users(id), org_id INTEGER REFERENCES orgs(id), role TEXT, removed_at TEXT, PRIMARY KEY (user_id, org_id));`
const S05_SOLUTION = `SELECT u.id, u.email
FROM memberships m
JOIN users u ON u.id = m.user_id
WHERE m.org_id = 12 AND m.removed_at IS NULL`

const S05: AppliedCase = {
  id: 's05-tenant-mismatch',
  code: 'S05',
  unitIds: ['p04'],
  title: 'A stranger in our seat export',
  kind: 'sql',
  difficulty: 3,
  minutes: 25,
  customerReport:
    'I’m the admin for Harbor Clinic (org 12). Our seat export lists Cho, who works for Harbor Clinic Research — a separate company with its own account — and Fay, whom we removed on Nov 2. It also leaves out our contractor Dev. We pay per seat. Is another organisation able to see our data?',
  expectedBehavior: 'A seat export lists exactly the current members of the org: active memberships in that org, regardless of email domain.',
  docs: `### Seats
- A **seat** is an active membership: a row in \`memberships\` for the org with \`removed_at\` NULL.
- Email domains are **not** tenant boundaries. Two orgs can share a domain; members can use any email.`,
  evidence: [
    { id: 'cfg-1', label: 'Seat export query', kind: 'config', text: `SELECT u.id, u.email FROM users u
JOIN orgs o ON u.email LIKE '%@' || o.domain
WHERE o.id = ?` },
    { id: 'data-1', label: 'orgs table', kind: 'data', text: '12 | Harbor Clinic          | harbor-clinic.example\n19 | Harbor Clinic Research | harbor-clinic.example\n20 | Pinecrest Rehab        | pinecrest.example' },
    { id: 'log-1', label: 'Audit log', kind: 'log', text: '2026-11-02T10:00:00Z org=12 actor=user:1 action=member.removed target=user:6' }
  ],
  sql: {
    datasets: {
      s05: `${S05_DDL}
INSERT INTO orgs VALUES (12,'Harbor Clinic','harbor-clinic.example'),(19,'Harbor Clinic Research','harbor-clinic.example'),(20,'Pinecrest Rehab','pinecrest.example');
INSERT INTO users VALUES (1,'ana@harbor-clinic.example','Ana'),(2,'ben@harbor-clinic.example','Ben'),(3,'cho@harbor-clinic.example','Cho'),
  (4,'dev.contractor@mailbox.example','Dev'),(5,'eli@pinecrest.example','Eli'),(6,'fay@harbor-clinic.example','Fay');
INSERT INTO memberships VALUES (1,12,'admin',NULL),(2,12,'member',NULL),(3,19,'member',NULL),(4,12,'member',NULL),
  (5,20,'admin',NULL),(6,12,'member','2026-11-02 10:00:00');`,
      s05_hidden: `${S05_DDL}
INSERT INTO orgs VALUES (12,'Harbor Clinic','harbor-clinic.example'),(19,'Harbor Clinic Research','harbor-clinic.example'),(20,'Pinecrest Rehab','pinecrest.example');
INSERT INTO users VALUES (1,'ana@harbor-clinic.example','Ana'),(2,'gus@harbor-clinic.example','Gus'),(3,'hal@outside.example','Hal'),
  (4,'ivy@harbor-clinic.example','Ivy'),(5,'jo@pinecrest.example','Jo');
INSERT INTO memberships VALUES (1,12,'admin',NULL),(1,19,'member',NULL),(2,12,'member','2026-10-01 00:00:00'),(2,19,'member',NULL),
  (3,12,'billing',NULL),(4,19,'member',NULL),(5,20,'admin',NULL);`
    },
    dataset: 's05',
    schema: `- \`orgs(id, name, domain)\`
- \`users(id, email, name)\`: a user can belong to several orgs
- \`memberships(user_id, org_id, role, removed_at)\`: \`removed_at\` is NULL while the membership is active

**Task:** return \`id, email\` of every current seat in org 12. ${READ_ONLY}`,
    starter: `SELECT u.id, u.email
FROM users u
JOIN orgs o ON u.email LIKE '%@' || o.domain
WHERE o.id = 12`
  },
  deliverables: ['A read-only query of org 12’s current seats', 'Whether data crossed a tenant boundary, with evidence', 'A customer reply and an internal escalation (it touches tenant isolation)'],
  hints: [
    'Which table says who belongs to an org? The export never reads it.',
    'Join memberships to users, filter on org_id and on active memberships.',
    'Check the hidden-variant cases in your head: a user in two orgs, a user removed from 12 but active in 19.'
  ],
  checks: sqlChecks('s05', S05_SOLUTION),
  diagnosis: {
    question: 'What is wrong with the seat export?',
    options: [
      'Cho was added to org 12 by mistake',
      'It decides membership by email domain instead of the memberships table, so it crosses tenants and ignores removals',
      'The removal on Nov 2 failed',
      'The export is cached from before Nov 2'
    ],
    answer: 1
  },
  keyEvidence: ['cfg-1', 'data-1', 'log-1'],
  decisions: ['fix', 'escalate'],
  lookFors: {
    diagnosis: ['Domain matching is not tenancy: org 19 shares the domain', 'Removal worked (log-1); the export just ignores memberships'],
    evidence: ['Shows Cho’s membership is in org 19 only, Fay’s has removed_at set, Dev is an active member'],
    resolution: ['Export scoped by memberships.org_id and removed_at IS NULL', 'Escalates as a tenant-isolation bug: org 19’s member data appeared in org 12’s export; check billing for wrong seat counts'],
    verification: ['Org 12 returns Ana, Ben, Dev; every org’s export re-checked for foreign users'],
    communication: ['Honest answer to “can another org see our data”: the export showed a name/email of another org’s user; no clinical data involved', 'Does not paste other users’ emails beyond what the admin already saw'],
    time: ['Read the export query first; the bug is in its JOIN']
  },
  solution: {
    summary:
      'The export joins users to orgs by email domain. Org 19 shares Harbor Clinic’s domain, so its member Cho appears; Fay’s membership was removed (log-1) but her email still matches; Dev uses another domain and is missed. Seats come from memberships: org 12 has Ana, Ben and Dev.',
    query: S05_SOLUTION,
    customerUpdate:
      'Thanks for reporting this quickly. Your account is set up correctly: Fay’s removal on Nov 2 worked, and Cho is not a member of your organisation. The seat export itself was wrong: it matched people by email domain instead of by membership. Your current seats are Ana, Ben and Dev, and we will correct any seat charges based on the export. We have escalated the export fix as a priority and will confirm here when it is live.',
    escalation:
      'Tenant isolation: the seat export joins users to orgs by email domain (cfg-1). Orgs 12 and 19 share harbor-clinic.example, so org 12’s export lists org 19’s member and removed members. Impact: names/emails of other tenants’ users in exports; possible seat overbilling. Fix: scope by memberships.org_id AND removed_at IS NULL; audit other shared-domain orgs.'
  },
  repair: { lessonIds: ['ap-p04-time-scope', 'ap-p04-joins-nulls'] },
  tags: ['sql', 'tenancy', 'security']
}

// ── S06 Aggregation double count ──────────────────────────────────────────────
const S06_DDL = `CREATE TABLE accounts (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE invoices (id INTEGER PRIMARY KEY, account_id INTEGER REFERENCES accounts(id), issued_at TEXT, total_cents INTEGER);
CREATE TABLE line_items (id INTEGER PRIMARY KEY, invoice_id INTEGER REFERENCES invoices(id), description TEXT, amount_cents INTEGER);`
const S06_SOLUTION = `SELECT account_id, SUM(total_cents) AS billed_cents
FROM invoices
WHERE issued_at >= '2026-11-01' AND issued_at < '2026-12-01'
GROUP BY account_id`

const S06: AppliedCase = {
  id: 's06-aggregation-double-count',
  code: 'S06',
  unitIds: ['p04'],
  title: 'November revenue is too good to be true',
  kind: 'sql',
  difficulty: 3,
  minutes: 25,
  customerReport:
    'Internal ticket from Finance: the new “Billed by account, November” report shows $900.00 for Oakridge Dental. Their only November invoice was $300.00. Several accounts look inflated. We close the month on Friday.',
  expectedBehavior: 'Billed per account = the sum of invoice totals issued that month. Line items are detail, not extra money.',
  docs: `### Billing tables
- \`invoices.total_cents\` is what the customer was billed, **after** discounts.
- \`line_items\` are the invoice’s lines **before** discounts. An invoice can have zero lines (a manual credit adjustment).`,
  evidence: [
    { id: 'cfg-1', label: 'Report query', kind: 'config', text: `SELECT i.account_id, SUM(i.total_cents)
FROM invoices i JOIN line_items li ON li.invoice_id = i.id
WHERE i.issued_at >= '2026-11-01' AND i.issued_at < '2026-12-01'
GROUP BY i.account_id` },
    { id: 'data-1', label: 'Invoice 12 (Oakridge Dental)', kind: 'data', text: 'invoice 12: total_cents 30000, 3 line items (25000, 3000, 2000)' },
    { id: 'rep-1', label: 'Report output', kind: 'response', text: 'account 1: 28500\naccount 2: 90000\naccount 3: 9900' }
  ],
  sql: {
    datasets: {
      s06: `${S06_DDL}
INSERT INTO accounts VALUES (1,'Lumen Physio'),(2,'Oakridge Dental'),(3,'Juniper Vet');
INSERT INTO invoices VALUES (10,1,'2026-11-03',12000),(11,1,'2026-11-17',4500),(12,2,'2026-11-05',30000),(13,3,'2026-10-31',9900),(14,3,'2026-11-30',9900);
INSERT INTO line_items VALUES (1,10,'Seats x4',10000),(2,10,'SMS add-on',2000),(3,11,'Overage',4500),(4,12,'Seats x10',25000),
  (5,12,'API add-on',3000),(6,12,'Support',2000),(7,13,'Seats x3',9900),(8,14,'Seats x3',9900);`,
      s06_hidden: `${S06_DDL}
INSERT INTO accounts VALUES (1,'Lumen Physio'),(2,'Oakridge Dental'),(3,'Juniper Vet');
INSERT INTO invoices VALUES (20,1,'2026-11-01',9000),(21,1,'2026-12-01',5000),(22,2,'2026-11-10',5000),(23,2,'2026-11-20',2000),(24,3,'2026-10-15',100);
INSERT INTO line_items VALUES (1,20,'Seats',6000),(2,20,'SMS',4000),(3,22,'a',1000),(4,22,'b',1000),(5,22,'c',1000),(6,22,'d',2000),(7,24,'x',100);`
    },
    dataset: 's06',
    schema: `- \`accounts(id, name)\`
- \`invoices(id, account_id, issued_at, total_cents)\`: \`issued_at\` is \`YYYY-MM-DD\`
- \`line_items(id, invoice_id, description, amount_cents)\`: before discounts; an invoice may have none

**Task:** return \`account_id, billed_cents\` for every account with an invoice issued in November 2026. ${READ_ONLY}`,
    starter: `SELECT i.account_id, SUM(i.total_cents) AS billed_cents
FROM invoices i
JOIN line_items li ON li.invoice_id = i.id
WHERE i.issued_at >= '2026-11-01' AND i.issued_at < '2026-12-01'
GROUP BY i.account_id`
  },
  deliverables: ['A corrected read-only query', 'Why the report multiplies totals (with one worked example)', 'A short note to Finance with the corrected figures'],
  hints: [
    'Oakridge: one invoice, $300, three line items, $900 reported. 900 / 300 = ?',
    'A join repeats each invoice row once per matching line item; SUM then adds the total once per copy.',
    'Do you need line_items at all? Summing line amounts instead is also wrong: they are before discounts.'
  ],
  checks: sqlChecks('s06', S06_SOLUTION),
  diagnosis: {
    question: 'Why is Oakridge Dental shown as $900?',
    options: [
      'Oakridge was invoiced three times',
      'Joining invoices to line_items repeats each invoice once per line, so SUM(total) counts it once per line (fan-out)',
      'The report adds October’s invoice',
      'Currency conversion error'
    ],
    answer: 1
  },
  keyEvidence: ['cfg-1', 'data-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Join fan-out: one-to-many join before aggregating a parent column', 'Notes the second bug: invoices with no lines would disappear from an inner join'],
    evidence: ['Worked example: invoice 12 × 3 lines = 90000 (data-1, rep-1)'],
    resolution: ['Aggregate invoices alone, or aggregate line items in a subquery first', 'Does not switch to SUM(line amounts): pre-discount'],
    verification: ['Corrected totals: 16500, 30000, 9900; cross-check one account by hand'],
    communication: ['Finance gets corrected numbers and which accounts were inflated, before the close'],
    time: ['Ratio check (900/300) gets to the cause in a minute']
  },
  solution: {
    summary:
      'The report inner-joins invoices to line_items, so every invoice row is repeated once per line item and SUM(total_cents) counts each invoice that many times (Oakridge: 30000 × 3 = 90000). Sum invoice totals without the join. Summing line items is not a fix: they are before discounts and some invoices have none.',
    query: S06_SOLUTION,
    customerUpdate:
      'Finance: the November report multiplied each invoice by its number of line items. Corrected billed totals: Lumen Physio $165.00, Oakridge Dental $300.00, Juniper Vet $99.00. The fixed query is attached; please use these figures for the close.',
    escalation:
      'Reporting bug: “Billed by account” joins line_items before SUM(invoices.total_cents) → fan-out. Also drops invoices with zero lines. Fix: aggregate invoices only (or pre-aggregate lines in a subquery). Re-run any month already exported.'
  },
  repair: { lessonIds: ['ap-p04-aggregates-duplicates'], repIds: ['ap-p04-fanout-fix'] },
  tags: ['sql', 'aggregates', 'joins']
}

// ── S07 Latest event per entity ───────────────────────────────────────────────
const S07_DDL = `CREATE TABLE parcels (id TEXT PRIMARY KEY, customer_id INTEGER);
CREATE TABLE events (id INTEGER PRIMARY KEY, parcel_id TEXT REFERENCES parcels(id), status TEXT, occurred_at TEXT);`
const S07_SOLUTION = `WITH ranked AS (
  SELECT e.parcel_id, e.status,
         ROW_NUMBER() OVER (PARTITION BY e.parcel_id ORDER BY e.occurred_at DESC, e.id DESC) AS rn
  FROM events e
  JOIN parcels p ON p.id = e.parcel_id
  WHERE p.customer_id = 3
)
SELECT parcel_id, status FROM ranked WHERE rn = 1`

const S07: AppliedCase = {
  id: 's07-latest-event',
  code: 'S07',
  unitIds: ['p04'],
  title: 'Delivered, then back in transit?',
  kind: 'sql',
  difficulty: 3,
  minutes: 25,
  customerReport:
    'Our recipients are calling us: the tracking page says PCL-5001 is "In transit" and PCL-5002 is "Out for delivery", but both were delivered yesterday — we have the proof-of-delivery photos. What is going on?',
  expectedBehavior: 'A parcel’s current status is the status of its latest event by when it happened (`occurred_at`), not by when we received it.',
  docs: `### Tracking events
- Carriers sometimes send events late (“backfill”), hours after they happened.
- \`events.id\` increases in the order we **received** events; \`occurred_at\` is when it **happened**.
- Current status = the event with the latest \`occurred_at\`; if two share it, the one received later (higher id) wins.`,
  evidence: [
    { id: 'cfg-1', label: 'Tracking page status query', kind: 'config', text: 'SELECT parcel_id, status FROM events WHERE id IN (SELECT MAX(id) FROM events GROUP BY parcel_id)' },
    { id: 'log-1', label: 'Ingest log, Nov 30', kind: 'log', text: `11:02:05 received parcel=PCL-5001 status=delivered occurred_at=2026-11-30T11:02:00Z (id 3)
12:40:09 received parcel=PCL-5002 status=delivered occurred_at=2026-11-30T12:40:00Z (id 5)
13:15:44 received parcel=PCL-5002 status=out_for_delivery occurred_at=2026-11-30T08:15:00Z (id 6) backfill=true
19:30:12 received parcel=PCL-5001 status=in_transit occurred_at=2026-11-29T18:00:00Z (id 9) backfill=true` }
  ],
  sql: {
    datasets: {
      s07: `${S07_DDL}
INSERT INTO parcels VALUES ('PCL-5001',3),('PCL-5002',3),('PCL-5003',3),('PCL-5004',4),('PCL-5005',3);
INSERT INTO events VALUES
  (1,'PCL-5001','in_transit','2026-11-29 09:00:00'),(2,'PCL-5001','out_for_delivery','2026-11-30 07:30:00'),
  (3,'PCL-5001','delivered','2026-11-30 11:02:00'),(4,'PCL-5002','in_transit','2026-11-29 10:00:00'),
  (5,'PCL-5002','delivered','2026-11-30 12:40:00'),(6,'PCL-5002','out_for_delivery','2026-11-30 08:15:00'),
  (7,'PCL-5003','in_transit','2026-11-30 09:00:00'),(8,'PCL-5004','delivered','2026-11-30 10:00:00'),
  (9,'PCL-5001','in_transit','2026-11-29 18:00:00');`,
      s07_hidden: `${S07_DDL}
INSERT INTO parcels VALUES ('A',3),('B',3),('C',4),('D',3);
INSERT INTO events VALUES
  (1,'A','in_transit','2026-11-30 10:00:00'),(2,'A','exception','2026-11-30 12:00:00'),(3,'A','in_transit','2026-11-30 12:00:00'),
  (4,'B','delivered','2026-11-30 15:00:00'),(5,'B','out_for_delivery','2026-11-30 09:00:00'),(6,'C','delivered','2026-11-30 01:00:00'),
  (7,'D','created','2026-11-28 08:00:00');`
    },
    dataset: 's07',
    schema: `- \`parcels(id, customer_id)\`
- \`events(id, parcel_id, status, occurred_at)\`: \`id\` = order received; \`occurred_at\` = when it happened (UTC)

**Task:** for each parcel of customer 3 that has events, return \`parcel_id, status\`: the status of its latest event by \`occurred_at\` (ties: higher id wins). ${READ_ONLY}`,
    starter: `SELECT e.parcel_id, e.status
FROM events e
JOIN parcels p ON p.id = e.parcel_id
WHERE p.customer_id = 3
  AND e.id IN (SELECT MAX(id) FROM events GROUP BY parcel_id)`
  },
  deliverables: ['A read-only query of each parcel’s true current status', 'Why the page shows old statuses (with log lines)', 'A customer update'],
  hints: [
    'Look at log-1: which events arrived last, and when did they happen?',
    'Latest by `id` is latest received. You need latest by `occurred_at`.',
    'ROW_NUMBER() OVER (PARTITION BY parcel_id ORDER BY occurred_at DESC, id DESC), keep rn = 1.'
  ],
  checks: sqlChecks('s07', S07_SOLUTION),
  diagnosis: {
    question: 'Why do delivered parcels show older statuses?',
    options: [
      'The carrier cancelled the deliveries',
      'The page picks the last event received (MAX(id)); late backfilled events that happened earlier overwrite the real latest status',
      'The deliveries were recorded for the wrong parcel',
      'A timezone bug moves delivered events to the next day'
    ],
    answer: 1
  },
  keyEvidence: ['cfg-1', 'log-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Received order vs occurred order; backfill arrives out of order'],
    evidence: ['Cites the backfill lines in log-1 (ids 6 and 9) and the MAX(id) query (cfg-1)'],
    resolution: ['Status from latest occurred_at with a deterministic tie-break', 'Optionally: ignore a backfilled event that is older than the current status when updating a stored status'],
    verification: ['PCL-5001 and PCL-5002 return delivered; a tie case returns the higher id'],
    communication: ['Confirms both parcels were delivered and the page will be corrected; no blame on the carrier'],
    time: ['Read the log before the SQL']
  },
  solution: {
    summary:
      'The tracking page uses the latest event received (MAX(id)). Carriers backfill events late, so an older in_transit (id 9) and out_for_delivery (id 6) arrived after delivered and replaced it. Rank events by occurred_at (ties by id) per parcel and take the first.',
    query: S07_SOLUTION,
    customerUpdate:
      'Both parcels were delivered on Nov 30 (PCL-5001 at 11:02 UTC, PCL-5002 at 12:40 UTC). Our tracking page showed an older status because the carrier sent some earlier scans late, and the page used the most recently received scan instead of the most recent one. We are fixing the page to order scans by when they happened.',
    escalation:
      'Tracking status uses MAX(events.id) (receive order). Backfilled events (log-1: ids 6, 9) overwrite newer statuses. Fix: order by occurred_at DESC, id DESC per parcel. Check other customers with backfill=true events.'
  },
  repair: { lessonIds: ['ap-p04-aggregates-duplicates'], repIds: ['ap-p04-latest-per-parcel'] },
  tags: ['sql', 'window-functions', 'out-of-order']
}

// ── S08 Affected-customer count ───────────────────────────────────────────────
const S08_DDL = `CREATE TABLE labels (id INTEGER PRIMARY KEY, customer_id INTEGER, carrier TEXT, service TEXT, created_at TEXT, is_test INTEGER);`
const S08_SOLUTION = `SELECT COUNT(DISTINCT customer_id) AS affected_customers, COUNT(*) AS affected_labels
FROM labels
WHERE carrier = 'swiftpost' AND service = 'express' AND is_test = 0
  AND created_at >= '2026-11-28 14:00:00' AND created_at < '2026-11-28 16:30:00'`

const S08: AppliedCase = {
  id: 's08-affected-customers',
  code: 'S08',
  unitIds: ['p04'],
  title: 'How many customers got bad labels?',
  kind: 'sql',
  difficulty: 3,
  minutes: 25,
  customerReport:
    'Incident follow-up from the on-call engineer: “Between 14:00 and the 16:30 deploy on Nov 28 (UTC), SwiftPost express labels were printed with the wrong barcode. We need the number of affected customers and labels for the incident report and the outreach email. Test-mode labels don’t matter.”',
  expectedBehavior: 'Impact = distinct real customers and labels in the half-open window [14:00, 16:30) for SwiftPost express, excluding test labels.',
  docs: `### Labels
- \`is_test = 1\` for labels created with a test API key; they never ship.
- The fix was deployed at **16:30:00 UTC**; labels created at or after that are correct.`,
  evidence: [
    { id: 'log-1', label: 'Deploy log', kind: 'log', text: '2026-11-28T13:58:41Z deploy label-service v412 (barcode encoder change)\n2026-11-28T16:30:00Z deploy label-service v413 (revert encoder)' },
    { id: 'log-2', label: 'First error report', kind: 'log', text: '2026-11-28T14:00:00Z first label with invalid checksum: label 2 (swiftpost/express)' },
    { id: 'note-1', label: 'Draft incident report', kind: 'note', text: 'Impact: 6 customers, 6 labels (from a quick COUNT with BETWEEN 14:00 and 16:30).' }
  ],
  sql: {
    datasets: {
      s08: `${S08_DDL}
INSERT INTO labels VALUES
  (1,101,'swiftpost','express','2026-11-28 13:59:59',0),(2,101,'swiftpost','express','2026-11-28 14:00:00',0),
  (3,101,'swiftpost','express','2026-11-28 14:45:00',0),(4,102,'swiftpost','express','2026-11-28 15:10:00',0),
  (5,103,'swiftpost','ground','2026-11-28 15:20:00',0),(6,104,'parcelo','express','2026-11-28 15:30:00',0),
  (7,105,'swiftpost','express','2026-11-28 16:00:00',1),(8,106,'swiftpost','express','2026-11-28 16:29:59',0),
  (9,107,'swiftpost','express','2026-11-28 16:30:00',0);`,
      s08_hidden: `${S08_DDL}
INSERT INTO labels VALUES
  (1,201,'swiftpost','express','2026-11-28 14:00:00',0),(2,201,'swiftpost','express','2026-11-28 14:10:00',0),
  (3,201,'swiftpost','express','2026-11-28 14:20:00',0),(4,202,'swiftpost','express','2026-11-28 16:30:00',0),
  (5,203,'swiftpost','express','2026-11-28 15:00:00',1),(6,204,'swiftpost','express','2026-11-28 15:00:00',0);`
    },
    dataset: 's08',
    schema: `- \`labels(id, customer_id, carrier, service, created_at, is_test)\`: \`created_at\` is UTC text; \`is_test\` is 0 or 1

**Task:** one row, two columns: \`affected_customers, affected_labels\`. ${READ_ONLY}`,
    starter: `SELECT COUNT(customer_id) AS affected_customers, COUNT(*) AS affected_labels
FROM labels
WHERE carrier = 'swiftpost' AND service = 'express'
  AND created_at BETWEEN '2026-11-28 14:00:00' AND '2026-11-28 16:30:00'`
  },
  deliverables: ['A read-only impact query', 'The corrected numbers for the incident report, with the three mistakes in the draft named', 'The list of customer ids for outreach (a second query)'],
  hints: [
    'COUNT(customer_id) counts rows, not customers. Customer 101 has two labels.',
    'BETWEEN includes both ends. Is a label at exactly 16:30:00 affected?',
    'The ticket says test labels do not matter.'
  ],
  checks: sqlChecks('s08', S08_SOLUTION),
  diagnosis: {
    question: 'Why is the draft’s “6 customers, 6 labels” wrong?',
    options: [
      'It is right; every label in the window is affected',
      'It counts rows not distinct customers, includes the 16:30:00 label after the fix, and includes a test label',
      'It should count all carriers, not just SwiftPost',
      'It misses labels from before 14:00'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'note-1'],
  decisions: ['fix', 'escalate'],
  lookFors: {
    diagnosis: ['Three errors: COUNT vs COUNT(DISTINCT), closed vs half-open end, test labels included'],
    evidence: ['Window taken from the deploy log (log-1), not guessed', 'Corrects the draft (note-1) with numbers from the query'],
    resolution: ['3 customers, 4 labels; outreach list = SELECT DISTINCT customer_id with the same filter'],
    verification: ['Boundary rows checked by hand: 13:59:59 out, 14:00:00 in, 16:29:59 in, 16:30:00 out'],
    communication: ['Incident report states the window and filter used, so others can reproduce the number'],
    time: ['One query; check boundaries before sending numbers']
  },
  solution: {
    summary:
      'Affected = SwiftPost express, not test, created in [14:00:00, 16:30:00). That is labels 2, 3, 4 and 8 from customers 101, 102 and 106: 3 customers, 4 labels. The draft counted rows as customers, used BETWEEN (including the 16:30:00 label made after the fix) and included a test label.',
    query: S08_SOLUTION,
    customerUpdate:
      'Incident report impact (corrected): 3 customers, 4 SwiftPost express labels created 2026-11-28 14:00:00–16:29:59 UTC (test labels excluded). Query attached so the number can be reproduced. Outreach list: customers 101, 102, 106.',
    escalation:
      'Please update the incident report: impact is 3 customers / 4 labels, not 6/6. Filter: carrier=swiftpost, service=express, is_test=0, created_at >= 14:00:00 and < 16:30:00 (v413 deploy). Affected labels need reprinting; suggest proactive outreach to the 3 customers.'
  },
  repair: { lessonIds: ['ap-p04-time-scope'], repIds: ['ap-p04-count-affected'] },
  tags: ['sql', 'impact', 'incident']
}

export const CASES_SQL: AppliedCase[] = [S01, S02, S03, S04, S05, S06, S07, S08]
