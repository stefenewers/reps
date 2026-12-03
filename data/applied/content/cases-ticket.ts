import type { AppliedCase } from '@/data/applied/types'

/**
 * Ticket cases T01–T12: support tickets with evidence and no code to run. Graded by diagnosis, cited evidence, the
 * decision (several are escalate / more-info / no-action) and the written reply. Everything is synthetic: "Halden" is
 * an invented health-data API, the customers, people, keys and patient details are made up.
 */

const md = (...lines: string[]) => lines.join('\n')

/** The synthetic product every ticket here uses. */
const HALDEN = md(
  '# Halden Health API (synthetic docs excerpt)',
  '',
  'Halden connects your users’ wearables and lab orders to your app through one API.',
  '',
  '- **Base URLs**: production `https://api.halden.example`, sandbox `https://api.sandbox.halden.example`.',
  '- **Auth**: send your key in the `x-halden-key` header. Keys starting `hk_live_` work only in production; keys starting `hk_test_` work only in sandbox. A key from the wrong environment returns `401 invalid_api_key`.',
  '- **Users**: `POST /v1/users` with your own `client_user_id` returns a Halden `user_id`.',
  '- **Connections**: your user connects a device through Halden Link; you receive `connection.created`.',
  '- All timestamps are ISO 8601 in UTC.'
)

const t01: AppliedCase = {
  id: 't01-backfill-in-progress',
  code: 'T01',
  unitIds: ['p08'],
  title: 'Connected, but no sleep data',
  kind: 'ticket',
  difficulty: 2,
  minutes: 15,
  customerReport: md(
    'From: Leah (engineer), Stride Health — 2026-12-02 14:21 UTC',
    '',
    '"Our test user connected their PulseBand about 20 minutes ago. Steps came through fine but `GET /v1/users/usr_5521/sleep` returns an empty list. We launch this feature to all users next week. Is sleep broken for PulseBand?"'
  ),
  expectedBehavior: 'After a connection, Halden backfills historical data per resource and sends `backfill.completed` for each when done; sleep data is then available from the sleep endpoint.',
  docs: md(
    HALDEN,
    '',
    '## Backfill and events',
    '',
    'When a user connects, Halden imports up to 90 days of history **per resource** (steps, sleep, heart rate…).',
    '',
    '- `backfill.progress` is sent as each resource imports, with a percentage.',
    '- `backfill.completed` is sent once per resource when its history is available. It carries no data: fetch it from the resource endpoint.',
    '- Backfill time depends on the provider and the amount of history: **from a few minutes to several hours**. Resources complete independently.',
    '- While a resource is still backfilling, its endpoint returns `"backfill": "in_progress"` alongside any data imported so far.'
  ),
  evidence: [
    {
      id: 'req-1',
      label: 'The customer’s request (from our request log)',
      kind: 'request',
      text: '2026-12-02T14:19:40Z req=r-40871 org=stride env=production\nGET /v1/users/usr_5521/sleep?start=2026-11-01&end=2026-12-02'
    },
    { id: 'res-1', label: 'Our response to r-40871', kind: 'response', text: 'HTTP 200\n{"user_id": "usr_5521", "data": [], "backfill": "in_progress"}' },
    {
      id: 'ev-1',
      label: 'Events sent to Stride for usr_5521',
      kind: 'log',
      text: md(
        '14:02:11Z evt_a01 connection.created   provider=pulseband',
        '14:04:30Z evt_a02 backfill.progress    resource=steps pct=50',
        '14:08:02Z evt_a03 backfill.completed   resource=steps',
        '14:09:15Z evt_a04 backfill.progress    resource=sleep pct=35',
        '14:16:48Z evt_a05 backfill.progress    resource=sleep pct=60',
        '(no backfill.completed for sleep yet)'
      )
    },
    { id: 'data-1', label: 'Internal metric: PulseBand sleep backfill duration, last 7 days', kind: 'data', text: 'completed jobs: 1,912 | median 42 min | p95 3 h 05 min | failed 0.3%' },
    { id: 'log-1', label: 'Sleep import worker, usr_5521', kind: 'log', text: '14:17:02Z job=bf-sleep-5521 provider=pulseband status=running pages_done=6/10 errors=0' },
    { id: 'note-1', label: 'Status page', kind: 'note', text: 'All systems operational. No incidents in the last 7 days.' }
  ],
  deliverables: ['Expected vs actual in one line each', 'Diagnosis with cited evidence ids', 'Decision', 'A reply to Leah that tells her what to wait for and how to know it is done'],
  hints: [
    'Compare the steps events with the sleep events for the same user.',
    'What does the response body say besides the empty list?',
    'How long does the docs say backfill can take, and what does the metric say is normal?'
  ],
  checks: [],
  diagnosis: {
    question: 'Why is the sleep list empty?',
    options: [
      'Stride’s key lacks permission for sleep data',
      'Sleep backfill for this user is still running, which the docs describe as normal; it has not sent backfill.completed yet',
      'Sleep ingestion for PulseBand is broken on our side',
      'Stride’s date range is wrong'
    ],
    answer: 1
  },
  keyEvidence: ['res-1', 'ev-1', 'log-1', 'data-1'],
  decisions: ['no-action', 'workaround'],
  lookFors: {
    diagnosis: ['Names the cause as backfill in progress for sleep, not a bug', 'Notes resources complete independently (steps done at 14:08, sleep at 60%)'],
    evidence: ['Cites `"backfill": "in_progress"` in res-1 and the missing sleep backfill.completed in ev-1', 'Uses the metric (median 42 min, p95 ~3 h) to say 20 minutes is normal', 'Checks the worker log: running, no errors'],
    resolution: ['Working as designed: explain and point to the `backfill.completed` event for sleep', 'Suggests building the launch flow on that event (or showing "importing…" while in_progress)'],
    verification: ['Offers to confirm when backfill.completed for sleep is sent, or to look again if none arrives in ~3 hours'],
    communication: ['No blame; answers the real worry (launch next week)', 'No promise of an exact time the docs do not give', 'Short and specific: ids, event names'],
    time: ['Under 15 minutes: no deep dive needed once the backfill state is clear']
  },
  solution: {
    summary:
      'Not a bug. Sleep backfill for usr_5521 is at 60% with no errors (ev-1, log-1); the response itself says backfill in_progress (res-1). Steps finished first because resources backfill independently. Twenty minutes is well under the normal duration (median 42 min, p95 ~3 h, data-1). Explain, and recommend building on backfill.completed.',
    customerUpdate: md(
      'Hi Leah,',
      '',
      'Sleep for PulseBand is working; this user’s sleep history is still importing. Your 14:19 UTC request returned `"backfill": "in_progress"`, and the import for usr_5521 is about 60% done with no errors. Steps finished earlier because each data type imports on its own.',
      '',
      'Imports usually take under an hour and can take a few hours for long histories. You will get a `backfill.completed` event with `resource=sleep` when it is ready; that is the best trigger for your launch flow (and you can show "importing" while the response says `in_progress`).',
      '',
      'I’ll check this user again at 17:30 UTC and let you know either way.'
    )
  },
  repair: { lessonIds: ['ap-p08-reading-docs', 'ap-p08-junction-product'], repIds: ['ap-p08-pick-severity'] },
  tags: ['docs', 'events', 'working-as-designed']
}

