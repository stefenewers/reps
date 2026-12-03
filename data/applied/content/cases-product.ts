import type { AppliedCase } from '@/data/applied/types'

/**
 * Product-comprehension cases D01–D04 and three annotated worked interviews W01–W03.
 * D01, D03, D04 and every worked interview use original synthetic products, people and data. D02 maps Junction’s
 * public product pages as read on Dec 3 2026 and invents nothing about its internals. The worked interviews are
 * synthetic walk-throughs, not real interview questions from any company.
 */

const md = (...lines: string[]) => lines.join('\n')

// ---------------------------------------------------------------------------
// D01–D04: product comprehension
// ---------------------------------------------------------------------------

const d01: AppliedCase = {
  id: 'd01-refill-api-journey',
  code: 'D01',
  unitIds: ['p08'],
  title: 'Explain a refill API to a new customer',
  kind: 'product',
  difficulty: 2,
  minutes: 20,
  customerReport: md(
    'From: Jordan, engineer at a new telehealth startup (synthetic) — evaluating the "Refillo" API',
    '',
    '"We want patients to request a prescription refill in our app and see when it is ready for pickup. I’ve skimmed your docs but I’m not sure which calls to make in what order, or what we have to store. Can you walk me through it?"'
  ),
  expectedBehavior: 'Jordan understands the journey, the entities and which ids to store, and knows the open questions to settle before building.',
  docs: md(
    '# Refillo API (synthetic)',
    '',
    '**Entities**',
    '- `patient`: created by you with `POST /v1/patients` (`external_id` = your id). Returns `patient_id`.',
    '- `prescription`: imported from the prescriber; belongs to a patient; has `refills_remaining`.',
    '- `pharmacy`: a pickup location; search with `GET /v1/pharmacies?zip=`.',
    '- `refill_request`: `POST /v1/refill_requests` with `prescription_id` and `pharmacy_id`. Statuses: `submitted → approved | denied → ready → picked_up`. `denied` carries a `reason`.',
    '',
    '**Events** (webhooks): `refill_request.updated` with `status` and `occurred_at`. At-least-once delivery.',
    '',
    '**Rules**: a refill request fails with `409 no_refills_remaining` when `refills_remaining` is 0. Approval is done by the pharmacy; typical time 2–24 h.'
  ),
  evidence: [
    { id: 'doc-1', label: 'Docs: entities', kind: 'doc', text: 'patient, prescription (refills_remaining), pharmacy, refill_request (status lifecycle).' },
    { id: 'doc-2', label: 'Docs: refill request lifecycle', kind: 'doc', text: 'submitted → approved | denied → ready → picked_up; denied has a reason; 409 no_refills_remaining.' },
    { id: 'doc-3', label: 'Docs: events', kind: 'doc', text: 'refill_request.updated with status and occurred_at; at-least-once delivery.' },
    { id: 'tkt-1', label: 'Jordan’s goal', kind: 'ticket', text: 'Patient requests refill in app → sees when it is ready for pickup.' }
  ],
  deliverables: ['The user journey as numbered steps with the API call at each', 'An entity map: which ids Jordan stores and where', 'Three clarifying questions for Jordan', 'One risk they should design for'],
  hints: ['Start from the patient tapping "Refill" and end at pickup.', 'What happens when there are no refills left?', 'What does at-least-once delivery mean for their app?'],
  checks: [],
  diagnosis: {
    question: 'What must exist before Jordan can create a refill request?',
    options: ['Only a pharmacy', 'A Refillo patient with a prescription that has refills remaining, and a chosen pharmacy', 'A webhook endpoint', 'An approved refill'],
    answer: 1
  },
  keyEvidence: ['doc-1', 'doc-2', 'doc-3'],
  decisions: ['no-action', 'more-info'],
  lookFors: {
    diagnosis: ['Correct order: patient → prescription (imported) → pharmacy → refill_request → events'],
    evidence: ['Uses the docs’ entities and statuses, nothing invented'],
    resolution: ['Journey: create patient once (store patient_id against their user) → list prescriptions → pick pharmacy by zip → POST refill_request (store refill_request_id) → update UI from refill_request.updated → ready → picked_up', 'Handles 409 no_refills_remaining and denied with reason in the UI', 'Dedupes events by id and orders by occurred_at'],
    verification: ['Suggests testing each status, including denied and 409, before launch'],
    communication: ['Explains in plain words, then the calls', 'Asks clarifying questions: notifications to patients? multiple pharmacies? who handles denied refills? sandbox?'],
    time: ['20 minutes']
  },
  solution: {
    summary:
      'Journey: POST /v1/patients once per user (store patient_id) → prescriptions come from the prescriber (show those with refills_remaining > 0) → GET /v1/pharmacies?zip= → POST /v1/refill_requests (store refill_request_id) → listen to refill_request.updated: approved/denied (show reason) → ready (notify patient) → picked_up. Design for 409 no_refills_remaining, denied, duplicate and out-of-order events (dedupe by id, newest occurred_at wins).',
    customerUpdate: md(
      'Hi Jordan, here’s the flow:',
      '1. When a patient signs up, create them with POST /v1/patients (external_id = your user id) and store the returned patient_id.',
      '2. Their prescriptions are imported from the prescriber; show the ones with refills_remaining > 0.',
      '3. The patient picks a pharmacy (GET /v1/pharmacies?zip=…).',
      '4. POST /v1/refill_requests with prescription_id and pharmacy_id; store refill_request_id.',
      '5. Update your UI from refill_request.updated events: approved or denied (show the reason), then ready (tell the patient), then picked_up. Approval usually takes 2–24 h.',
      '',
      'Design for: 409 no_refills_remaining (prompt them to contact their prescriber), denied requests, and events arriving twice or out of order (dedupe by event id, keep the newest occurred_at).',
      '',
      'A few questions so I can point you at the right details: Do you want to notify patients yourselves when it is ready? Can a patient choose a different pharmacy per refill? Will you start in the sandbox?'
    )
  },
  repair: { lessonIds: ['ap-p08-reading-docs', 'ap-p08-junction-product'] },
  tags: ['product', 'docs', 'journey']
}