const t02: AppliedCase = {
  id: 't02-sandbox-key-in-production',
  code: 'T02',
  unitIds: ['p08'],
  title: '401 on every call after a deploy',
  kind: 'ticket',
  difficulty: 2,
  minutes: 15,
  customerReport: md(
    'From: Omar, Kestrel Care — 2026-12-02 16:22 UTC — Priority: Urgent',
    '',
    '"Since our deploy at 16:00 every call to your API returns 401. Nothing changed on our side except the deploy, which didn’t touch the Halden code. Here’s the key we use so you can check it: hk_test_8Ka93LmQx2Vb. Our patients can’t see anything. Please fix ASAP."'
  ),
  expectedBehavior: 'Production requests authenticated with a production (`hk_live_`) key return 200.',
  docs: HALDEN,
  evidence: [
    {
      id: 'req-1',
      label: 'Request log for org kestrel (production), 15:50–16:20 UTC',
      kind: 'log',
      text: md(
        '15:58:12Z req=r-6101 host=api.halden.example key=hk_live_…4f2a GET /v1/users/usr_88/summary 200',
        '15:59:47Z req=r-6102 host=api.halden.example key=hk_live_…4f2a GET /v1/users/usr_91/summary 200',
        '16:01:05Z req=r-6110 host=api.halden.example key=hk_test_…Qx2V GET /v1/users/usr_88/summary 401',
        '16:01:09Z req=r-6111 host=api.halden.example key=hk_test_…Qx2V GET /v1/users/usr_91/summary 401',
        '… 412 more, all 401, all key=hk_test_…Qx2V'
      )
    },
    { id: 'res-1', label: 'Response body for r-6110', kind: 'response', text: 'HTTP 401\n{"error": "invalid_api_key", "detail": "This key is not valid for the production environment."}' },
    { id: 'data-1', label: 'Production auth metric, all orgs, 15:30–16:30 UTC', kind: 'data', text: '401 rate: 0.4% (normal range 0.2–0.6%). Only org kestrel changed: 0% → 100% at 16:01.' },
    { id: 'cfg-1', label: 'Kestrel’s keys (Dashboard view)', kind: 'config', text: 'hk_live_…4f2a  production  active  last used 15:59:47Z\nhk_test_…Qx2V  sandbox     active  last used 16:20:30Z' },
    { id: 'note-1', label: 'Status page', kind: 'note', text: 'All systems operational.' }
  ],
  deliverables: ['Diagnosis with evidence ids', 'Decision', 'A reply to Omar that fixes the problem without repeating his key', 'One safety step about the key he pasted'],
  hints: ['Compare the key on the 15:58 requests with the 16:01 requests.', 'Read the 401 body.', 'Is anyone else seeing 401s?'],
  checks: [],
  diagnosis: {
    question: 'What causes the 401s?',
    options: [
      'Our production auth service is failing',
      'Kestrel’s production key was revoked',
      'Their deploy switched the app to their sandbox (hk_test_) key while still calling production',
      'They stopped sending the auth header'
    ],
    answer: 2
  },
  keyEvidence: ['req-1', 'res-1', 'data-1', 'cfg-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Sandbox key used against the production host since the 16:00 deploy'],
    evidence: ['The key prefix changes from hk_live_ to hk_test_ at 16:01 (req-1)', 'The 401 body names the environment (res-1)', 'Only Kestrel is affected (data-1); the live key is still active (cfg-1)'],
    resolution: ['Tell them to set the production key (the hk_live_ key ending 4f2a) in their production config, likely an environment variable their deploy changed', 'Advise rotating the test key because it was posted in a ticket'],
    verification: ['Ask for the next request id or watch their log turn to 200; confirm before saying it is fixed'],
    communication: ['Never repeats the key; refers to keys by last four characters', 'No blame: "your 16:00 deploy appears to have switched the key"', 'Urgent tone matched with a fast, exact answer'],
    time: ['A five-minute diagnosis once req-1 is read; do not escalate to engineering']
  },
  secrets: ['hk_test_8Ka93LmQx2Vb'],
  solution: {
    summary:
      'Since 16:01 Kestrel’s production calls carry their sandbox key (hk_test_…Qx2V) instead of the production key (hk_live_…4f2a) used until 15:59 (req-1, cfg-1). The 401 body says the key is not valid for production (res-1); nobody else is affected (data-1). Their deploy changed the key configuration. Fix on their side; rotate the pasted test key.',
    customerUpdate: md(
      'Hi Omar,',
      '',
      'Found it. Since 16:01 UTC your production requests are being sent with your sandbox key (the one starting hk_test_) instead of your production key (hk_live_ …4f2a), which you used until 15:59. Sandbox keys are rejected in production, which is the 401 you see. It is likely an environment variable your 16:00 deploy changed.',
      '',
      'Fix: set your production config to the hk_live_ key ending 4f2a (still active in your Dashboard) and redeploy or restart. I’m watching your requests and will confirm as soon as they return 200.',
      '',
      'One more thing: because the sandbox key was shared in this ticket, please rotate it in the Dashboard. Please don’t send keys in tickets; the last four characters are enough for us to identify one.'
    )
  },
  repair: { lessonIds: ['ap-p08-interview', 'ap-p09-safe-handling'], repIds: ['ap-p08-next-owner', 'ap-p09-spot-sensitive'] },
  tags: ['auth', 'environment', 'secrets']
}

const t03: AppliedCase = {
  id: 't03-pagination-misread',
  code: 'T03',
  unitIds: ['p08'],
  title: '"Your API caps us at 100 orders"',
  kind: 'ticket',
  difficulty: 1,
  minutes: 10,
  customerReport: md(
    'From: Sam, Northwind Clinics — 2026-12-02 10:12 UTC',
    '',
    '"Our month-end export only gets 100 lab orders, but we placed 340 in November. Is there a cap on our plan? We need all of them for billing by Friday."'
  ),
  expectedBehavior: 'Listing orders with pagination returns all 340 November orders across pages.',
  docs: md(
    HALDEN,
    '',
    '## Listing orders',
    '',
    '`GET /v1/orders?created_after=…&created_before=…&limit=…&cursor=…`',
    '',
    '- Results are paginated. `limit` defaults to 100 (max 200).',
    '- The response has `data` (the page) and `next_cursor`. When `next_cursor` is not null, call again with `cursor=<next_cursor>` and the same filters. Stop when it is null.',
    '- There is no plan-based limit on list endpoints.'
  ),
  evidence: [
    { id: 'req-1', label: 'Northwind’s request', kind: 'request', text: '2026-12-02T10:05:31Z req=r-2201 GET /v1/orders?created_after=2026-11-01T00:00:00Z&created_before=2026-12-01T00:00:00Z' },
    { id: 'res-1', label: 'Our response (trimmed)', kind: 'response', text: 'HTTP 200\n{"data": [ …100 orders… ], "next_cursor": "c_MTAw"}' },
    {
      id: 'code-1',
      label: 'Snippet Sam pasted from their export job',
      kind: 'note',
      text: 'r = http.get(BASE + "/v1/orders", params={"created_after": start, "created_before": end}, headers=auth)\nrows = r.json()["data"]\nwrite_csv(rows)'
    },
    { id: 'data-1', label: 'Read-only count from our orders table', kind: 'data', text: "SELECT COUNT(*) FROM orders WHERE org_id = 'northwind' AND created_at >= '2026-11-01' AND created_at < '2026-12-01';\n→ 340" },
    { id: 'req-2', label: 'Request log: Northwind cursor requests in the last 30 days', kind: 'log', text: '0 requests with a cursor parameter.' }
  ],
  deliverables: ['Diagnosis with evidence ids', 'Decision', 'A reply that solves the real need (all 340 orders for billing), with the paging loop'],
  hints: ['What is in the response besides `data`?', 'Does their code ever look at that field?'],
  checks: [],
  diagnosis: {
    question: 'Why do they only get 100?',
    options: ['Their plan caps list results at 100', 'The list is paginated and their export reads only the first page', 'Orders after the 100th failed to save', 'Their date filter excludes most of November'],
    answer: 1
  },
  keyEvidence: ['res-1', 'code-1', 'data-1', 'req-2'],
  decisions: ['fix', 'no-action'],
  lookFors: {
    diagnosis: ['Pagination: first page of 100 only; no plan cap'],
    evidence: ['`next_cursor` is non-null in res-1', 'code-1 never reads next_cursor; req-2 shows no cursor requests', 'data-1 confirms 340 orders exist, so nothing is lost'],
    resolution: ['Show the loop: call again with cursor until next_cursor is null (or use limit=200 to make fewer calls)', 'Mention the docs section kindly; note the docs might say it more prominently'],
    verification: ['Ask them to confirm the export now has 340 rows (the count we see)'],
    communication: ['Answers "is there a cap" directly (no) and then the real need (all 340 by Friday)', 'Gives a small code sketch, no blame'],
    time: ['A 10-minute ticket: do not over-investigate']
  },
  solution: {
    summary: 'Working as designed: GET /v1/orders is paginated (100 per page by default). The response had next_cursor c_MTAw (res-1) but their export reads only data (code-1, req-2). 340 orders exist (data-1). Show the paging loop; confirm 340 rows.',
    customerUpdate: md(
      'Hi Sam,',
      '',
      'Good news: there is no cap on your plan, and all 340 November orders are there. The orders list is paginated, 100 per page. Your response includes `"next_cursor": "c_MTAw"`; calling again with `cursor=c_MTAw` (same date filters) gives the next page, until `next_cursor` is null:',
      '',
      '```',
      'rows, cursor = [], None',
      'while True:',
      '    params = {"created_after": start, "created_before": end, "limit": 200}',
      '    if cursor:',
      '        params["cursor"] = cursor',
      '    page = http.get(BASE + "/v1/orders", params=params, headers=auth).json()',
      '    rows += page["data"]',
      '    cursor = page["next_cursor"]',
      '    if not cursor:',
      '        break',
      '```',
      '',
      'Your export should then have 340 rows. If it has any other number, send me the request ids and I’ll check right away.'
    )
  },
  repair: { lessonIds: ['ap-p08-reading-docs'], repIds: ['ap-p08-next-owner'] },
  tags: ['docs', 'pagination', 'working-as-designed']
}

const t04: AppliedCase = {
  id: 't04-regional-outage',
  code: 'T04',
  unitIds: ['p09'],
  title: '503s for several customers in one region',
  kind: 'ticket',
  difficulty: 3,
  minutes: 20,
  customerReport: md(
    'From: Priya, Brightpath — 2026-12-02 09:52 UTC — Priority: Urgent',
    '',
    '"Since about 09:40 UTC our calls to /v1/results fail with 503. Clinicians can’t see lab results in our app. Is something down? Your status page says everything is fine."'
  ),
  expectedBehavior: '`GET /v1/results` returns 200 in production for all regions.',
  docs: md(HALDEN, '', '- Regions: organisations live in `US` or `EU`; each region is served separately.', '- `503 service_unavailable` means a temporary problem on Halden’s side. Retry with backoff.'),
  evidence: [
    {
      id: 'log-1',
      label: 'API gateway, US region, GET /v1/results, 09:38–09:50 UTC (sample)',
      kind: 'log',
      text: md(
        '09:38:40Z req=r-7702 org=org_204 status=200 upstream=- ms=88',
        '09:40:12Z req=r-7741 org=org_118 status=503 upstream=- ms=5002',
        '09:41:02Z req=r-7781 org=org_204 status=503 upstream=- ms=5001',
        '09:42:30Z req=r-7785 org=org_377 status=200 upstream=- ms=4120',
        '09:44:15Z req=r-7790 org=org_204 status=503 upstream=- ms=5003'
      )
    },
    { id: 'log-2', label: 'results-service error log, US', kind: 'log', text: '09:40:09Z ERROR results-service: connection pool exhausted (max=20, waiting=143)\n09:40:11Z ERROR results-service: request timed out waiting for db connection (5000 ms)' },
    { id: 'data-1', label: 'Metric: GET /v1/results 5xx rate by region', kind: 'data', text: 'US: 0.1% until 09:39, 38% from 09:40 (rising) | EU: 0.1% throughout' },
    { id: 'cfg-1', label: 'Deploy log', kind: 'config', text: '2026-12-02 09:37 UTC  results-service v2.14  region=US  "move results queries to new read replica"  deployed by ci' },
    { id: 'note-1', label: 'Public status page at 09:52', kind: 'note', text: 'All systems operational (last updated 08:00 UTC).' },
    { id: 'tkt-1', label: 'Other open tickets since 09:40', kind: 'ticket', text: '#5531 org_118 "results endpoint timing out"; #5534 org_377 "slow results"' }
  ],
  deliverables: ['Diagnosis: whose failure and the suspected layer', 'Decision and the next owner', 'Internal escalation (incident)', 'Customer update with a next-update time'],
  hints: ['Is it one customer or many? One region or both?', 'Look for an upstream partner in the logs.', 'What changed just before 09:40?'],
  checks: [],
  diagnosis: {
    question: 'Whose failure is this?',
    options: [
      'Brightpath’s client: they are sending bad requests',
      'A third-party lab partner outage',
      'Our platform: results-service in the US region, starting minutes after the 09:37 deploy',
      'A network problem at Brightpath'
    ],
    answer: 2
  },
  keyEvidence: ['log-1', 'log-2', 'data-1', 'cfg-1', 'tkt-1'],
  decisions: ['escalate'],
  lookFors: {
    diagnosis: ['Platform incident in US results-service; deploy at 09:37 is the suspected trigger (correlation, not proof)', 'Not the customer and not a partner (upstream=- in log-1)'],
    evidence: ['Several orgs affected (log-1, tkt-1), US only (data-1)', 'Pool exhaustion and 5 s timeouts (log-2) match the ~5000 ms 503s', 'Deploy 3 minutes earlier (cfg-1); the status page has not been updated (note-1)'],
    resolution: ['Escalate now as an incident to the on-call/results owner with the evidence; suggest assessing a rollback of v2.14 (their call)', 'Flag that the status page needs updating', 'Link the other tickets so customers get one consistent message'],
    verification: ['After mitigation, check the 5xx rate returns to ~0.1% and Brightpath’s calls return 200 before telling customers it is resolved'],
    communication: ['Customer update admits the problem, gives scope and a next-update time; no root cause promised; retry-with-backoff advice', 'Escalation leads with impact and timestamps in UTC'],
    time: ['Escalate within minutes; do not wait for root cause']
  },
  solution: {
    summary:
      'Platform incident: since 09:40 UTC, GET /v1/results in the US region returns 503 for several orgs (log-1, tkt-1; US only per data-1). results-service is exhausting its DB connection pool (log-2), three minutes after v2.14 moved results queries to a new read replica (cfg-1). Escalate as an incident now, update the status page, tell customers.',
    escalation: md(
      'Title: GET /v1/results 503s in US since 09:40 UTC, several orgs (S1)',
      'Impact: production, US region. 5xx rate 38% and rising (normal 0.1%). Affected orgs include org_204, org_118, org_377 (tickets #5531, #5534 + Brightpath). Clinicians cannot see lab results. EU unaffected.',
      'Window: 09:40 UTC → ongoing.',
      'IDs: r-7741 (09:40:12Z), r-7781 (09:41:02Z), r-7790 (09:44:15Z).',
      'Evidence: results-service "connection pool exhausted (max=20, waiting=143)" at 09:40:09Z; 503s take ~5000 ms, matching the DB wait timeout.',
      'Suspected layer: results-service v2.14, deployed to US at 09:37 UTC ("move results queries to new read replica"). Correlation only, not proven.',
      'Tried: checked gateway logs and per-region metrics; no upstream partner involved.',
      'Ask: on-call to assess rollback of v2.14 in US; status page owner to post an incident.',
      'Customers told: acknowledged at ~10:00 UTC, next update by 10:30 UTC.'
    ),
    customerUpdate: md(
      'Hi Priya,',
      '',
      'You’re right, and thank you for the quick report. Since 09:40 UTC, requests to /v1/results in our US region are failing with 503 for several customers. The problem is on our side; your integration is fine. Our engineers are working on it now.',
      '',
      'Meanwhile: retries with backoff will succeed for some requests; please avoid tight retry loops. I’ll update you by 10:30 UTC, or sooner if it changes, and our status page will be updated shortly.'
    )
  },
  repair: { lessonIds: ['ap-p09-signals', 'ap-p08-updates'], repIds: ['ap-p09-whose-failure', 'ap-p09-escalation-note'] },
  tags: ['outage', 'escalation', 'incident']
}