const d02: AppliedCase = {
  id: 'd02-junction-public-map',
  code: 'D02',
  unitIds: ['p08'],
  title: 'Junction from its public docs: explain it back',
  kind: 'product',
  difficulty: 2,
  minutes: 25,
  customerReport: md(
    'Interview-prep exercise (Dec 2026). An interviewer says: "Tell me what you understand our product does, and walk me through what happens from a developer signing up to them receiving a user’s wearable data. Then tell me what you’d want to know more about."',
    '',
    'Use only the evidence below: summaries of Junction’s public pages as read on **Dec 3 2026**. Do not invent internals. Recheck the pages before the interview.'
  ),
  expectedBehavior: 'A 60–90 second explanation that matches the public docs, a correct entity map, and good clarifying questions; anything unknown is labeled as unknown.',
  evidence: [
    {
      id: 'doc-home',
      label: 'docs.junction.com, home (read Dec 3 2026)',
      kind: 'doc',
      text: 'Headline: "Integrate 300+ wearables, streamline lab operations". Product areas: Lab Testing ("Access a nationwide lab network"; in-person, at-home or hybrid), Junction Sense (structured, aggregated datasets from device data), Device Data Providers ("Connect to 300+ devices, and receive data in Junction standardized schemas"), Junction API (user management, device connection and data access, lab testing orders and results, Sense), Junction Management API. Junction Link: widget or Link API. Mobile SDKs: Apple HealthKit, Android Health Connect. Demo Connections with synthetic data. Popular topics include "Timestamps and Time Zones" and "Webhooks & Events".'
    },
    {
      id: 'doc-quickstart',
      label: 'Quickstart (read Dec 3 2026)',
      kind: 'doc',
      text: 'A team belongs to a region, US or EU ("The region dictates where data is stored"). Each region has sandbox (testing; up to 50 live users) and production. Create a user: POST /v2/user/ with client_user_id and the x-vital-api-key header; store the returned user_id. Do not use PII (email, phone) as client_user_id. Backend requests a link token ("short-lived, one-time use"); the frontend opens Junction Link; the user connects a source (wearable, medical device or lab). Then fetch data, e.g. a sleep summary by user_id, start_date, end_date.'
    },
    {
      id: 'doc-webhooks',
      label: 'Webhooks introduction (read Dec 3 2026)',
      kind: 'doc',
      text: 'provider.connection.created when a connection succeeds. historical.data.{RESOURCE}.in_progress and historical.data.{RESOURCE}.created for backfill ("data-less": fetch the data after). Backfill "may take minutes to hours". daily.data.{RESOURCE}.created/updated for incremental data; "daily.data" is a "misnomer". No standard delivery frequency; you may receive several events of the same type; recommends storing events and applying your own rules. Signed with svix-id, svix-timestamp, svix-signature headers.'
    },
    {
      id: 'doc-lab',
      label: 'Lab Testing API introduction (read Dec 3 2026)',
      kind: 'doc',
      text: 'User = the patient. Lab test = markers, partner laboratory, supported collection methods. Order = one lab test for one patient; status progresses from creation through collection to results (statuses on a separate page, not read). Order transaction groups a patient’s journey incl. redraws. Lab account = lab configuration and billing types. Result = structured data and, when provided, a PDF. Coverage varies by modality, lab and location; Area Info endpoint by ZIP.'
    },
    { id: 'web-careers', label: 'junction.com/careers (read Dec 3 2026)', kind: 'note', text: 'Mission: "provide the infrastructure to diagnose chronic diseases 10 years earlier & 100x cheaper". Describes itself as the integration layer across labs, diagnostics and connected devices. Remote-first team across EST and GMT.' },
    { id: 'web-job', label: 'Job post (Ashby), Dec 3 2026', kind: 'note', text: 'Did not render: only the title "Product Engineer, Support @ Junction" loaded (JavaScript required). Read it in a browser. Nothing here is known about the interview format.' }
  ],
  deliverables: [
    'A 60–90 second spoken explanation of the product (record it)',
    'The device-data journey as numbered steps, with the entity or event at each step',
    'The lab-testing entities and how they relate',
    'Five clarifying questions you would ask, and three things you explicitly do not know'
  ],
  hints: ['Start with who the customer is (a digital-health company) and what they avoid building.', 'Follow one user from creation to the first data event.', 'Mark each claim with the page it came from.'],
  checks: [],
  diagnosis: {
    question: 'A customer says: "My user connected 10 minutes ago and there is no data yet." Which public-docs fact matters most?',
    options: [
      'Sandbox allows up to 50 live users',
      'Backfill "may take minutes to hours"; historical.data.{RESOURCE}.created signals it finished and is data-less, so fetch after it',
      'The mission is to diagnose disease 10 years earlier',
      'Results can include a PDF'
    ],
    answer: 1
  },
  keyEvidence: ['doc-quickstart', 'doc-webhooks', 'doc-lab', 'doc-home'],
  decisions: ['more-info', 'no-action'],
  lookFors: {
    diagnosis: ['Correct journey: key (region, environment) → user (client_user_id → user_id) → link token → Link → connection created → backfill events → incremental events → fetch'],
    evidence: ['Every claim traceable to a page; quotes kept short', 'Says the job post did not render and the order statuses page was not read'],
    resolution: ['Lab entities: user/patient → lab test → order → order transaction → result (+ lab account)', 'Explains why events can repeat or have no schedule, and what a customer should do (store, dedupe)'],
    verification: ['Plans to recheck the pages before the interview and read the Order Status page and job post'],
    communication: ['60–90 seconds, plain words, customer-first framing', 'Questions about common tickets, escalation, PHI handling, success in 90 days', 'No invented internals; "I don’t know, I’d want to learn…" where unsure'],
    time: ['Explanation under 90 seconds']
  },
  solution: {
    summary:
      'From the public pages (Dec 3 2026): Junction is a health-data API. Device side: a team (US or EU region; sandbox and production) gets a key; the customer creates a user (client_user_id, no PII → user_id), gets a short-lived link token, the end user connects a source through Junction Link; events follow (provider.connection.created, historical backfill in_progress/created, then daily.data incremental events), and the customer fetches data by user and date range. Lab side: user = patient; lab test (markers, partner lab, collection methods); order (one test, one patient; creation → collection → results); order transaction (groups redraws); result (structured, maybe PDF). Unknown: internals, support structure, interview format.',
    customerUpdate: md(
      'Sample 60-second answer:',
      '"From your public docs, Junction is health-data infrastructure behind one API, so a digital-health company doesn’t build hundreds of integrations itself. On the device side, the developer creates a Junction user for each of their users, gets a short-lived link token, and the end user connects their wearable through Junction Link. Then events arrive: the connection was created, history is being backfilled, which can take minutes to hours, and new data as it is discovered. The developer pulls the data in one standard schema. On the lab side, they order a lab test for a patient; it is collected at home, in person or both, and results come back as structured data and often a PDF. Sandbox and production exist per region, US or EU. I’d expect support tickets around that journey: connections, data that seems missing, duplicate or late events, and lab orders stuck in a status."',
      '',
      'Clarifying questions: What are the most common ticket types? What does a good escalation to engineering look like here? How is PHI handled in tickets? Do support engineers ship code fixes? What does success in the first 90 days look like?',
      '',
      'I don’t know: internal architecture, the order status names (separate page), how the support team is organised.'
    )
  },
  repair: { lessonIds: ['ap-p08-junction-product'] },
  tags: ['product', 'junction', 'interview-prep']
}

const d03: AppliedCase = {
  id: 'd03-payment-authorize-capture',
  code: 'D03',
  unitIds: ['p08'],
  title: '"Authorized" payments and double charges',
  kind: 'product',
  difficulty: 3,
  minutes: 20,
  customerReport: md(
    'From: Mia, ops at an online pharmacy using the "Paywell" payments API (synthetic)',
    '',
    '"Our dashboard shows 18 orders from this week stuck as \'authorized\', not \'paid\'. Some shoppers say their bank shows a pending charge, thought it failed, and paid again, so now they see two charges. Did your API fail to take the payment?"'
  ),
  expectedBehavior: 'Mia understands authorize vs capture, why the holds appear, and what her team must change; shoppers are not charged twice.',
  docs: md(
    '# Paywell payments (synthetic)',
    '',
    '- A `payment` starts `authorized` when the card issuer approves the amount: the shopper’s bank shows a **pending hold**, no money moves.',
    '- `POST /v1/payments/{id}/capture` moves money: status `captured`. Capture within **7 days** or the authorization expires (`expired`) and the hold drops off.',
    '- `POST /v1/payments/{id}/void` releases an authorization without charging.',
    '- Refunds apply only to captured payments.',
    '- `capture_method`: `automatic` (capture at once) or `manual` (you capture later, e.g. at shipping). Set per payment; the account default is `manual`.'
  ),
  evidence: [
    { id: 'data-1', label: 'Read-only query: this week’s payments by status', kind: 'data', text: 'authorized: 18 (capture_method=manual) | captured: 412 (capture_method=automatic) | expired: 0' },
    { id: 'log-1', label: 'Mia’s integration change log', kind: 'note', text: 'Mon: "new checkout page" deployed. The old checkout sent capture_method=automatic; the new one omits it.' },
    { id: 'data-2', label: 'Shopper ord_5591', kind: 'data', text: 'pay_A1 authorized Mon 10:02 (manual) | pay_A2 captured Mon 10:09 (automatic, via old saved link)' },
    { id: 'doc-1', label: 'Docs: authorization lifecycle', kind: 'doc', text: 'authorized = hold, no money moved; capture within 7 days or it expires; void releases.' }
  ],
  deliverables: ['Explain authorize vs capture in two sentences for Mia', 'Diagnosis: why 18 are stuck', 'What to do with the 18, and with shoppers who paid twice', 'The integration change'],
  hints: ['What is different about the 18?', 'What did the new checkout stop sending?', 'Which action releases a hold without charging?'],
  checks: [],
  diagnosis: {
    question: 'Why are 18 payments stuck as authorized?',
    options: [
      'Paywell failed to charge the cards',
      'The new checkout omits capture_method, so the account default (manual) applies and nobody calls capture',
      'The shoppers’ banks declined them',
      'They are fraud holds'
    ],
    answer: 1
  },
  keyEvidence: ['data-1', 'log-1', 'data-2', 'doc-1'],
  decisions: ['fix', 'no-action'],
  lookFors: {
    diagnosis: ['Manual capture by default since the new checkout; nothing captured them'],
    evidence: ['All 18 are manual, all captured ones automatic (data-1); the change on Monday (log-1); the double-pay pattern (data-2)'],
    resolution: ['Fix: send capture_method=automatic again (or capture at shipping deliberately)', 'For each of the 18: if the shopper also paid with another captured payment, void the authorization (no charge); otherwise capture when the order ships, within 7 days', 'Never refund an authorization (not possible) and never capture both'],
    verification: ['Re-run the status query: no stuck authorizations; shoppers with two payments have one captured, one voided'],
    communication: ['Explains a "pending" hold is not a charge; gives Mia words for shoppers', 'No blame: the default changed what her new page did'],
    time: ['20 minutes']
  },
  solution: {
    summary:
      'Since Monday’s new checkout omits capture_method (log-1), payments use the account default manual: they are authorized (a pending hold, no money moved) and nobody captures them (data-1). Shoppers saw the hold and paid again (data-2). Fix the checkout; void authorizations for shoppers who paid twice; capture the rest within 7 days if the order is fulfilled.',
    customerUpdate: md(
      'Hi Mia,',
      '',
      'Nothing failed: those 18 payments are authorized, which means the shopper’s bank placed a hold but no money has moved. They wait for your system to capture them. Since Monday’s new checkout no longer sends capture_method=automatic, Paywell uses your account default, manual capture, and nothing is capturing them.',
      '',
      'What to do: (1) add capture_method=automatic back to the new checkout (or capture deliberately at shipping); (2) for shoppers who paid twice, like ord_5591, void the authorized payment (POST /v1/payments/{id}/void) so the hold drops and they are charged once; (3) capture the remaining authorizations for orders you are fulfilling, within 7 days.',
      '',
      'For shoppers: "The pending charge was a temporary hold and will disappear; you have only been charged once."'
    )
  },
  repair: { lessonIds: ['ap-p08-reading-docs', 'ap-p08-updates'] },
  tags: ['product', 'payments']
}