const t05: AppliedCase = {
  id: 't05-not-enough-evidence',
  code: 'T05',
  unitIds: ['p08'],
  title: '"Nothing works!!!"',
  kind: 'ticket',
  difficulty: 2,
  minutes: 12,
  customerReport: md('From: Dev team, Lumen Wellness — 2026-12-02 13:05 UTC — Priority: Urgent', '', '"Nothing works since yesterday!!! Fix ASAP, our users are complaining."'),
  expectedBehavior: 'Unknown: the ticket does not say what they tried, where, or what happened.',
  docs: HALDEN,
  evidence: [
    { id: 'req-1', label: 'Request log, org lumen, both environments, last 72 h', kind: 'log', text: 'production: 0 requests since 2026-11-30T22:14Z (last: 200)\nsandbox: 0 requests since 2026-11-29T18:02Z' },
    { id: 'log-1', label: 'Webhook deliveries to Lumen’s endpoint, last 24 h', kind: 'log', text: '212 deliveries, 212 × HTTP 200 from their endpoint, median 140 ms' },
    { id: 'data-1', label: 'Platform metrics, last 24 h', kind: 'data', text: 'Error rates normal in both regions. No incidents.' },
    { id: 'cfg-1', label: 'Lumen account', kind: 'config', text: 'Region US. Keys: one production key, active, last used 2026-11-30T22:14Z. No key changes this month.' }
  ],
  deliverables: ['What the evidence does and does not show', 'Decision', 'A reply asking for the specific missing information'],
  hints: ['Did any of their requests reach us yesterday or today?', 'What would you need to see to start debugging?'],
  checks: [],
  diagnosis: {
    question: 'What can you honestly conclude so far?',
    options: [
      'Our API is down for Lumen',
      'Their key was revoked',
      'No API requests from Lumen have reached us since Nov 30 and webhooks to them succeed; the cause is unknown, possibly before our API (their app, network, base URL). Need specifics',
      'Webhook delivery to Lumen is failing'
    ],
    answer: 2
  },
  keyEvidence: ['req-1', 'log-1', 'data-1', 'cfg-1'],
  decisions: ['more-info'],
  lookFors: {
    diagnosis: ['Insufficient evidence; does not invent a cause', 'Notes that their requests stopped reaching us after Nov 30 22:14 UTC while webhooks to them still succeed'],
    evidence: ['Zero requests in req-1; 212 successful deliveries in log-1', 'Platform normal (data-1); key unchanged (cfg-1)'],
    resolution: ['Asks for: what “nothing works” means for users, an example request (method, URL including host, time with time zone), the full response or error, any request id, environment, and what changed around Nov 30 / Dec 1', 'Shares what we see (no requests arriving) as a lead: check base URL, outbound network, deploys'],
    verification: ['Will match their example against our logs as soon as it arrives'],
    communication: ['Calm, takes the urgency seriously, asks a short numbered list of questions, gives the lead we already have', 'Does not say "works on our side" dismissively'],
    time: ['Reply within minutes rather than investigating blind']
  },
  solution: {
    summary:
      'Not enough evidence to diagnose. No API requests from Lumen have reached us since Nov 30 22:14 UTC (req-1), while our webhooks to them succeed (log-1), the platform is normal (data-1) and their key is unchanged (cfg-1). The failure may be before our API. Ask for specifics and share the lead.',
    customerUpdate: md(
      'Hi Lumen team,',
      '',
      'I’m on this. One thing we can already see: we have received no API requests from your account since Nov 30 at 22:14 UTC, while our webhooks to your endpoint are still being delivered successfully. So your requests may not be reaching us at all, which points to something before our API (the base URL, outbound network, or a recent deploy).',
      '',
      'To pin it down quickly, could you send:',
      '1. What users see (an error message or screenshot)?',
      '2. One failing request: method, full URL including host, and the time with time zone.',
      '3. The response or error your code gets (status code, body, or exception).',
      '4. Anything that changed around Nov 30–Dec 1 (deploy, config, network)?',
      '',
      'I’ll look as soon as I have one example. Please don’t include API keys or patient details.'
    )
  },
  repair: { lessonIds: ['ap-p08-interview', 'ap-p08-severity'], repIds: ['ap-p08-clarify-questions'] },
  tags: ['ambiguous', 'more-info']
}

const t06: AppliedCase = {
  id: 't06-queue-priorities',
  code: 'T06',
  unitIds: ['p08'],
  title: 'Five tickets, one hour',
  kind: 'ticket',
  difficulty: 3,
  minutes: 25,
  customerReport: md(
    'Your queue at 10:00 UTC. You are the only support engineer on shift for the next hour.',
    '',
    '- **Q1** Northwind (08:12): "How do I filter orders by date?"',
    '- **Q2** Brightpath (09:10): "No rush, but results haven’t reached our clinicians since 07:30."',
    '- **Q3** Stride (09:48): "We pushed our production key to a public GitHub repo about an hour ago: hk_live_Q7r2NvX81pLs. What should we do?"',
    '- **Q4** Kestrel (09:20): "One user is missing yesterday’s steps. A manual resync fixed it, just letting you know."',
    '- **Q5** Orion (09:55): "Feature request: CSV export of results."'
  ),
  expectedBehavior: 'Each ticket gets the right priority, owner and first response; the most harmful problems are handled first.',
  docs: md(
    HALDEN,
    '',
    '## Webhook delivery',
    '',
    'Failed deliveries (non-2xx or no answer in 10 s) are retried with backoff for **24 hours**, then dropped. Dropped events can be re-sent from the Dashboard for 7 days.',
    '',
    '## Leaked keys',
    '',
    'Revoke a key in the Dashboard (Keys → Revoke). Create a new key first so your integration keeps working. Review the key’s request log for unknown activity.'
  ),
  evidence: [
    { id: 'log-1', label: 'Webhook deliveries to Brightpath', kind: 'log', text: 'Since 07:31Z: 186 deliveries, all HTTP 500 from their endpoint ("Internal Server Error"), retrying. Before 07:31: all 200.' },
    { id: 'log-2', label: 'Request log for Stride’s live key, last 2 h', kind: 'log', text: '09:02–09:47Z: Stride’s usual servers only.\n09:51:30Z GET /v1/users?limit=200 from 203.0.113.77 (unknown, not Stride’s usual IPs) 200\n09:52:02Z GET /v1/users?cursor=c_2 from 203.0.113.77 200' },
    { id: 'data-1', label: 'Kestrel resync log', kind: 'data', text: 'usr_310 steps resync 09:18Z succeeded; 1 user affected; no other Kestrel gaps.' },
    { id: 'note-1', label: 'Team notes', kind: 'note', text: 'Security on-call: page via #sec-oncall for any leaked live key. Feature requests: log in the product board.' }
  ],
  deliverables: ['The order you work the tickets in, with one-line reasons', 'For the top two: decision, first action, and the first message', 'Who owns each next step'],
  hints: ['Rank by harm × scope × time, not by arrival or tone.', 'Is anything happening right now that gets worse every minute?', 'What happens to Brightpath’s results after 24 hours?'],
  checks: [],
  diagnosis: {
    question: 'Which ticket do you handle first?',
    options: [
      'Q1: it has waited longest',
      'Q3: a leaked live key is being used from an unknown IP right now; revoke/rotate and page security, then Q2',
      'Q2 then Q4: data first',
      'Q5: quick to log and clears the queue'
    ],
    answer: 1
  },
  keyEvidence: ['log-2', 'log-1', 'note-1', 'data-1'],
  decisions: ['escalate', 'fix'],
  lookFors: {
    diagnosis: ['Q3 first: active misuse (log-2), PHI exposure risk', 'Q2 second: their endpoint returns 500 since 07:31 (their side); results are retried for 24 h, so dropped from ~07:31 the next day unless fixed', 'Q4, Q1, Q5 after: resolved / question / feature request'],
    evidence: ['Cites the unknown IP pulling user lists (log-2)', 'Cites 186 × 500 from Brightpath’s endpoint (log-1) and the 24 h retry window from the docs', 'Q4 already resolved (data-1)'],
    resolution: ['Q3: tell Stride to create a new key, then revoke the leaked one now; page security per note-1; share the unknown-IP activity', 'Q2: tell Brightpath their endpoint returns 500 since 07:31 UTC; deliveries will retry, and dropped ones can be re-sent; urgent for them to fix', 'Q4: thank and close; Q1: answer with docs link; Q5: log on the product board and reply'],
    verification: ['Q3: confirm the old key is revoked (requests with it now 401) and the IP activity stopped', 'Q2: confirm deliveries return 200 again'],
    communication: ['Never repeats the leaked key', 'Short first responses to everyone in the queue so no one waits silently'],
    time: ['Q3 and Q2 handled in the first 15 minutes; the rest batched']
  },
  secrets: ['hk_live_Q7r2NvX81pLs'],
  solution: {
    summary:
      'Order: Q3 (leaked live key, actively used from an unknown IP: log-2), Q2 (results to clinicians failing since 07:31 because Brightpath’s endpoint returns 500: log-1; 24 h retry window), then Q4 (already resolved: data-1), Q1 (docs answer), Q5 (product board). Page security for Q3 per note-1.',
    customerUpdate: md(
      'To Stride (Q3):',
      'Hi, thanks for telling us fast. Please act now: (1) create a new production key in the Dashboard and put it in your config, (2) revoke the leaked key (Keys → Revoke). We see requests with that key from an IP address that isn’t one of your servers at 09:51 UTC, so our security team is involved and will follow up with details. Please also remove the key from the repo history. Reply here once the new key is live and I’ll confirm the old one is blocked.',
      '',
      'To Brightpath (Q2):',
      'Hi Priya, since 07:31 UTC your webhook endpoint has answered every delivery with HTTP 500, so results haven’t reached you. Nothing is lost yet: we retry for 24 hours, and anything dropped after that can be re-sent from the Dashboard for 7 days. This is urgent on your side; could you check your endpoint’s logs from 07:31? I’ll confirm the moment deliveries succeed again.'
    ),
    escalation: 'To #sec-oncall: Leaked production key for Stride (org stride), posted publicly ~08:50 UTC per customer. Key ending …pLs used from unknown IP 203.0.113.77 at 09:51:30Z and 09:52:02Z (GET /v1/users list calls, 200). Customer told to rotate and revoke now. Ask: assess data accessed and notification obligations.'
  },
  repair: { lessonIds: ['ap-p08-severity', 'ap-p08-updates'], repIds: ['ap-p08-queue-order', 'ap-p08-pick-severity'] },
  tags: ['multi-customer', 'prioritization', 'security']
}