const d04: AppliedCase = {
  id: 'd04-saas-roles-sso',
  code: 'D04',
  unitIds: ['p08'],
  title: 'Lost export rights after SSO',
  kind: 'product',
  difficulty: 2,
  minutes: 15,
  customerReport: md(
    'From: Tom (IT admin), Riverbend Health, using the "Shiftly" scheduling SaaS (synthetic)',
    '',
    '"Since we turned on SSO on Monday, our ops lead Grace can’t export reports anymore. She was an admin. I made her admin again yesterday and this morning she’s a viewer again. Bug?"'
  ),
  expectedBehavior: 'Grace has the admin role and can export reports, and keeps it across logins.',
  docs: md(
    '# Shiftly roles (synthetic)',
    '',
    '| Role | View schedules | Edit schedules | Export reports | Manage members |',
    '|---|---|---|---|---|',
    '| owner | ✓ | ✓ | ✓ | ✓ |',
    '| admin | ✓ | ✓ | ✓ | ✓ (not owners) |',
    '| editor | ✓ | ✓ | – | – |',
    '| viewer | ✓ | – | – | – |',
    '',
    '**With SSO enabled**, a member’s role is set from your identity provider’s group mapping (Settings → SSO → Group mapping) at **every login**. Manual role changes are overwritten at the next login. Members in no mapped group get the default role (viewer).'
  ),
  evidence: [
    { id: 'log-1', label: 'Audit log for grace@riverbend.example', kind: 'log', text: 'Mon 09:02 role admin → viewer (source: sso_login, groups=["ops-leads"])\nTue 16:40 role viewer → admin (source: manual, by tom@…)\nWed 08:15 role admin → viewer (source: sso_login, groups=["ops-leads"])' },
    { id: 'cfg-1', label: 'Riverbend SSO group mapping', kind: 'config', text: '"it-admins" → admin\n"schedulers" → editor\n(default) → viewer\n("ops-leads" is not mapped)' },
    { id: 'res-1', label: 'Grace’s export attempt', kind: 'response', text: 'POST /v1/reports/export → 403 {"error": "forbidden", "required_role": "admin"}' }
  ],
  deliverables: ['Is it a bug?', 'The cause, with evidence ids', 'What Tom should change, and how to verify'],
  hints: ['What is the source of each role change?', 'Which of Grace’s groups is mapped?'],
  checks: [],
  diagnosis: {
    question: 'Why does Grace keep losing admin?',
    options: [
      'A bug: manual role changes should stick',
      'Her group "ops-leads" is not in the SSO mapping, so each SSO login sets her to the default role (viewer), overwriting the manual change',
      'Her account was suspended',
      'Exports are disabled for SSO accounts'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'cfg-1', 'res-1'],
  decisions: ['fix', 'no-action'],
  lookFors: {
    diagnosis: ['Working as designed with SSO: role from group mapping at each login; ops-leads unmapped → default viewer'],
    evidence: ['Changes alternate sso_login / manual (log-1); ops-leads absent from mapping (cfg-1); 403 says admin required (res-1)'],
    resolution: ['Tom (their admin) maps "ops-leads" → admin, or adds Grace to "it-admins"; not support changing roles', 'Mention: anyone else in ops-leads will also get admin; choose deliberately'],
    verification: ['Grace logs out and in; audit shows source sso_login role admin; export returns 200'],
    communication: ['Explains why manual changes do not stick under SSO', 'Respects that roles are the customer admin’s decision'],
    time: ['15 minutes']
  },
  solution: {
    summary:
      'With SSO on, Shiftly sets roles from the group mapping at every login. Grace is in "ops-leads", which is not mapped (cfg-1), so each login sets her to the default viewer, undoing Tom’s manual change (log-1); viewers cannot export (res-1). Fix in their SSO mapping.',
    customerUpdate: md(
      'Hi Tom,',
      '',
      'Not a bug, though it’s a confusing one. With SSO on, Shiftly sets each person’s role from your group mapping every time they log in, so manual changes are overwritten. Grace is in the "ops-leads" group, which isn’t in your mapping, so each login gives her the default role, viewer, which can’t export.',
      '',
      'To fix: in Settings → SSO → Group mapping, map "ops-leads" to admin (note: everyone in that group becomes an admin), or add Grace to "it-admins". Then have Grace log out and back in; the audit log should show her as admin from an SSO login, and exports will work.'
    )
  },
  repair: { lessonIds: ['ap-p09-time-and-permissions', 'ap-p08-reading-docs'] },
  tags: ['product', 'permissions', 'saas']
}

// ---------------------------------------------------------------------------
// W01–W03: annotated worked interviews (synthetic)
// ---------------------------------------------------------------------------

const w01: AppliedCase = {
  id: 'w01-api-troubleshooting',
  code: 'W01',
  unitIds: ['p02'],
  title: 'Worked interview: API troubleshooting (synthetic)',
  kind: 'api',
  difficulty: 2,
  minutes: 15,
  customerReport: md(
    'Synthetic worked example. Not a real interview question from any company.',
    '',
    'Interviewer: "A customer says every lab order they create through our API fails with 422. They say they followed the docs exactly. Walk me through how you’d handle it."'
  ),
  expectedBehavior: '`POST /v1/orders` with a valid body returns 201 with an order id.',
  docs: md(
    '# Halden orders (synthetic)',
    '',
    '`POST /v1/orders` — JSON body:',
    '',
    '```',
    '{',
    '  "user_id": "usr_…",            (required)',
    '  "lab_test_id": "lt_…",         (required)',
    '  "collection_method": "at_home" | "walk_in",  (required)',
    '  "patient_details": {"date_of_birth": "YYYY-MM-DD", "sex": "female" | "male" | "other"}',
    '}',
    '```',
    '',
    '`422 validation_error` lists each problem as `{"field": …, "message": …}`.'
  ),
  evidence: [
    { id: 'req-1', label: 'The customer’s request (redacted)', kind: 'request', text: 'POST /v1/orders\nx-halden-key: <REDACTED>\n{"user_id": "usr_301", "lab_test_id": "lt_44", "collection_method": "home", "patient_details": {"date_of_birth": "07/03/1984", "sex": "female"}}' },
    { id: 'res-1', label: 'Our response', kind: 'response', text: 'HTTP 422\n{"error": "validation_error", "errors": [{"field": "collection_method", "message": "must be one of at_home, walk_in"}, {"field": "patient_details.date_of_birth", "message": "must be YYYY-MM-DD"}]}' },
    { id: 'log-1', label: 'Request log, their org, today', kind: 'log', text: '37 POST /v1/orders → 422; 0 → 201. Other orgs: POST /v1/orders 201 rate normal.' }
  ],
  deliverables: ['Follow the walkthrough, then redo it aloud from memory with the steps hidden'],
  hints: [],
  checks: [],
  diagnosis: {
    question: 'What is wrong?',
    options: ['Our orders endpoint is broken', 'Two body fields do not match the documented format: collection_method and date_of_birth', 'Their API key is invalid', 'The lab test does not exist'],
    answer: 1
  },
  keyEvidence: ['req-1', 'res-1', 'log-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Request body format; not auth (it would be 401), not our outage (others get 201)'],
    evidence: ['Reads the 422 field errors (res-1) and compares field by field (req-1)'],
    resolution: ['Corrected body: "collection_method": "at_home", "date_of_birth": "1984-03-07" (after confirming the date order with the customer)'],
    verification: ['Ask for the next request id; see a 201'],
    communication: ['Clarify, think aloud, close with a short customer reply']
  },
  solution: {
    summary: 'The 422 lists two field errors: collection_method "home" is not one of at_home/walk_in, and date_of_birth is not YYYY-MM-DD. Other orgs create orders fine, so the endpoint works. Correct the body, confirm the ambiguous date, verify a 201.',
    request: { method: 'POST', path: '/v1/orders', headers: { 'content-type': 'application/json', 'x-halden-key': '<your key>' }, body: '{"user_id": "usr_301", "lab_test_id": "lt_44", "collection_method": "at_home", "patient_details": {"date_of_birth": "1984-03-07", "sex": "female"}}' },
    customerUpdate: 'Hi, the 422 lists two fields: collection_method must be "at_home" or "walk_in" (you send "home"), and date_of_birth must be YYYY-MM-DD (you send "07/03/1984"; is that July 3 or March 7?). With those two changes the order is created with a 201. Send me the next request id and I’ll confirm.'
  },
  repair: { lessonIds: ['ap-p08-interview'] },
  worked: {
    steps: [
      { heading: '1. Restate and clarify (30 s)', body: '> "So every POST /v1/orders from this customer returns 422, and they believe they match the docs. Two quick questions: is it all their orders or some, and has it ever worked for them? And do we have a request id or the exact body?"\n\n*Interviewer:* "All of them, since they started integrating today. Here is one request and the response." (req-1, res-1)\n\n**Why:** scope and history decide whether you think "their request" or "our regression". "Since they started" points at the request.' },
      { heading: '2. Name what 422 means, then hypotheses', body: '> "422 means we understood the request and the key, but the content failed validation. So it is not auth (that’d be 401) and probably not an outage (that’d be 5xx). Hypotheses: (a) a field has the wrong format, (b) a required field is missing, (c) our validation changed and now rejects valid input."\n\n**Why:** saying the status code’s meaning out loud shows the interviewer you can place the failure in a layer.' },
      { heading: '3. Cheapest check: read the error body', body: '> "The response lists two errors: `collection_method` must be at_home or walk_in, and `date_of_birth` must be YYYY-MM-DD. Comparing with their body: they send `"home"` and `"07/03/1984"`. That is hypothesis (a), twice."\n\n> "To rule out (c): the log shows other orgs creating orders with 201 at a normal rate (log-1), so our validation is not rejecting everyone."' },
      { heading: '4. Fix the request, carefully', body: 'Corrected body:\n\n```\n{"user_id": "usr_301", "lab_test_id": "lt_44",\n "collection_method": "at_home",\n "patient_details": {"date_of_birth": "1984-03-07", "sex": "female"}}\n```\n\n> "One caution: 07/03/1984 is ambiguous. US style is July 3; elsewhere it is March 7. I won’t guess on a patient’s birth date; I’ll ask the customer which it is."\n\n**Why:** a wrong date of birth on a lab order is a real-world harm. Saying so earns credit.' },
      { heading: '5. Verify', body: '> "I’d reproduce in sandbox with the corrected body and expect 201 with an order id. Then I’d ask the customer for their next request id and confirm it is a 201 in our log, before calling it resolved."' },
      { heading: '6. Close concisely', body: '> "Summary: their body has two format errors, which the 422 names. Fix both, confirm the date order, verify a 201. I’d also suggest they log our 422 `errors` array, so next time their own logs show the field. And if several customers trip on collection_method, I’d suggest the docs show the allowed values more prominently."\n\nThen the customer reply (see the solution). Total: about 5 minutes spoken.' }
    ]
  },
  tags: ['worked', 'api', 'synthetic']
}