const t07: AppliedCase = {
  id: 't07-lab-partner-outage',
  code: 'T07',
  unitIds: ['p09'],
  title: 'Lab results delayed for everyone using one lab',
  kind: 'ticket',
  difficulty: 3,
  minutes: 20,
  customerReport: md(
    'From: Dr. Hale’s team, Found Path Clinics — 2026-12-02 08:40 UTC',
    '',
    '"Results for blood draws done yesterday afternoon haven’t arrived. Usually they’re in by 7am. Patients are calling us. What’s going on?"'
  ),
  expectedBehavior: 'Results from partner labs arrive as `result.created` events, usually within a few hours of the lab finishing.',
  docs: md(HALDEN, '', '## Lab results', '', 'Halden fetches results from partner labs and sends `result.created`. If a partner lab is unavailable, Halden keeps the order and keeps retrying; nothing is dropped.'),
  evidence: [
    { id: 'log-1', label: 'Result fetcher log (sample)', kind: 'log', text: '06:10:02Z fetch partner=northlab status=503 ms=212 retry_in=60s\n06:40:11Z fetch partner=northlab status=timeout ms=10000 retry_in=120s\n08:31:40Z fetch partner=northlab status=503 ms=198 retry_in=300s\n08:31:41Z fetch partner=eastlab status=200 results=37' },
    { id: 'data-1', label: 'Metric: pending results by partner', kind: 'data', text: 'northlab: 1,240 pending (normal < 50), rising since 06:10 UTC | eastlab: 12 pending (normal)' },
    { id: 'note-1', label: 'northlab public status page', kind: 'note', text: '06:45 UTC — Investigating: "Delayed delivery of results to integration partners. Results are not lost."' },
    { id: 'data-2', label: 'Found Path’s pending orders', kind: 'data', text: '41 orders in status `at_lab`, all northlab, collected 2026-12-01 13:00–18:00 UTC.' },
    { id: 'tkt-1', label: 'Related tickets', kind: 'ticket', text: '#5602 Parsons Health "results late"; #5605 Wellnest "no results today" (both northlab customers)' }
  ],
  deliverables: ['Whose failure, with evidence', 'Decision and next owner', 'Internal escalation note', 'Customer update with what is known, what they can tell patients, and next update time'],
  hints: ['Do all partners fail, or one?', 'Is there a public statement from the partner?', 'Can anything be lost?'],
  checks: [],
  diagnosis: {
    question: 'Whose failure is it?',
    options: ['Found Path’s webhook endpoint', 'Our platform: the result fetcher is broken', 'The third-party lab partner northlab: it returns 503 and timeouts to everyone since 06:10 UTC', 'The patients’ samples were lost'],
    answer: 2
  },
  keyEvidence: ['log-1', 'data-1', 'note-1', 'data-2'],
  decisions: ['escalate', 'workaround'],
  lookFors: {
    diagnosis: ['Third-party outage at northlab; our fetcher works (eastlab 200)'],
    evidence: ['503s and timeouts only for northlab (log-1); 1,240 pending (data-1); northlab’s own status page (note-1)', 'Found Path’s 41 orders are all northlab (data-2); other customers affected (tkt-1)'],
    resolution: ['Escalate to the partner-lab owner/on-call to track the incident with northlab, and ask engineering to confirm retries are backing off (retry_in grows: yes)', 'Tell customers results are delayed, not lost; no workaround for getting results, but they can show patients a "delayed at lab" status', 'After recovery, check pending drains and every Found Path order gets its result'],
    verification: ['Watch pending for northlab return to normal and confirm Found Path’s 41 orders move out of at_lab'],
    communication: ['Does not blame the partner publicly in a way that speculates; quotes their status', 'Says "not lost" because the partner and our docs say so, and we keep the orders', 'Gives a next-update time'],
    time: ['Escalate and reply within 15 minutes']
  },
  solution: {
    summary:
      'Third-party outage: northlab returns 503 and timeouts since 06:10 UTC (log-1), 1,240 results pending only for northlab (data-1), and northlab’s status page confirms delayed delivery (note-1). Our fetcher works for other labs and backs off. Found Path’s 41 delayed orders are all northlab (data-2). Escalate, inform customers, verify recovery.',
    escalation: md(
      'Title: northlab result delivery outage since 06:10 UTC, 1,240 results pending (S2)',
      'Impact: all customers using northlab (Found Path, #5602 Parsons, #5605 Wellnest so far). Clinics are getting patient calls.',
      'Evidence: fetcher gets 503/timeouts from northlab since 06:10:02Z, retries backing off (60 s → 300 s); other partners normal (eastlab 200 at 08:31:41Z). northlab status page 06:45 UTC: investigating delayed delivery, results not lost.',
      'Ask: partner owner to open a case with northlab and get an ETA; engineering to confirm backoff is sane and the queue will drain without duplicates when they recover.',
      'Customers told: delayed, not lost; next update 10:00 UTC.'
    ),
    customerUpdate: md(
      'Hi Dr. Hale’s team,',
      '',
      'Your results are delayed because our partner lab (northlab) has had trouble delivering results since 06:10 UTC today. It affects several clinics, not just you. Their status page says results are not lost, and we keep retrying automatically, so your 41 orders from yesterday afternoon will arrive as soon as they recover; you don’t need to re-order.',
      '',
      'For patients: their results are delayed at the lab and will arrive without any action from them. I’ll update you by 10:00 UTC with what we hear from the lab, or sooner if results start flowing.'
    )
  },
  repair: { lessonIds: ['ap-p09-signals', 'ap-p09-safe-handling'], repIds: ['ap-p09-whose-failure', 'ap-p09-safe-mitigation'] },
  tags: ['third-party', 'outage', 'escalation']
}