const w02: AppliedCase = {
  id: 'w02-ambiguous-ticket',
  code: 'W02',
  unitIds: ['p08'],
  title: 'Worked interview: an ambiguous ticket (synthetic)',
  kind: 'ticket',
  difficulty: 3,
  minutes: 20,
  customerReport: md(
    'Synthetic worked example. Not a real interview question from any company.',
    '',
    'Interviewer: "A customer writes: ‘Some of our users’ data stopped updating.’ That’s all we have. Go."'
  ),
  expectedBehavior: 'Connected users’ data keeps arriving; if a connection breaks, the customer knows and the user can reconnect.',
  docs: md(
    '# Halden connections (synthetic)',
    '',
    '- A connection can break when the provider revokes access (for example the user changed their provider password or removed the app). Halden then sends `connection.error` with `reason` and stops fetching for that user.',
    '- To restore it, the user reconnects through Halden Link. History since the break is backfilled after reconnecting.'
  ),
  evidence: [
    { id: 'data-1', label: 'Query: Orbit’s users with no new data in 48 h, by provider', kind: 'data', text: 'pulseband: 14 of 1,210 users | stepwise: 0 of 640 | others: 0' },
    { id: 'log-1', label: 'Events for those 14 users', kind: 'log', text: 'connection.error reason=token_revoked provider=pulseband, 14 events between 2026-11-30T09:00Z and 2026-12-01T21:00Z (one per user)' },
    { id: 'data-2', label: 'PulseBand connections, all customers', kind: 'data', text: 'token_revoked errors per day: ~0.3% of connections, steady over 30 days. No spike.' },
    { id: 'log-2', label: 'Webhook delivery of those 14 events to Orbit', kind: 'log', text: '14 delivered, 14 × 200. Orbit’s app does not show any "reconnect" prompt (customer screenshot).' }
  ],
  deliverables: ['Follow the walkthrough, then redo it aloud from memory with the steps hidden'],
  hints: [],
  checks: [],
  diagnosis: {
    question: 'What best explains the stopped data?',
    options: [
      'A PulseBand outage',
      'A Halden platform bug affecting PulseBand',
      '14 users’ PulseBand access was revoked (normal background rate); Orbit received the events but does not prompt users to reconnect',
      'Orbit’s webhook endpoint is down'
    ],
    answer: 2
  },
  keyEvidence: ['data-1', 'log-1', 'data-2', 'log-2'],
  decisions: ['workaround', 'more-info'],
  lookFors: {
    diagnosis: ['Revoked connections for 14 users, normal rate; integration gap on the customer side (no reconnect prompt)'],
    evidence: ['Scope query first (data-1), then events (log-1), then compare with baseline (data-2), then delivery (log-2)'],
    resolution: ['Workaround: list the 14 user ids for Orbit; ask those users to reconnect via Link (history backfills)', 'Long-term: handle connection.error in their app with a reconnect prompt'],
    verification: ['After reconnects: connection.created and new data for those users'],
    communication: ['Clarify first; state assumptions; ask the customer for example user ids if the query had not found them']
  },
  solution: {
    summary: '14 of Orbit’s PulseBand users have no new data; each had a connection.error token_revoked (log-1) at the normal background rate (data-2), not an outage. Orbit received the events (log-2) but its app does not prompt users to reconnect. Workaround: those users reconnect; fix: handle connection.error.',
    customerUpdate: 'Hi, we found 14 users whose PulseBand access was revoked between Nov 30 and Dec 1 (usually a changed password or removed app); we sent you a connection.error event for each. They need to reconnect through Link, and their history since then will backfill. I’ve attached the 14 user ids. To catch this automatically, show a "reconnect your device" prompt when you receive connection.error.'
  },
  repair: { lessonIds: ['ap-p08-interview', 'ap-p08-severity'] },
  worked: {
    steps: [
      { heading: '1. Clarify, briefly', body: '> "Before I look: which users, roughly how many, which kind of data, and since when? Production? And does the customer have one example user id?"\n\n*Interviewer:* "They don’t know. Production. Assume you can query our data."\n\n> "Then I’ll find the scope myself and tell them what I found, rather than waiting."\n\n**Why:** you asked, got little, and moved on with a stated plan. That is the target behaviour.' },
      { heading: '2. Scope with data', body: '> "First, which of their users have had no new data in 48 hours, grouped by provider."\n\nResult (data-1): 14 of 1,210 PulseBand users; zero for other providers.\n\n> "So it is narrow: one provider, about 1% of its users. That makes a platform-wide outage unlikely and points at something per user or per provider."' },
      { heading: '3. Competing hypotheses', body: '> "Three candidates: (a) PulseBand is down, (b) our PulseBand integration has a bug, (c) these 14 connections broke individually, e.g. revoked tokens. (a) and (b) would hit far more than 1% and other customers too. (c) fits a small scattered set. The check that separates them: events for those 14 users, and the baseline across all customers."' },
      { heading: '4. Evidence', body: 'log-1: each of the 14 got `connection.error reason=token_revoked` between Nov 30 and Dec 1.\n\ndata-2: token_revoked runs at ~0.3% per day across all customers, no spike.\n\nlog-2: Orbit received all 14 events (200), but its app shows no reconnect prompt.\n\n> "So: (c). Normal individual revocations; the gap is that Orbit’s app doesn’t act on connection.error."' },
      { heading: '5. Decide: workaround now, improvement next', body: '> "Not a bug for engineering. Workaround: send Orbit the 14 user ids and have those users reconnect via Link; history backfills. Improvement: they handle connection.error with a reconnect prompt. I’d also check if our docs make that event prominent enough; if several customers miss it, that’s product feedback."' },
      { heading: '6. Verify and close', body: '> "I’d verify by watching for connection.created for those users and new data after. Summary to the interviewer: narrow scope, individual revocations at normal rates, events delivered but not handled; workaround plus integration fix, nothing to escalate. If the baseline had spiked, I’d have escalated to the PulseBand integration owner instead."' }
    ]
  },
  tags: ['worked', 'ambiguous', 'synthetic']
}

const W03_DATES_BUG = `def utc_day(ts):
    """The UTC calendar day ('YYYY-MM-DD') of an ISO 8601 timestamp such as '2026-12-02T21:30:00-05:00'."""
    return ts[:10]
`

const W03_DATES_FIX = `from datetime import datetime, timezone


def utc_day(ts):
    """The UTC calendar day ('YYYY-MM-DD') of an ISO 8601 timestamp such as '2026-12-02T21:30:00-05:00'."""
    dt = datetime.fromisoformat(ts.replace('Z', '+00:00'))
    if dt.tzinfo is None:
        raise ValueError('timestamp has no UTC offset: ' + ts)
    return dt.astimezone(timezone.utc).date().isoformat()
`

const W03_SUMMARY = `from vitals.dates import utc_day


def daily_totals(readings):
    """Total steps per UTC day. readings: [{'ts': ISO 8601 with offset, 'steps': int}]."""
    totals = {}
    for r in readings:
        day = utc_day(r['ts'])
        totals[day] = totals.get(day, 0) + r['steps']
    return totals
`

const W03_API = `from vitals.summary import daily_totals


def get_daily_summary(user_id, readings):
    """GET /v1/users/{user_id}/daily: one row per UTC day, oldest first."""
    totals = daily_totals(readings)
    return {'user_id': user_id, 'days': [{'day': d, 'steps': totals[d]} for d in sorted(totals)]}
`