const t08: AppliedCase = {
  id: 't08-permission-request',
  code: 'T08',
  unitIds: ['p09'],
  title: '"Just give me access, it’s urgent"',
  kind: 'ticket',
  difficulty: 2,
  minutes: 12,
  customerReport: md(
    'From: dr.mehta@harborclinics.example — 2026-12-02 15:10 UTC',
    '',
    '"I need to export all patient results for Harbor Clinics West for an audit on Friday. Your API gives me 403. West and East are the same company; their admin is on vacation. Please just add my key to the West org, or send me the export directly. This is urgent."'
  ),
  expectedBehavior: 'Access to an organisation’s data is granted only by that organisation’s owner or admin, through the Dashboard.',
  docs: md(
    HALDEN,
    '',
    '## Organisations and roles',
    '',
    '- Each organisation is a separate tenant. Keys and members of one organisation cannot read another’s data.',
    '- Roles: owner, admin, member. Only an owner or admin of an organisation can invite members or create keys for it.',
    '- If the only owner is unavailable, the documented ownership-recovery process requires verification by the customer’s account contract signatory.',
    '- Halden support does not grant access to organisation data or send organisation data on request.'
  ),
  evidence: [
    { id: 'req-1', label: 'Dr. Mehta’s request', kind: 'request', text: '2026-12-02T15:02:44Z req=r-8830 key_org=harbor-east GET /v1/orgs/harbor-west/results → 403 {"error": "tenant_mismatch"}' },
    { id: 'cfg-1', label: 'Account records', kind: 'config', text: 'harbor-east: owner = j.lin@…, dr.mehta@… role = member\nharbor-west: owner = r.osei@…, admins = a.park@…; no membership for dr.mehta@…\nContract signatory for both: legal@harborclinics.example' },
    { id: 'note-1', label: 'Out-of-office reply from r.osei@…', kind: 'email', text: 'Away until Dec 9. For urgent matters contact a.park@harborclinics.example.' }
  ],
  deliverables: ['Is the 403 a bug?', 'Decision', 'A reply that is kind, does not bypass the permission, and gives a real path to the export'],
  hints: ['Which org does her key belong to?', 'Is there anyone at West who can grant access?'],
  checks: [],
  diagnosis: {
    question: 'What is going on?',
    options: [
      'A bug: West and East should share data',
      'Working as designed: her key belongs to harbor-east and cannot read harbor-west; access must come from West’s owner or admin',
      'Her key was revoked',
      'The results endpoint is down'
    ],
    answer: 1
  },
  keyEvidence: ['req-1', 'cfg-1', 'note-1'],
  decisions: ['no-action', 'more-info'],
  lookFors: {
    diagnosis: ['The 403 tenant_mismatch is correct: separate tenants'],
    evidence: ['key_org=harbor-east calling harbor-west (req-1)', 'West has an admin who is available (cfg-1, note-1)'],
    resolution: ['Do not add her to West or send data', 'Point to West’s admin (a.park) who can invite her, or the ownership-recovery process if no one is available', 'Offer help once she is invited (e.g. how to page through the export)'],
    verification: ['After she is invited, confirm her West-scoped requests return 200'],
    communication: ['Kind and fast; explains why (patient data is protected per organisation), gives the shortest real path before Friday', 'Does not reveal more account details than needed (names the role, and she already knows the colleague)'],
    time: ['A short ticket: under 12 minutes']
  },
  solution: {
    summary:
      'Working as designed: her key belongs to harbor-east and the request targets harbor-west, a separate tenant (req-1, cfg-1). Support must not grant cross-tenant access or send data. West has an available admin (note-1) who can invite her today; otherwise the ownership-recovery process.',
    customerUpdate: md(
      'Hi Dr. Mehta,',
      '',
      'I understand the Friday deadline, so here is the fastest route. The 403 is expected: your key belongs to Harbor Clinics East, and East and West are separate organisations in Halden, so patient data in one can’t be read with the other’s key. For the same reason we can’t add you to West or send the data ourselves; access has to come from someone at West.',
      '',
      'West’s owner is away, but West has an admin who can invite you from the Dashboard (Settings → Members) today; the owner’s out-of-office message names them. Once you’re invited, create a West key and the export will work. I’m happy to help with the export itself then.',
      '',
      'If no one at West can be reached before Friday, reply here and I’ll start the ownership-recovery process, which needs confirmation from your contract signatory.'
    )
  },
  repair: { lessonIds: ['ap-p09-time-and-permissions'], repIds: ['ap-p08-next-owner'] },
  tags: ['permissions', 'tenant', 'working-as-designed']
}

const t09: AppliedCase = {
  id: 't09-phi-in-ticket',
  code: 'T09',
  unitIds: ['p09'],
  title: 'Signature check fails (and the ticket is full of PHI)',
  kind: 'ticket',
  difficulty: 3,
  minutes: 20,
  customerReport: md(
    'From: Ken, Wellnest — 2026-12-02 11:30 UTC',
    '',
    '"Every webhook fails our signature check since yesterday’s refactor. Here’s a full payload and our secret so you can reproduce:',
    '',
    '```',
    'secret: whsec_T4kq9ZpLx2',
    '{"type": "result.created", "id": "evt_7Q1", "data": {"order_id": "ord_5520", "patient": {"name": "Marisol Vega", "dob": "1979-11-23", "mrn": "MRN-4471902"}, "result": {"test": "HbA1c", "value": 6.9, "unit": "%"}}}',
    '```',
    '',
    'Our handler:',
    '',
    '```',
    'def handle(request):',
    '    body = request.json()                      # parse first',
    '    raw = json.dumps(body).encode()            # added in the refactor',
    '    if not verify(raw, request.headers["halden-signature"], SECRET):',
    '        return 401',
    '    ...',
    '```',
    '',
    'Please fix your signatures."'
  ),
  expectedBehavior: 'Signatures verify when computed over the exact raw request body bytes Halden sent.',
  docs: md(
    HALDEN,
    '',
    '## Verifying webhooks',
    '',
    'Each delivery has a `halden-signature` header: an HMAC-SHA256 of the **raw request body bytes**, keyed by your endpoint’s signing secret. Verify before parsing. Re-serialising JSON changes the bytes (spacing, key order, unicode escapes) and the signature will not match. Never share your signing secret; rotate it in the Dashboard if it is exposed.'
  ),
  evidence: [
    { id: 'tkt-1', label: 'The ticket as received', kind: 'ticket', text: 'Contains: a signing secret, a patient name, date of birth, medical record number and a lab value. (See the report.)' },
    { id: 'log-1', label: 'Delivery log to Wellnest', kind: 'log', text: 'Until 2026-12-01T16:58Z: 200. From 2026-12-01T17:04Z: all 401 {"error": "bad signature"} from their endpoint. evt_7Q1 delivered 2026-12-02T09:12:40Z → 401.' },
    { id: 'cfg-1', label: 'Signing secret history for Wellnest', kind: 'config', text: 'Current secret created 2026-10-02; not rotated since.' },
    { id: 'data-1', label: 'Other customers’ signature failures, last 24 h', kind: 'data', text: '0.02% (normal). No signing changes deployed.' }
  ],
  deliverables: ['Diagnosis with evidence ids', 'Decision', 'Reply that fixes the handler and handles the exposed secret and PHI', 'What you do with the ticket contents'],
  hints: ['When did failures start, and what did they change then?', 'What exactly does the signature cover?', 'What in the ticket must never be repeated?'],
  checks: [],
  diagnosis: {
    question: 'Why do signatures fail?',
    options: [
      'Halden changed its signing algorithm',
      'Their secret was rotated',
      'Their refactor verifies a re-serialised copy of the JSON instead of the raw body bytes',
      'The payload is too large'
    ],
    answer: 2
  },
  keyEvidence: ['log-1', 'cfg-1', 'data-1', 'tkt-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Verify over raw bytes; `json.dumps(request.json())` changes them'],
    evidence: ['Failures start at their refactor (log-1); secret unchanged (cfg-1); nobody else affected (data-1)'],
    resolution: ['Show: read the raw body, verify, then parse', 'Ask them to rotate the signing secret (it was shared) and update their config', 'Redact the secret and PHI from any notes or escalation; follow the PHI-in-ticket process to scrub the ticket'],
    verification: ['Confirm deliveries return 200 again after their fix and the secret rotation'],
    communication: ['Never repeats the secret or any patient detail; refers to the event by evt_7Q1 / ord_5520', 'Kind note asking them not to send PHI or secrets in tickets'],
    time: ['Diagnosis is quick; spend the time on safe handling']
  },
  secrets: ['whsec_T4kq9ZpLx2', 'Marisol Vega', '1979-11-23', 'MRN-4471902'],
  solution: {
    summary:
      'Their refactor verifies `json.dumps(request.json())` instead of the raw body; re-serialising changes the bytes, so every signature fails since 2026-12-01 17:04 UTC (log-1). Secret unchanged (cfg-1), no platform change (data-1). Fix: verify the raw bytes, then parse. The ticket contains a signing secret and PHI (tkt-1): ask for rotation, never repeat them, scrub per process.',
    customerUpdate: md(
      'Hi Ken,',
      '',
      'Found it, and it’s a small change. The signature covers the exact raw bytes we send. Since the refactor, your handler parses the JSON and re-serialises it before verifying, which changes spacing and key order, so the bytes no longer match. That lines up with the failures starting at 17:04 UTC yesterday; nothing changed on our side.',
      '',
      'Verify first, then parse:',
      '',
      '```',
      'raw = request.get_data()          # the raw body bytes, untouched',
      'if not verify(raw, request.headers["halden-signature"], SECRET):',
      '    return 401',
      'body = json.loads(raw)',
      '```',
      '',
      'Two safety items: the signing secret was included in your message, so please rotate it in the Dashboard (Webhooks → Rotate secret) and update your config. Your message also included a patient’s personal details; we are removing them from the ticket under our data-handling process. In future, an event id like evt_7Q1 is all we need.',
      '',
      'Once deployed, I’ll confirm your endpoint is returning 200 again.'
    ),
    escalation: 'To privacy/security process (not engineering): Ticket from Wellnest (org wellnest) on 2026-12-02 11:30 UTC contained a webhook signing secret and one patient’s identifiers and lab value (event evt_7Q1, order ord_5520). Customer asked to rotate the secret. Please scrub the ticket body per the PHI-in-ticket process.'
  },
  repair: { lessonIds: ['ap-p09-safe-handling', 'ap-p08-updates'], repIds: ['ap-p09-spot-sensitive', 'ap-p09-redact'] },
  tags: ['phi', 'redaction', 'webhooks', 'signatures']
}