const W03_TEST = `from vitals.api import get_daily_summary


def test_two_days():
    readings = [
        {'ts': '2026-12-01T08:00:00Z', 'steps': 1200},
        {'ts': '2026-12-01T18:30:00Z', 'steps': 800},
        {'ts': '2026-12-02T07:15:00Z', 'steps': 500},
    ]
    out = get_daily_summary('usr_1', readings)
    assert out['days'] == [{'day': '2026-12-01', 'steps': 2000}, {'day': '2026-12-02', 'steps': 500}]
`

const W03_HIDDEN = `from vitals.api import get_daily_summary
from vitals.dates import utc_day


def test_evening_reading_with_offset():
    # 21:30 in New York (UTC-5) is 02:30 the next day in UTC.
    assert utc_day('2026-12-02T21:30:00-05:00') == '2026-12-03', utc_day('2026-12-02T21:30:00-05:00')


def test_utc_and_positive_offsets():
    assert utc_day('2026-12-02T23:59:59Z') == '2026-12-02'
    assert utc_day('2026-12-03T00:30:00+01:00') == '2026-12-02'


def test_summary_uses_utc_days():
    readings = [
        {'ts': '2026-12-02T10:00:00-05:00', 'steps': 3000},
        {'ts': '2026-12-02T21:30:00-05:00', 'steps': 400},
    ]
    out = get_daily_summary('usr_2', readings)
    assert out['days'] == [{'day': '2026-12-02', 'steps': 3000}, {'day': '2026-12-03', 'steps': 400}], out['days']
`