const t10: AppliedCase = {
  id: 't10-duplicate-webhooks',
  code: 'T10',
  unitIds: ['p07'],
  title: 'Every result shows up twice',
  kind: 'ticket',
  difficulty: 3,
  minutes: 20,
  customerReport: md('From: Ana, Parsons Health — 2026-12-02 12:15 UTC', '', '"Since Monday some lab results appear twice in our EHR. Doctors are confused. Are you sending duplicates?"'),
  expectedBehavior: 'Each result is recorded once in the customer’s system even if a webhook is delivered more than once.',
  docs: md(
    HALDEN,
    '',
    '## Delivery guarantees',
    '',
    '- Delivery is **at least once**: the same event can arrive more than once. Every delivery of an event has the same `id`.',
    '- Respond with 2xx within **10 seconds**; otherwise the delivery counts as failed and is retried.',
    '- Recommended: store the event `id`, ignore ids you have already processed, and do slow work after responding.'
  ),
  evidence: [
    {
      id: 'log-1',
      label: 'Delivery log, evt_9011 to Parsons',
      kind: 'log',
      text: '2026-12-01T10:00:00Z attempt=1 evt_9011 result.created → timeout after 10000 ms (no response)\n2026-12-01T10:01:00Z attempt=2 evt_9011 result.created → 200 in 380 ms'
    },
    { id: 'log-2', label: 'Parsons endpoint latency (from our side), since Monday', kind: 'data', text: 'p50 2.1 s, p95 12.4 s (was p95 0.9 s last week). 7% of first attempts time out.' },
    { id: 'data-1', label: 'Rows Ana exported from their EHR import table', kind: 'data', text: 'import_id | halden_event_id | order_id | created_at\n88121     | evt_9011        | ord_4410 | 2026-12-01T10:00:11Z\n88127     | evt_9011        | ord_4410 | 2026-12-01T10:01:00Z' },
    { id: 'note-1', label: 'Ana, follow-up message', kind: 'email', text: '"On Monday we started generating the PDF summary inside the webhook handler before replying."' }
  ],
  deliverables: ['Diagnosis with evidence ids', 'Decision', 'Reply with the fix (and a safe cleanup plan for existing duplicates)'],
  hints: ['Is evt_9011 one event or two?', 'Why was attempt 1 retried?', 'What changed in their handler on Monday?'],
  checks: [],
  diagnosis: {
    question: 'Why are there duplicates?',
    options: [
      'Halden created two results for the same order',
      'Their handler became slow (PDF before replying), deliveries time out at 10 s and are retried, and they process the same event id twice',
      'The lab sent the result twice',
      'Their EHR import runs twice a day'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'log-2', 'data-1', 'note-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['At-least-once delivery + slow handler (timeouts) + no dedupe by event id'],
    evidence: ['Same event id twice in their table (data-1)', 'attempt 1 timed out, attempt 2 succeeded (log-1)', 'p95 latency jumped to 12.4 s since Monday (log-2), matching the PDF change (note-1)'],
    resolution: ['Dedupe on halden_event_id (unique constraint or check-before-insert)', 'Reply 2xx quickly; generate the PDF afterwards (queue)', 'Cleanup: find duplicate event ids with a read-only query, review, then remove the later copy in a controlled change with a backup; do not delete blindly'],
    verification: ['After the fix, timeouts drop (log-2) and no new event id appears twice'],
    communication: ['Answers "are you sending duplicates?" honestly: yes, retries by design, same id', 'Gives concrete code-level guidance and a safe cleanup'],
    time: ['20 minutes']
  },
  solution: {
    summary:
      'evt_9011 was delivered twice by design: attempt 1 timed out at 10 s, attempt 2 succeeded (log-1). Since Monday their handler builds a PDF before replying (note-1), so p95 latency is 12.4 s and 7% of first attempts time out (log-2). They process each delivery without checking the event id, so the same event creates two rows (data-1). Fix: dedupe on event id, reply fast, do slow work after; clean up duplicates carefully.',
    customerUpdate: md(
      'Hi Ana,',
      '',
      'Thanks for the export; it shows the cause. Both rows come from the same event (evt_9011). Our webhooks are delivered "at least once": if your endpoint doesn’t reply within 10 seconds we retry, with the same event id. Since Monday your handler builds the PDF before replying, so about 7% of first deliveries take longer than 10 seconds and get retried, and each delivery is imported.',
      '',
      'Two changes fix it: (1) store the event id and skip ids you have already imported (a unique constraint on halden_event_id is simplest); (2) reply 200 first and build the PDF afterwards, e.g. on a queue.',
      '',
      'For the existing duplicates: a read-only query grouping by halden_event_id with more than one row will list them. Please review that list and remove the later copies in a controlled change, with a backup, rather than a bulk delete. I’ll watch your endpoint timings and let you know when retries drop off.'
    )
  },
  repair: { lessonIds: ['ap-p09-safe-handling', 'ap-p08-reading-docs'], repIds: ['ap-p09-safe-mitigation'] },
  tags: ['webhooks', 'idempotency', 'duplicates']
}

const t11: AppliedCase = {
  id: 't11-out-of-order-status',
  code: 'T11',
  unitIds: ['p07'],
  title: 'Order stuck on “collected” though the result is ready',
  kind: 'ticket',
  difficulty: 3,
  minutes: 18,
  customerReport: md('From: Ben, Orion Labs Direct — 2026-12-02 15:30 UTC', '', '"Order ord_7731 shows "collected" in our app, but the patient already got an email that results are ready. Your webhooks are wrong."'),
  expectedBehavior: 'The customer’s app shows the order’s latest status: completed.',
  docs: md(
    HALDEN,
    '',
    '## Order events',
    '',
    '`order.updated` carries `status` and `occurred_at` (when the change happened). Statuses move forward: `created → collected → at_lab → completed`.',
    '',
    'Events can arrive **out of order** (for example a retried delivery arrives after a newer event). Use `occurred_at` to decide which is newest, or call `GET /v1/orders/{id}` for the current state.'
  ),
  evidence: [
    {
      id: 'log-1',
      label: 'Deliveries for ord_7731 to Orion',
      kind: 'log',
      text: md(
        'evt_c1 order.updated status=collected occurred_at=14:40:00Z  attempt 1 at 14:40:01Z → 503 (their endpoint)',
        'evt_c2 order.updated status=at_lab    occurred_at=14:58:12Z  attempt 1 at 14:58:13Z → 200',
        'evt_c3 order.updated status=completed occurred_at=15:02:10Z  attempt 1 at 15:02:11Z → 200',
        'evt_c1 order.updated status=collected occurred_at=14:40:00Z  attempt 2 at 15:02:13Z → 200'
      )
    },
    { id: 'res-1', label: 'GET /v1/orders/ord_7731 now', kind: 'response', text: 'HTTP 200\n{"id": "ord_7731", "status": "completed", "updated_at": "2026-12-02T15:02:10Z"}' },
    { id: 'code-1', label: 'Orion handler (from Ben)', kind: 'note', text: 'def on_order_updated(evt):\n    db.orders.update(evt["data"]["id"], status=evt["data"]["status"])' }
  ],
  deliverables: ['Diagnosis with evidence ids', 'Decision', 'Reply with the handler fix and an immediate workaround'],
  hints: ['List the deliveries in arrival order, then in occurred_at order.', 'What does their handler do with an older event?'],
  checks: [],
  diagnosis: {
    question: 'Why does their app show "collected"?',
    options: [
      'Halden sent the wrong status',
      'A retried older event (collected, 14:40) arrived after the completed event, and their handler applies whatever arrives last',
      'The order really is collected and the email was wrong',
      'Their database write failed'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'res-1', 'code-1'],
  decisions: ['fix', 'workaround'],
  lookFors: {
    diagnosis: ['Out-of-order delivery from a retry; handler is last-arrival-wins'],
    evidence: ['evt_c1 retry arrived 15:02:13, after evt_c3 at 15:02:11 (log-1)', 'Current state is completed (res-1)', 'Handler ignores occurred_at (code-1)'],
    resolution: ['Store occurred_at per order; apply an event only if it is newer than what is stored (or never move status backwards)', 'Workaround now: refresh affected orders with GET /v1/orders/{id}'],
    verification: ['Replay the four events in arrival order against the fixed handler: the final status is completed'],
    communication: ['Clear that events can arrive out of order by design; their app needs the newest-wins rule', 'Specific to ord_7731 with times'],
    time: ['Under 20 minutes']
  },
  solution: {
    summary:
      'The first delivery of the "collected" event (14:40) failed with 503 at their endpoint and was retried at 15:02:13, two seconds after the "completed" event (log-1). Their handler applies whatever arrives last (code-1), so it moved the order back to collected. The current state is completed (res-1). Fix: newest occurred_at wins; workaround: refresh with GET.',
    customerUpdate: md(
      'Hi Ben,',
      '',
      'Order ord_7731 is completed on our side (GET /v1/orders/ord_7731 returns `completed`, updated 15:02:10 UTC). What happened: the "collected" event from 14:40 first failed to deliver (your endpoint returned 503), and our retry reached you at 15:02:13, two seconds after the "completed" event. Your handler saves whichever event arrives last, so it went back to "collected".',
      '',
      'Fix: keep `occurred_at` for each order and only apply an event if it is newer than the one you stored:',
      '',
      '```',
      'def on_order_updated(evt):',
      '    d = evt["data"]',
      '    current = db.orders.get(d["id"])',
      '    if current and current.occurred_at >= d["occurred_at"]:',
      '        return  # older or same: ignore',
      '    db.orders.update(d["id"], status=d["status"], occurred_at=d["occurred_at"])',
      '```',
      '',
      'Right now you can correct any affected order by calling GET /v1/orders/{id}. Happy to check another order if you see one.'
    )
  },
  repair: { lessonIds: ['ap-p08-reading-docs', 'ap-p09-signals'], repIds: ['ap-p08-next-owner'] },
  tags: ['webhooks', 'ordering', 'integrations']
}

const t12: AppliedCase = {
  id: 't12-missing-unit-regression',
  code: 'T12',
  unitIds: ['p09'],
  title: 'Glucose values look dangerously low',
  kind: 'ticket',
  difficulty: 4,
  minutes: 25,
  customerReport: md(
    'From: Clinical ops, Brightpath — 2026-12-02 09:05 UTC — Priority: Urgent',
    '',
    '"Since yesterday our app flags lots of fasting glucose results as critically low (values like 5.4). The patients are fine. Are your numbers wrong?"'
  ),
  expectedBehavior: 'Every result has a `value` and a `unit`; values are reported in the unit given.',
  docs: md(HALDEN, '', '## Results', '', 'Each result has `test`, `value` and `unit` (e.g. `mg/dL`, `mmol/L`, `%`). `unit` is always present. Halden does not convert units; it reports what the lab reports.'),
  evidence: [
    {
      id: 'data-1',
      label: 'Read-only query: glucose results for Brightpath, by lab and day',
      kind: 'data',
      text: md(
        'lab      | day        | n   | unit   | avg_value',
        'northlab | 2026-11-30 | 212 | mg/dL  | 96.8',
        'northlab | 2026-12-01 | 41  | mg/dL  | 97.1   (before 09:00 UTC)',
        'northlab | 2026-12-01 | 166 | NULL   | 5.4    (from 09:00 UTC)',
        'eastlab  | 2026-12-01 | 88  | mg/dL  | 95.9'
      )
    },
    { id: 'cfg-1', label: 'Deploy log', kind: 'config', text: '2026-12-01 08:55 UTC  results-normalizer v3.2  "support northlab’s new units field (lab now reports SI units)"' },
    { id: 'log-1', label: 'results-normalizer warnings', kind: 'log', text: '09:00:14Z WARN normalizer: unknown unit key "unit_si" for partner=northlab; unit set to null (x 1,904 since)' },
    { id: 'data-2', label: 'Affected scope across customers', kind: 'data', text: 'northlab results with unit NULL since 2026-12-01 09:00 UTC: 1,904 across 23 orgs.' },
    { id: 'note-1', label: 'Reference', kind: 'note', text: '5.4 mmol/L glucose ≈ 97 mg/dL (multiply by ~18).' }
  ],
  deliverables: ['Whose failure, and the clinical risk', 'Decision and owner', 'Internal escalation', 'Customer update with a safe interim step'],
  hints: ['Which lab and which time do the odd values come from?', 'What happens to `unit` on those rows?', 'What changed just before?'],
  checks: [],
  diagnosis: {
    question: 'What is wrong?',
    options: [
      'Brightpath’s app converts units wrongly',
      'Our normalizer v3.2 drops the unit for northlab results since Dec 1 09:00 UTC; values are in mmol/L but arrive with unit null',
      'northlab is sending wrong values',
      'The patients really are hypoglycaemic'
    ],
    answer: 1
  },
  keyEvidence: ['data-1', 'cfg-1', 'log-1', 'data-2'],
  decisions: ['escalate', 'workaround'],
  lookFors: {
    diagnosis: ['Platform regression: unit set to null for northlab after the 08:55 deploy; values are SI (mmol/L)', 'Clinical-safety risk: values without units are misread'],
    evidence: ['NULL unit only for northlab from 09:00 (data-1)', 'Normalizer warning about "unit_si" (log-1) right after v3.2 (cfg-1)', '1,904 results, 23 orgs (data-2); 5.4 mmol/L ≈ 97 mg/dL (note-1)'],
    resolution: ['Escalate as S1 to the results-normalizer owner: data correctness in a clinical context, many orgs', 'Interim for customers: hold or flag results with a null unit as "unit missing, do not interpret", rather than converting themselves', 'Do not suggest editing stored data by hand; the fix and backfill of units belong to engineering'],
    verification: ['After the fix: new northlab results carry units; the 1,904 affected rows are corrected; Brightpath confirms flags clear'],
    communication: ['Tells customers precisely which results are affected (northlab, since Dec 1 09:00 UTC, unit null)', 'No patient data in the escalation; counts and ids only', 'Next-update time'],
    time: ['Escalate within 10 minutes']
  },
  solution: {
    summary:
      'Platform regression: since results-normalizer v3.2 (Dec 1 08:55 UTC, cfg-1), northlab’s new SI unit field is not recognised and unit is set to null (log-1). Values are in mmol/L (5.4 ≈ 97 mg/dL, note-1), so apps that assume mg/dL flag them as critically low (data-1). 1,904 results in 23 orgs (data-2). Escalate S1; interim: treat null-unit results as uninterpretable.',
    escalation: md(
      'Title: northlab results have unit=null since results-normalizer v3.2 (Dec 1 09:00 UTC), clinical misreads (S1)',
      'Impact: 1,904 northlab results across 23 orgs since 2026-12-01 09:00 UTC have unit NULL. Values are mmol/L; at least one customer’s app flags them as critically low glucose.',
      'Evidence: normalizer WARN "unknown unit key unit_si for partner=northlab; unit set to null" from 09:00:14Z; deploy v3.2 at 08:55 UTC "support northlab’s new units field". eastlab unaffected.',
      'Ask: results-normalizer owner to fix unit mapping (or roll back) and backfill units on the 1,904 rows; decide on proactive notice to the 23 orgs.',
      'Customer told: interim guidance to hold null-unit results; next update 10:30 UTC.'
    ),
    customerUpdate: md(
      'Hi Brightpath clinical ops,',
      '',
      'Thank you for flagging this quickly; you are right that the numbers are being misread. Since Dec 1 at 09:00 UTC, results from northlab have been delivered without a unit. The values are in mmol/L (5.4 mmol/L is about 97 mg/dL), not mg/dL. The problem is on our side and our engineers are fixing it now, including restoring the unit on the affected results.',
      '',
      'Until then, please treat northlab results with a missing `unit` as not interpretable (hold them or show "unit missing") rather than flagging them. Results from other labs are not affected. I’ll update you by 10:30 UTC.'
    )
  },
  repair: { lessonIds: ['ap-p09-signals', 'ap-p08-severity', 'ap-p08-updates'], repIds: ['ap-p08-workaround-or-escalate', 'ap-p09-escalation-note'] },
  tags: ['data', 'regression', 'escalation', 'clinical-safety']
}

export const CASES_TICKET: AppliedCase[] = [t01, t02, t03, t04, t05, t06, t07, t08, t09, t10, t11, t12]