const w03: AppliedCase = {
  id: 'w03-multi-file-fix',
  code: 'W03',
  unitIds: ['p06'],
  title: 'Worked interview: a multi-file fix (synthetic)',
  kind: 'codebase',
  difficulty: 3,
  minutes: 25,
  customerReport: md(
    'Synthetic worked example. Not a real interview question from any company.',
    '',
    'Interviewer: "Here’s a small service. A customer in New York says late-evening step readings show up on the wrong day in the daily summary endpoint: a 9:30 pm walk on Dec 2 appears under Dec 2, but our docs say days are UTC days. Find and fix it, with a test."'
  ),
  expectedBehavior: 'The daily summary groups readings by their UTC calendar day, whatever offset the timestamp carries.',
  docs: '# Daily summary (synthetic)\n\n`GET /v1/users/{user_id}/daily` returns step totals per **UTC calendar day**. Reading timestamps are ISO 8601 with an offset (`Z`, `-05:00`, …).',
  evidence: [
    { id: 'tkt-1', label: 'Customer example', kind: 'ticket', text: 'Reading at 2026-12-02T21:30:00-05:00 (400 steps) is counted in day 2026-12-02; expected 2026-12-03 (UTC).' },
    { id: 'log-1', label: 'Request log', kind: 'log', text: 'GET /v1/users/usr_2/daily → 200 {"days": [{"day": "2026-12-02", "steps": 3400}]}' },
    { id: 'test-1', label: 'Existing test run', kind: 'log', text: 'tests/test_summary.py::test_two_days PASSED (all its timestamps end in Z)' }
  ],
  files: [
    { path: 'vitals/__init__.py', text: '', editable: false },
    { path: 'vitals/api.py', text: W03_API, editable: false },
    { path: 'vitals/summary.py', text: W03_SUMMARY, editable: false },
    { path: 'vitals/dates.py', text: W03_DATES_BUG, editable: true },
    { path: 'tests/__init__.py', text: '', editable: false },
    { path: 'tests/test_summary.py', text: W03_TEST, editable: false },
    { path: 'tests/hidden_checks.py', text: W03_HIDDEN, editable: false, hidden: true }
  ],
  deliverables: ['Follow the walkthrough, then fix it yourself with the steps hidden and run the checks'],
  hints: [],
  checks: [
    { name: 'existing behaviour still passes', call: "case_test('tests.test_summary', 'test_two_days')", expected: "'PASS'" },
    { name: 'an evening reading with -05:00 lands on the next UTC day', call: "case_test('tests.hidden_checks', 'test_evening_reading_with_offset')", expected: "'PASS'" },
    { name: 'Z and positive offsets', call: "case_test('tests.hidden_checks', 'test_utc_and_positive_offsets')", expected: "'PASS'" },
    { name: 'the endpoint groups by UTC day', call: "case_test('tests.hidden_checks', 'test_summary_uses_utc_days')", expected: "'PASS'" }
  ],
  diagnosis: {
    question: 'Where is the defect?',
    options: ['api.py sorts days wrongly', 'summary.py adds steps to the wrong key', 'dates.utc_day takes the first 10 characters (the local date) and ignores the offset', 'The customer sends wrong timestamps'],
    answer: 2
  },
  keyEvidence: ['tkt-1', 'log-1', 'test-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['utc_day slices the local date; must convert to UTC first'],
    evidence: ['Reproduces with the customer’s exact timestamp before changing code'],
    resolution: ['Parse with datetime.fromisoformat, convert with astimezone(timezone.utc), take the date', 'Rejects naive timestamps rather than guessing'],
    verification: ['Regression test with the customer’s timestamp; old test still passes; positive offsets and Z covered'],
    communication: ['Explains the cause in one sentence; notes past summaries for non-UTC customers were wrong too']
  },
  solution: {
    summary: 'vitals/dates.utc_day returned ts[:10], the local calendar date, so any non-UTC offset put late readings on the wrong day. Convert to UTC before taking the date; add regression tests with offsets.',
    files: { 'vitals/dates.py': W03_DATES_FIX },
    customerUpdate: 'Hi, thanks for the precise example. Our daily summary took the date as written in each timestamp instead of converting to UTC first, so evening readings from time zones west of UTC were counted a day early. The fix is deployed and tested with your example; summaries for affected days will now show those readings on the following UTC day, as documented.'
  },
  repair: { lessonIds: ['ap-p09-time-and-permissions', 'ap-p08-interview'], repIds: ['ap-p09-utc-day'] },
  worked: {
    steps: [
      { heading: '1. Restate and reproduce first', body: '> "The docs promise UTC days. A reading at 21:30 at -05:00 is 02:30 UTC on Dec 3, so it should count for Dec 3 but shows under Dec 2. Before reading code, I’ll reproduce it with the customer’s exact timestamp."\n\n```\n>>> from vitals.api import get_daily_summary\n>>> get_daily_summary(\'usr_2\', [{\'ts\': \'2026-12-02T21:30:00-05:00\', \'steps\': 400}])\n{\'user_id\': \'usr_2\', \'days\': [{\'day\': \'2026-12-02\', \'steps\': 400}]}\n```\n\nReproduced. **Why:** a reproduction turns "the customer says" into a fact you can test the fix against.' },
      { heading: '2. Navigate from the entry point', body: '> "I’ll follow the call: api.get_daily_summary → summary.daily_totals → dates.utc_day. The existing test passes, but every timestamp in it ends in Z, so it never exercises an offset (test-1). That tells me where to look: the date conversion."\n\nReading `vitals/dates.py`:\n\n```\ndef utc_day(ts):\n    return ts[:10]\n```' },
      { heading: '3. Hypotheses, then the cause', body: '> "Candidates: sorting in api.py, accumulation in summary.py, or the day computation. Sorting and accumulation look right and the totals are correct; only the day key is wrong. `ts[:10]` is the date as written, the local date, and ignores `-05:00`. That is the bug."' },
      { heading: '4. Write the failing test first', body: '```\ndef test_evening_reading_with_offset():\n    assert utc_day(\'2026-12-02T21:30:00-05:00\') == \'2026-12-03\'\n```\n\nIt fails on the current code (returns 2026-12-02). Also cover `Z` and a positive offset (`2026-12-03T00:30:00+01:00` → Dec 2).' },
      { heading: '5. The smallest correct fix', body: '```\nfrom datetime import datetime, timezone\n\ndef utc_day(ts):\n    dt = datetime.fromisoformat(ts.replace(\'Z\', \'+00:00\'))\n    if dt.tzinfo is None:\n        raise ValueError(\'timestamp has no UTC offset: \' + ts)\n    return dt.astimezone(timezone.utc).date().isoformat()\n```\n\n> "I replace Z for older Python versions, and I refuse naive timestamps instead of guessing a zone: guessing is how this bug happened."' },
      { heading: '6. Verify and close', body: '> "New tests pass, the old one still passes, and the endpoint now returns Dec 2: 3000, Dec 3: 400 for the customer’s data. One follow-up worth raising: past summaries for non-UTC customers were wrong too; whether to recompute them or tell customers is a product decision, so I’d flag it rather than change stored data myself."\n\nRun the checks in this case to see the same result.' }
    ]
  },
  tags: ['worked', 'codebase', 'timezones', 'synthetic']
}

export const CASES_PRODUCT: AppliedCase[] = [d01, d02, d03, d04, w01, w02, w03]
