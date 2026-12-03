import type { Lesson } from '@/data/course/types'

/**
 * Applied lane, units P08 (product and support) and P09 (production awareness). Plain English, short sections, runnable
 * stdlib examples, think-then-reveal checks. The Junction lesson states only what Junction's public pages said when
 * checked on Dec 3 2026; everything else here is general practice with synthetic examples.
 */

const md = (...lines: string[]) => lines.join('\n')

const junction: Lesson = {
  id: 'ap-p08-junction-product',
  title: 'Junction: what the product does, from its public pages',
  thread: 'applied',
  minutes: 15,
  concept:
    'Junction (junction.com) is a health-data API company. Its public docs describe one API that lets a developer connect their users’ wearables and devices, order lab tests and receive results, and get that data back through API calls and webhooks. This lesson is built only from its public pages, checked on Dec 3 2026.',
  mentalModel:
    'A plug board between a digital-health app and many health data sources. On one side: the customer’s app and its users. On the other: 300+ devices and a lab network. Junction’s job is the wiring in the middle: one way to connect, one data shape, events when something new arrives.',
  whyItMatters:
    'In a product-support interview you will be asked about the product, and every ticket you handle there would be about one of these flows. If you can explain the user journey and name the entities (user, connection, provider, order, result, webhook event), you can reason about where a ticket broke. Stating only what the docs say, and saying what you would still check, is itself the skill being graded.',
  sections: [
    {
      heading: 'Where this comes from (checked Dec 3 2026)',
      body: md(
        'Sources read on **Dec 3 2026**. Recheck before the interview: pages change.',
        '',
        '- **docs.junction.com** (docs home), plus three pages it links: the **Quickstart**, the **Webhooks introduction** and the **Lab Testing API introduction**. These loaded.',
        '- **junction.com/careers**: loaded (company mission and team).',
        '- **The job post** (jobs.ashbyhq.com, "Product Engineer, Support"): **did not render**. Only the title came through; the page needs JavaScript. Open it in a normal browser and read the responsibilities yourself. Nothing in this lesson comes from it.',
        '',
        'Nothing here describes Junction’s interview format. Nobody outside the company knows the exact round you will get; ask the recruiter.'
      )
    },
    {
      heading: 'What the public pages say the product does',
      body: md(
        'From the **docs home** (quoted phrases are theirs):',
        '',
        '- The headline: "Integrate 300+ wearables, streamline lab operations".',
        '- **Device Data Providers**: "Connect to 300+ devices, and receive data in Junction standardized schemas."',
        '- **Lab Testing**: "Access a nationwide lab network" with "In-person, at-home, or hybrid methods".',
        '- **Junction Sense**: turns raw activity and biometric data from connected devices into "structured, aggregated datasets".',
        '- **Junction API** covers: user management, device connection and data access, lab testing orders and results, and Junction Sense queries and data.',
        '- **Junction Management API**: manage an organization’s regional and global resources programmatically.',
        '- **Junction Link**: "enables your users to connect their account with their wearable data providers", as a ready-made Link Widget or a Link API for a custom UI.',
        '- **Mobile SDKs** for Apple HealthKit and Android Health Connect (native, React Native, Flutter).',
        '- **Testing**: Demo Connections with synthetic data.',
        '',
        'From the **careers page**: the stated mission is to "provide the infrastructure to diagnose chronic diseases 10 years earlier & 100x cheaper"; the company describes itself as the integration layer across labs, diagnostics and connected devices; the team is remote-first across EST and GMT time zones.'
      )
    },
    {
      heading: 'The device-data journey, step by step (from the Quickstart and Webhooks pages)',
      body: md(
        '1. **The developer gets a key.** A team in the Dashboard belongs to a **region** (`US` or `EU`), which "dictates where data is stored". Each region has a `sandbox` environment (for testing; the page says up to 50 live users) and `production`. Keys are per environment and region.',
        '2. **The developer creates a user.** `POST /v2/user/` with a `client_user_id` (the customer’s own id for that person) and the API key in the `x-vital-api-key` header. Junction returns a `user_id` the customer stores. The Quickstart says **not** to use PII such as an email or phone number as `client_user_id`.',
        '3. **The customer’s backend asks for a link token** for that user. The page calls it a "short-lived, one-time use token".',
        '4. **The end user connects a source** through the Link widget (a source is a wearable, a medical device or a lab).',
        '5. **Events arrive.** The Webhooks page names: `provider.connection.created` when the connection succeeds; `historical.data.{RESOURCE}.in_progress` and then `historical.data.{RESOURCE}.created` while older data is backfilled (a "data-less notification": you then fetch the data); and `daily.data.{RESOURCE}.created` / `.updated` for new data afterwards.',
        '6. **The customer fetches data**, e.g. a sleep summary for a `user_id` between a `start_date` and an `end_date`.',
        '',
        'Details from the Webhooks page that matter for tickets:',
        '- Backfill "may take minutes to hours to complete".',
        '- The `daily.data` prefix is a "misnomer" for incremental data: it does **not** mean once a day.',
        '- There is "no standard Data Event delivery frequency or schedule across providers and resources", and you may receive several events of the same type. The page recommends storing events in your own database and applying your own rules when querying.',
        '- Each webhook request carries `svix-id`, `svix-timestamp` and `svix-signature` headers, verified with the endpoint’s signing secret from the Dashboard.',
        '',
        'The **docs home** also lists a page called "Timestamps and Time Zones" among its popular topics. Read it: time zones cause "missing data" tickets everywhere (unit P09).'
      )
    },
    {
      heading: 'The lab-testing entities (from the Lab Testing API introduction)',
      body: md(
        '- **User**: "represents the patient receiving the test".',
        '- **Lab test**: "defines the markers to order, the partner laboratory, and the supported collection methods".',
        '- **Order**: "represents one lab test performed for one patient"; its status moves from creation through collection to results. (The status names are on a separate "Order Status and Lifecycle" page that this lesson did not read.)',
        '- **Order transaction**: groups one patient’s testing journey, e.g. the first order and a redraw.',
        '- **Lab account**: the laboratory configuration and billing types used to place an order.',
        '- **Result**: structured data and, when the lab provides one, a PDF report.',
        '- Coverage "varies by testing modality, partner laboratory, and patient location"; an Area Info endpoint checks services by ZIP code.',
        '',
        'What you do **not** know from these pages: internal architecture, how support is organised, ticket volumes, which customers file what. Do not guess at these in the interview; ask.'
      )
    },
    {
      heading: 'Explain it back in 60 seconds (rebuild this aloud)',
      body: md(
        'Say it in your own words, timed. A model version, built only from the pages above:',
        '',
        '> "Junction is health-data infrastructure exposed as an API. A digital-health company uses it so it does not have to build hundreds of integrations itself. On the device side, the company creates a Junction user for each of its own users, gets a short-lived link token, and the end user connects a wearable through Junction Link. Junction then sends webhook events: the connection was created, historical data is being backfilled, and new data has arrived, and the company pulls the data in one standard schema. On the lab side, the company orders a lab test for a patient, the sample is collected at home, in person or a mix, and results come back as structured data and often a PDF. There is a sandbox and production per region, US or EU. The mission on their careers page is to diagnose chronic disease earlier and cheaper. In support, the tickets I would expect are about that journey: a connection that did not appear, data that seems missing, an event that arrived twice or late, a lab order stuck in a status."',
        '',
        'Then close the loop: "That is my read from the public docs; I would love to hear what the most common tickets actually are."',
        '',
        '**Guided rebuild.** Without looking: (1) name the six device-journey steps; (2) name four lab entities; (3) say the 60-second version aloud, timed; (4) list three things you are not sure of. Check against this page.'
      )
    },
    {
      heading: 'Questions to ask the interviewer',
      body: md(
        'Pick three or four. Good questions show you thought about the job, not just the company.',
        '',
        '- "What are the most common kinds of tickets the team sees: device connections, data questions, lab orders, or webhooks?"',
        '- "When a ticket needs engineering, what does a good escalation look like here? What evidence do engineers want?"',
        '- "How does the team split work between answering customers and fixing things in code? Do support engineers ship fixes?"',
        '- "How do you handle PHI in tickets: tooling for redaction, rules about what can be pasted where?"',
        '- "What does success look like in the first 90 days for this role?"',
        '- "How do you work across EST and GMT time zones for handoffs and on-call?"',
        '- "Where do customers most often misread the docs? Does support feed back into the docs?"',
        '',
        'Avoid questions the docs already answer (it looks like you did not read them) and do not ask about salary in a technical round.'
      )
    }
  ],
  mistakes: [
    'Describing internals you inferred ("they probably use Kafka") as facts. Say "from the public docs" and stop there.',
    'Claiming to know the interview format or that they use a specific test. You do not; nobody told you.',
    'Reading `daily.data` events as "sent once a day". The Webhooks page says it is a misnomer for incremental data.',
    'Treating a backfill still in progress as missing data. The page says it can take minutes to hours.',
    'Using an email as `client_user_id` in an example. The Quickstart says not to put PII there.',
    'Memorising a script instead of being able to redraw the journey: interviewers interrupt with "what happens if…".'
  ],
  checks: [
    {
      prompt: 'A customer says: "My user connected their watch 15 minutes ago and your API returns no sleep data. Broken?" Using only what the public Webhooks page says, what would you check first and what might you say?',
      answer:
        'Check which events that user has received: `provider.connection.created`, then any `historical.data.sleep.in_progress` or `.created`. The page says backfill can take minutes to hours and that `historical.data.*.created` is the signal it finished (then fetch the data). If the connection event arrived and the backfill has not completed, this is likely expected; say so, point to the completion event, and offer to look again if it has not arrived after a stated time. Do not promise a time the docs do not give.'
    },
    {
      prompt: 'Name the entities in the device journey and the lab journey, in order.',
      answer:
        'Device: team/API key (region, environment) → user (`client_user_id` → `user_id`) → link token → connection to a provider/source → webhook events (connection created, historical backfill, incremental data) → data fetched by user and date range. Lab: user (the patient) → lab test (markers, partner lab, collection methods) → order (one test for one patient, status from creation through collection to results) → order transaction (groups redraws) → result (structured data, maybe a PDF).'
    },
    {
      prompt: 'The interviewer asks: "How does Junction store events internally?" You do not know. What do you say?',
      answer:
        '"I don’t know; the public docs describe the events you receive, not how they are stored. From the docs I know events can repeat and have no fixed schedule, so as a customer I would store them by id and dedupe. How does it work on your side?" Honest, shows what you do know, and turns it into a question.'
    }
  ],
  resources: [
    { title: 'Junction docs home', url: 'https://docs.junction.com/', note: 'Read the product cards and the Quickstart. Then redraw the six-step journey from memory.' },
    { title: 'Junction careers', url: 'https://www.junction.com/careers', note: 'Read the mission line and the team section; use them in "why this company".' },
    { title: 'Junction job post: Product Engineer, Support', url: 'https://jobs.ashbyhq.com/Junction/e1fc1b0c-7e17-467c-977b-947c509debb0', note: 'Did not render for us (needs JavaScript). Open it in a browser; list each responsibility and one story or skill that matches it.' }
  ]
}

const readingDocs: Lesson = {
  id: 'ap-p08-reading-docs',
  title: 'Reading docs for customer intent',
  thread: 'applied',
  minutes: 10,
  concept:
    'A ticket says what the customer saw. Your first job is to find what they were trying to do, then read the docs for that goal: what the product promises, what the customer must do, and what is out of scope.',
  mentalModel:
    'Three columns: what they wanted (intent), what they did (the request, the steps), what the docs promise. The ticket lives in the gap between the columns. If what they did differs from the docs, it is a usage problem. If the docs promise it and it did not happen, it is a product problem. If the docs do not say, you need more information or a docs fix.',
  whyItMatters:
    'Many tickets are not bugs: they are a misread page, a missed parameter, an expectation the product never made. Answering the question behind the question ("I need all 340 records" not "your API only returns 100") is what customers remember.',
  sections: [
    {
      heading: 'The words',
      body: md(
        '- **Intent**: the outcome the customer wants ("show yesterday’s sleep in our app").',
        '- **Symptom**: what they saw ("the list is empty").',
        '- **Contract**: what the docs promise (fields, status codes, limits, timing).',
        '- **Expected vs actual**: one sentence each. If you cannot write both, you do not understand the ticket yet.',
        '- **Working as designed**: the product did what the docs say; the expectation was different. Still a real ticket: explain kindly and, if the docs were unclear, say you will flag it.'
      )
    },
    {
      heading: 'Worked trace: "your API only returns 100 records"',
      body: md(
        'Ticket: "We have 340 patients but `GET /v1/patients` only returns 100. Is there a limit on our plan?"',
        '',
        '1. **Intent**: they want every patient, probably to sync them nightly.',
        '2. **What they did**: one GET, no cursor.',
        '3. **Docs (synthetic)**: "Results are paginated. `limit` defaults to 100 (max 200). When `next_cursor` is not null, pass it as `cursor` to get the next page."',
        '4. **Gap**: they read the first page only. Working as designed; the fix is in their client.',
        '5. **Answer the intent**, not just the symptom:',
        '',
        '```',
        'Hi Sam, there is no plan limit: the list is paginated, 100 per page by default.',
        'Your response includes "next_cursor": "c_2"; call GET /v1/patients?cursor=c_2,',
        'and keep going until next_cursor is null. That returns all 340. A sketch is below.',
        'If you still see fewer than 340 after that, send me one request id and I will look.',
        '```'
      )
    },
    {
      heading: 'How to read a docs page under time pressure',
      body: md(
        '1. Find the page for the **goal**, not the error message.',
        '2. Read the request section: required fields, auth header, environment base URL.',
        '3. Read the response section: every status code and what it means; pagination; async (202) behaviour.',
        '4. Read limits and timing: rate limits, delays, "may take", "eventually".',
        '5. Look for the example and compare it, field by field, with what the customer sent.',
        '',
        '**Guided rebuild.** Take any ticket in the case bank. Before looking at evidence, write intent, symptom, and the one docs section you would open first. Then check.'
      )
    }
  ],
  mistakes: [
    'Answering the literal question ("no, there is no plan limit") and stopping, so the customer is still stuck.',
    'Assuming a bug before checking whether the docs already describe the behaviour.',
    'Quoting the docs at the customer as if they should have known. Explain, then link.',
    'Ignoring that the docs might be wrong or unclear: note it for the docs owner.'
  ],
  checks: [
    {
      prompt: 'Ticket: "Webhook says order completed but GET /orders/123 still shows status collected." What is the customer’s intent, and which docs sections do you read first?',
      answer: 'Intent: show the right order status to their user. Read the webhook/event docs (delivery timing, ordering, retries) and the order status docs (lifecycle, whether reads can lag). Then compare timestamps: maybe the read happened before the write was visible, or they cached the GET.'
    },
    {
      prompt: 'When is a ticket "working as designed" but still worth an action from you?',
      answer: 'When the docs are unclear or the behaviour surprises many customers. Close the ticket with a clear explanation, and file a docs or product note with the ticket as evidence.'
    }
  ]
}

const severity: Lesson = {
  id: 'ap-p08-severity',
  title: 'Impact, severity, and workaround vs escalation',
  thread: 'applied',
  minutes: 12,
  concept:
    'Severity is how bad a problem is: who is affected, how many, whether production or data is at risk, and whether there is a workaround. It decides what you work on first and whether you handle it, give a workaround, or escalate.',
  mentalModel:
    'Two questions: "How much harm, to how many, right now?" sets the priority. "Can I fix the cause safely myself?" sets the owner. If yes, fix it. If no but the customer can keep working, give a workaround and escalate the cause. If no and nothing works, escalate now with evidence.',
  whyItMatters:
    'Interviews with several tickets at once grade this judgment directly: did you notice the production outage hiding behind a polite email, did you treat a leaked key as urgent, did you avoid spending 40 minutes on a docs question while customers were down.',
  sections: [
    {
      heading: 'A simple severity scale',
      body: md(
        '- **S1**: production down or data/security at risk (many users cannot use it; a leaked key; PHI exposed). Act now, escalate now.',
        '- **S2**: a major function broken for one customer or a subset, or a workaround exists but is painful.',
        '- **S3**: a minor problem, a single record, a cosmetic issue, or a question that blocks setup.',
        '- **S4**: a how-to question or feature request.',
        '',
        'Impact = scope (one user, one customer, everyone) × harm (cosmetic, blocked, data wrong, data exposed) × time (getting worse? deadline?). Politeness is not severity: "small question, no rush" can describe an S1.'
      )
    },
    {
      heading: 'Worked trace: ordering a queue',
      body: 'Sort by severity, then by age. Note that the leaked key is S1 even though nothing is "broken".',
      code: `# Severity: how bad for whom. S1 = production down or data at risk for many; S4 = a question.
tickets = [
    {'id': 'T-41', 'customer': 'Northwind', 'sev': 3, 'opened': '09:10', 'note': 'docs question about pagination'},
    {'id': 'T-42', 'customer': 'Brightpath', 'sev': 1, 'opened': '09:25', 'note': 'all result webhooks failing in production'},
    {'id': 'T-43', 'customer': 'Stride', 'sev': 2, 'opened': '08:50', 'note': 'one user missing data, workaround exists'},
    {'id': 'T-44', 'customer': 'Northwind', 'sev': 1, 'opened': '09:05', 'note': 'API keys leaked in a public repo'},
]
# Work order: most severe first; among equals, the oldest first.
for t in sorted(tickets, key=lambda t: (t['sev'], t['opened'])):
    print(t['id'], f"S{t['sev']}", t['opened'], t['note'])`,
      output: 'T-44 S1 09:05 API keys leaked in a public repo\nT-42 S1 09:25 all result webhooks failing in production\nT-43 S2 08:50 one user missing data, workaround exists\nT-41 S3 09:10 docs question about pagination'
    },
    {
      heading: 'Workaround, escalate, ask, or close',
      body: md(
        '| Situation | Decision |',
        '|---|---|',
        '| Cause is in the customer’s request or config, and you can show the right one | **Fix** (tell them exactly what to change) |',
        '| Cause is ours or a vendor’s, but the customer can keep working another way | **Workaround** now + **escalate** the cause |',
        '| Cause is ours or a vendor’s and nothing works | **Escalate** now, with evidence; update the customer on a schedule |',
        '| You cannot tell yet: no request id, no timestamp, no environment | **More info**: ask for the specific missing items |',
        '| The product did what the docs say | **No action**: explain, link, and flag unclear docs |',
        '',
        'A workaround must be **safe**: it must not bypass a permission, expose data, or delete anything. "Give them admin for now" and "turn off signature checks" are not workarounds.',
        '',
        '**Guided rebuild.** For each row, invent one ticket from the P02 API cases that fits it.'
      )
    }
  ],
  mistakes: [
    'Working the queue in arrival order.',
    'Treating a leaked key or exposed PHI as low severity because nothing is down.',
    'Escalating without evidence ("customer says it is broken").',
    'Offering a workaround that bypasses a permission or a security check.',
    'Waiting to escalate an outage until you have the root cause. Escalate with what you know; keep investigating.'
  ],
  checks: [
    {
      prompt: 'A customer writes politely: "No rush, but since 8am none of our lab results have arrived by webhook." Severity, and first two actions?',
      answer: 'S1 or S2: every result for a production customer, for hours. Check whether it is just them (their endpoint failing? our delivery logs) or many customers (our side or the lab partner). If it is ours, escalate now with timestamps and delivery logs; tell the customer you are on it and when you will update. Politeness does not lower severity.'
    },
    {
      prompt: 'One end user is missing yesterday’s steps; the customer can trigger a manual resync, which works. Fix, workaround, or escalate?',
      answer: 'Workaround now (the resync), and escalate or investigate the cause if it may recur or affect others. Severity S3: one user, data recoverable.'
    }
  ]
}

const updates: Lesson = {
  id: 'ap-p08-updates',
  title: 'Writing a customer update and an internal escalation',
  thread: 'applied',
  minutes: 12,
  concept:
    'Two audiences, two documents. The customer update says what is known, what they can do now, and when they will hear next. The internal escalation gives an engineer everything needed to act without asking you a single question, with secrets and patient data removed.',
  mentalModel:
    'Customer: impact → known → do now → next update. Engineer: impact → environment → time window → ids → reproduction → evidence → suspected layer → tried → ask. Neither promises what you have not verified.',
  whyItMatters:
    'Writing is graded in almost every support round, and it is most of the real job. A vague update ("we are looking into it") costs trust; a vague escalation costs an engineer an hour.',
  sections: [
    {
      heading: 'Template: customer update',
      body: md(
        '```',
        'Hi <name>,',
        '',
        'What we see: <the impact in their words: what is failing, since when, for whom>.',
        'What we know: <facts only, e.g. "requests to /v1/results return 502 since 09:40 UTC">.',
        'What you can do now: <safe workaround, or "no action needed on your side">.',
        'What happens next: <who is working on it> and I will update you by <time + timezone>,',
        'or sooner if it changes.',
        '',
        '<your name>',
        '```',
        '',
        'Rules: no blame, no guesses stated as facts, no "fixed" until you verified it, a real time for the next update, and never a key, token or patient detail, even one they sent you.'
      )
    },
    {
      heading: 'Template: internal escalation',
      body: md(
        '```',
        'Title: <symptom> for <customer> since <time UTC> (<severity>)',
        'Impact: <who, how many, production or sandbox, data at risk?>',
        'Environment: <prod/sandbox, region, endpoint, SDK/version>',
        'Window: <first seen> to <last seen / ongoing> (UTC)',
        'IDs: <request/correlation ids, event ids, order ids> (no keys, no PHI)',
        'Reproduction: <exact steps or request, secrets replaced with <REDACTED>>',
        'Evidence: <log lines, status page, query results: quoted, redacted>',
        'Suspected layer: <client / our API / worker / third party> and why',
        'Tried: <what you checked and ruled out>',
        'Ask: <the decision or action you need, from whom>',
        'Customer told: <what they were told and when the next update is due>',
        '```'
      )
    },
    {
      heading: 'Worked example: vague → clear',
      body: md(
        '**Vague:** "Hi, we’re aware of some issues and the team is looking into it. Should be fixed soon!"',
        '',
        '**Clear:**',
        '',
        '```',
        'Hi Priya,',
        '',
        'What we see: since 09:40 UTC, result webhooks to your production endpoint',
        'have not been delivered. Your API calls are working.',
        'What we know: deliveries are queued on our side, not lost; this affects',
        'several customers, and engineering is working on it now.',
        'What you can do now: GET /v1/results?updated_since=2026-12-02T09:40:00Z',
        'returns the results the webhooks would have sent.',
        'What happens next: I will update you by 11:30 UTC, sooner if it changes.',
        '```',
        '',
        '**Guided rebuild.** Rewrite this from memory: "We found the bug, it was on your end, please fix your code." Keep it factual, kind, specific.'
      )
    }
  ],
  mistakes: [
    '"Should be fixed soon": a promise you cannot keep. Give the next update time instead.',
    'Pasting the customer’s request into an escalation with their API key or patient fields still in it.',
    'An escalation with no ids or timestamps, so the engineer has to ask you.',
    'Blaming the customer ("your code is wrong"). Say what to change.',
    'Time without a time zone.'
  ],
  checks: [
    {
      prompt: 'List the five things every internal escalation needs before an engineer can start.',
      answer: 'Impact (who, how many, prod?), time window in UTC, ids (request/correlation/event/order), a reproduction or the exact request (redacted), and evidence with your suspected layer and what you already ruled out. Plus the ask.'
    },
    {
      prompt: 'The customer pasted their full API key in the ticket. What do you do with it?',
      answer: 'Do not repeat it anywhere: replace it with <REDACTED> in notes and escalations. Tell the customer to rotate it because it was shared in a ticket, and follow the company’s process for removing it from the ticket system.'
    }
  ]
}

const interview: Lesson = {
  id: 'ap-p08-interview',
  title: 'The support-engineer interview: thinking aloud',
  thread: 'applied',
  minutes: 10,
  concept:
    'Troubleshooting rounds grade how you think, not only the answer: whether you clarify before diving in, form more than one hypothesis, look for evidence that separates them, verify, and communicate. Saying "I don’t know yet, here is how I’d find out" is a strong answer.',
  mentalModel:
    'A loop you say aloud: restate → clarify → hypotheses → cheapest check that separates them → result → narrow → fix or escalate → verify → summarise. Each step is one or two sentences.',
  whyItMatters:
    'Silence reads as stuck; guessing reads as careless. A clear loop lets the interviewer help you, and lets them give credit for a good process even when you run out of time.',
  sections: [
    {
      heading: 'Clarifying questions that earn credit',
      body: md(
        '- **Scope**: "Is it one user, one customer, or everyone? Since when?"',
        '- **Environment**: "Production or sandbox? Which region, which base URL?"',
        '- **Change**: "Did anything change: a deploy, a key rotation, a new integration?"',
        '- **Evidence**: "Do we have a request id, a timestamp, the full response body?"',
        '- **Expected**: "What did they expect to see, and where?"',
        '',
        'Two or three, not ten. Then say what you will assume if there is no answer.'
      )
    },
    {
      heading: 'Worked trace (synthetic): "The API returns 403 for one customer"',
      body: md(
        '> **Me:** "So one customer gets 403 Forbidden. Before I dig in: is it every call or one endpoint, and did it ever work?"',
        '> **Interviewer:** "Only `GET /v1/orgs/42/results`, and it worked yesterday."',
        '> **Me:** "403 means the key was recognised but is not allowed to do this, unlike 401, which is not recognised. So I’d think about two things: the key belongs to a different org than 42, or its role or scopes changed since yesterday. The cheapest check is the request log for that request id: which org and role did the key resolve to?"',
        '> **Interviewer:** "The key resolves to org 41."',
        '> **Me:** "Then they are calling another org’s resource; maybe they have two orgs and swapped keys. I would not grant access; I would tell them which org the key belongs to and ask them to use org 42’s key. I would verify by asking them for the next request id and checking it returns 200."',
        '',
        'Notice: clarify, define the term, two hypotheses, the cheapest separating check, a decision that respects permissions, and verification.'
      )
    },
    {
      heading: '"I don’t know yet"',
      body: md(
        'When you do not know, say what you do know and how you would find out:',
        '',
        '- "I’m not sure how your webhook retries are scheduled. I’d check the docs for the retry policy and the delivery log for this event id."',
        '- "I haven’t used that SDK. I’d reproduce with a plain HTTP request first, so the SDK is ruled in or out."',
        '',
        'Never invent a fact to fill the silence: invented evidence is a critical fail in this app and in real interviews.',
        '',
        '**Guided rebuild.** Pick any P02 case. Set a 5-minute timer and do the loop aloud, recording yourself. Listen back: did you clarify, give two hypotheses, and name a check?'
      )
    }
  ],
  mistakes: [
    'Jumping to a fix before restating the problem.',
    'Only one hypothesis, defended to the end.',
    'Asking ten clarifying questions and never starting.',
    'Bluffing about a tool or system you do not know.',
    'Ending without saying how you would verify, or what you would tell the customer.'
  ],
  checks: [
    {
      prompt: 'Ticket in the interview: "Data is missing." Give your first three clarifying questions.',
      answer: 'Which data (resource, user ids) and for what date range? Since when, and did it ever work? Production or sandbox, and do we have a request id or the exact request? (Scope, change, evidence.)'
    },
    {
      prompt: 'You realise halfway that your first hypothesis was wrong. What do you say?',
      answer: '"That rules out my first idea: the log shows the request reached us with a valid key. So it is not auth; the next candidate is the date filter. Let me check the query parameters." Say it plainly; changing your mind on evidence is the skill.'
    }
  ],
  resources: [
    { title: 'GitLab: customer support interviewing', url: 'https://handbook.gitlab.com/handbook/hiring/interviewing/customer-support-interviewing/', note: 'A real employer’s published guidance (not Junction’s). Note what they say they look for, then run one synthetic case aloud.' }
  ]
}

const signals: Lesson = {
  id: 'ap-p09-signals',
  title: 'Logs, metrics, and whose failure it is',
  thread: 'applied',
  minutes: 12,
  concept:
    'Production evidence comes in three kinds: logs (one line per event), metrics (counts and rates over time), and traces or correlation ids (one request followed across services). Together they tell you whether a failure is the client’s, the platform’s, or a third party’s.',
  mentalModel:
    'Follow one request id through the system. Where did it stop? Before reaching us (client, network), inside our service (platform), or when we called a partner (third party)? Then zoom out with metrics: one customer or everyone, since when?',
  whyItMatters:
    'Who acts next depends on whose failure it is: the customer changes a request, our engineers fix our code, or we escalate to a vendor and tell customers. Mixing these up wastes hours and sends the wrong message.',
  sections: [
    {
      heading: 'The words',
      body: md(
        '- **Log line**: one event with a timestamp and fields (`req=… status=…`).',
        '- **Correlation id / request id**: the same id on every log line for one request, across services.',
        '- **Metric**: a number over time: error rate, latency (p50/p95), queue depth.',
        '- **Status page**: a vendor’s or our own public statement of incidents.',
        '- **Client failure**: the request was wrong (4xx: bad key, bad body, no permission).',
        '- **Platform failure**: our service failed (5xx with no upstream involved).',
        '- **Third-party failure**: a partner we depend on failed or timed out (502/504, upstream named in the log).'
      )
    },
    {
      heading: 'Worked trace: classify each request',
      body: 'A rough first pass. Real logs need judgment (a 4xx can be our bug), but the shape is the same.',
      code: `logs = [
    '2026-12-02T14:00:01Z req=r-81 org=acme status=200 upstream=- ms=120',
    '2026-12-02T14:00:03Z req=r-82 org=acme status=401 upstream=- ms=8',
    '2026-12-02T14:00:04Z req=r-83 org=beta status=502 upstream=labco ms=10004',
    '2026-12-02T14:00:05Z req=r-84 org=gamma status=500 upstream=- ms=35',
    '2026-12-02T14:00:07Z req=r-85 org=beta status=502 upstream=labco ms=10002',
]

def parse(line):
    ts, *pairs = line.split()
    row = dict(p.split('=', 1) for p in pairs)
    row['ts'] = ts
    return row

def who_failed(row):
    status = int(row['status'])
    if status < 400:
        return 'ok'
    if status < 500:
        return 'client'          # the request was wrong: key, body, permission
    if row['upstream'] != '-':
        return 'third-party'     # we called a partner and it failed or timed out
    return 'platform'            # our own service failed

for row in map(parse, logs):
    print(row['req'], row['org'], row['status'], who_failed(row))`,
      output: 'r-81 acme 200 ok\nr-82 acme 401 client\nr-83 beta 502 third-party\nr-84 gamma 500 platform\nr-85 beta 502 third-party'
    },
    {
      heading: 'From one line to the whole picture',
      body: md(
        '1. Find the customer’s request id in the logs. Where did it stop?',
        '2. Check the metric: is the error rate up for everyone, one region, one partner, or just this customer?',
        '3. Check the status pages: ours and the partner’s. An empty status page early in an incident proves nothing.',
        '4. Check what changed: deploys, config, key rotations, partner announcements.',
        '5. Decide the owner: customer (fix their request), platform (escalate to engineering), third party (escalate to the vendor owner and update customers).',
        '',
        '**Guided rebuild.** Add a line with `status=504 upstream=labco` and one with `status=429`. Predict the classification, then run it.'
      )
    }
  ],
  mistakes: [
    'Judging by one log line instead of following the request id.',
    'Calling it a vendor outage because the vendor is a convenient culprit, without an upstream error in the logs.',
    'Assuming every 4xx is the customer’s fault: a deploy can start rejecting valid requests.',
    'Trusting an all-green status page in the first minutes of an incident.'
  ],
  checks: [
    {
      prompt: 'Three customers report 502s since 10:05 UTC. Logs show `upstream=labco ms=10003` on every failure; other endpoints are fine. Whose failure, and who acts?',
      answer: 'Third party: our calls to labco time out at ~10 s. Escalate to whoever owns the labco relationship and to engineering (to confirm timeouts/retries and protect our service), update affected customers with the scope and next update time. The customers cannot fix it.'
    },
    {
      prompt: 'One customer gets 400 "invalid date" since this morning’s deploy; nothing changed on their side. Client or platform?',
      answer: 'Probably platform: a 4xx after our deploy, with an unchanged client, suggests we started rejecting valid input. Compare their request with the docs; if it matches the docs, escalate as a regression with the deploy time and request ids.'
    }
  ]
}

const timeAndPermissions: Lesson = {
  id: 'ap-p09-time-and-permissions',
  title: 'Time zones and permissions in tickets',
  thread: 'applied',
  minutes: 10,
  concept:
    'Two quiet causes of "missing" or "broken": time zones (the customer’s evening is tomorrow in UTC) and permissions (the key or user is not allowed, which is correct behaviour). Both look like bugs and usually are not.',
  mentalModel:
    'Time: store and compare in UTC; convert at the edges. A "day" depends on whose midnight. Permissions: authentication is who you are (401); authorization is what you may do (403). A 403 is the system working: the fix is the right grant from the right person, never a bypass.',
  whyItMatters:
    'Health data is time-series and multi-tenant. Many tickets are a date-range question or an access question; answering them correctly, and safely, is a big part of the job.',
  sections: [
    {
      heading: 'Worked trace: the reading that "disappeared"',
      body: 'A 9:30 pm reading in New York is already the next day in UTC, so a query for "Dec 2" by UTC day does not include it.',
      code: `from datetime import datetime, timezone, timedelta

# The customer's clinic is in New York (UTC-5 in December). A reading at 9:30 pm local...
local = datetime(2026, 12, 2, 21, 30, tzinfo=timezone(timedelta(hours=-5)))
utc = local.astimezone(timezone.utc)
print('local:', local.isoformat())
print('UTC:  ', utc.isoformat())
print('UTC calendar day:', utc.date())`,
      output: 'local: 2026-12-02T21:30:00-05:00\nUTC:   2026-12-03T02:30:00+00:00\nUTC calendar day: 2026-12-03'
    },
    {
      heading: 'Time-zone checklist for a ticket',
      body: md(
        '- What time zone are the customer’s dates in? Are the API’s date parameters UTC days or local days? (Read the docs.)',
        '- Does the timestamp carry an offset (`Z`, `-05:00`) or is it naive?',
        '- Daylight saving: New York is UTC-5 in winter, UTC-4 in summer.',
        '- Write every time in tickets and escalations with its zone, preferably UTC.'
      )
    },
    {
      heading: 'Permissions: what you may and may not do',
      body: md(
        '- **401**: no key, bad key, wrong environment’s key. Fix: the right credential.',
        '- **403**: known caller, not allowed (wrong tenant/org, missing role or scope). Fix: the account’s **admin** grants the role, or the caller uses the right org’s key.',
        '- **Never**: grant access because someone asked in a ticket, share data across tenants, give out another user’s key, or tell a customer to disable a check. Verify who is asking and route the request to someone with authority in **their** organisation.',
        '',
        '**Guided rebuild.** Convert 11:15 pm Los Angeles (UTC-8) on Dec 31 to UTC. Which UTC day and year is it? Then explain 401 vs 403 in two sentences.'
      )
    }
  ],
  mistakes: [
    'Comparing a local date to a UTC date and calling the difference "missing data".',
    'Writing "at 3pm" in an escalation with no time zone.',
    'Treating 403 as a bug to work around.',
    'Granting access because the requester sounds senior or urgent.'
  ],
  checks: [
    {
      prompt: 'A London customer (UTC+0 in December) and a New York customer both query "Dec 2" by UTC day. Who is more likely to report missing evening data, and why?',
      answer: 'New York: their evening (after 7 pm local, UTC-5) falls on Dec 3 in UTC, so it is outside the Dec 2 UTC range. London’s local day matches UTC in December.'
    },
    {
      prompt: 'A user emails: "I’m the new CTO, please give me admin on our org, our admin is on leave." What do you do?',
      answer: 'Do not grant it from the ticket. Follow the account-recovery or ownership-change process: verify through the existing owner or a documented verification path. Explain kindly why, and what they can do. Bypassing a permission on request is a critical fail.'
    }
  ]
}

const safeHandling: Lesson = {
  id: 'ap-p09-safe-handling',
  title: 'Redaction, dependency failures, and safe mitigation',
  thread: 'applied',
  minutes: 12,
  concept:
    'In production, how you act matters as much as what you find. Redact secrets and patient data before anything leaves your hands. When a dependency fails, contain the damage. Prefer mitigations that are reversible and do not touch data.',
  mentalModel:
    'Before you paste, scrub. Before you change, ask "can I undo this?". Before you say fixed, verify. A safe mitigation stops the harm (pause, retry later, reroute, roll back) without deleting or rewriting records.',
  whyItMatters:
    'In health tech a support engineer handles PHI (protected health information: anything that ties health data to a person). A leaked key or a pasted patient record is a security incident, not a typo. Interviewers test whether you notice.',
  sections: [
    {
      heading: 'What counts as sensitive',
      body: md(
        '- **Secrets**: API keys, bearer tokens, webhook signing secrets, passwords, link tokens.',
        '- **PHI / personal data**: names, dates of birth, addresses, phone, email, medical record numbers, test results tied to a person.',
        '- **Safe to share internally**: request ids, correlation ids, event ids, order ids, timestamps, status codes, your company’s user ids (when they carry no personal data).',
        '',
        'Escalate with ids, not identities: "order `ord_7Q2`, user `usr_19`" not "Dana Reyes, born 1984".'
      )
    },
    {
      heading: 'Worked trace: scrub a log line before escalating',
      code: `import re

SENSITIVE = {'api_key', 'token', 'patient', 'dob', 'mrn'}

def redact(line):
    out = []
    for part in line.split():
        key, sep, value = part.partition('=')
        out.append(f'{key}=[REDACTED]' if sep and key in SENSITIVE else part)
    line = ' '.join(out)
    # Keys pasted on their own, outside key=value pairs.
    return re.sub(r'sk_(live|test)_\\w+', r'sk_\\1_[REDACTED]', line)

draft = 'req=r-311 status=401 api_key=sk_live_9fQ2xLmA81 patient=Dana_Reyes dob=1984-03-07'
print(redact(draft))
print(redact('they pasted sk_test_Zr41k9 in the chat'))`,
      output: 'req=r-311 status=401 api_key=[REDACTED] patient=[REDACTED] dob=[REDACTED]\nthey pasted sk_test_[REDACTED] in the chat',
      body: 'Code helps, but read the result yourself: a script misses a name written in free text.'
    },
    {
      heading: 'Dependency failures and safe mitigation',
      body: md(
        'When a partner (a lab, a device vendor, a payment provider) fails:',
        '',
        '1. **Confirm** it is them: upstream errors or timeouts in our logs, their status page, more than one customer.',
        '2. **Contain**: bounded retries with backoff (not a retry storm), queue work for later, show a clear status to customers instead of an error loop.',
        '3. **Escalate** to the vendor owner with times and ids; tell affected customers what is delayed and that nothing is lost (only if true).',
        '4. **Recover**: when it is back, replay the queued work idempotently (no duplicates) and verify with data.',
        '',
        'Safe vs unsafe mitigations:',
        '',
        '| Safe (reversible) | Unsafe |',
        '|---|---|',
        '| Pause a job, retry later, roll back a deploy, raise a timeout a little | Delete "stuck" records, edit production data by hand |',
        '| Replay events by id, idempotently | Replay everything and hope duplicates are ignored |',
        '| Ask the customer to rotate a leaked key | Disable signature checks or auth "temporarily" |',
        '',
        '**Guided rebuild.** Extend `redact` to catch `Authorization: Bearer …`. Then list three ids you would keep in an escalation.'
      )
    }
  ],
  mistakes: [
    'Quoting the customer’s message, key and all, in an escalation or reply.',
    'Including a patient name to "help engineering find it" when an id would do.',
    'Retrying a failing dependency in a tight loop, making the outage worse.',
    'Deleting stuck records to clear an error, losing data you cannot recover.',
    'Telling customers "no data was lost" before anyone checked.'
  ],
  checks: [
    {
      prompt: 'Your escalation draft contains: `patient=J. Okafor dob=1990-05-14 order=ord_88 req=r-912 key=sk_live_…`. What stays and what goes?',
      answer: 'Keep `order=ord_88` and `req=r-912` (ids, no personal data). Remove the name, date of birth and key. Also tell the customer to rotate the key if they shared it in the ticket.'
    },
    {
      prompt: 'A lab partner is down; 400 orders are stuck in "submitted". An engineer suggests deleting them so customers can resubmit. Your view?',
      answer: 'Unsafe: deleting loses history and can create duplicates at the lab when it recovers. Safer: leave them, queue retries with backoff, tell customers they are delayed, and when the partner recovers, resubmit or reconcile by order id and verify each order’s state.'
    }
  ]
}

export const LESSONS_C: { unitId: string; lesson: Lesson }[] = [
  { unitId: 'p08', lesson: junction },
  { unitId: 'p08', lesson: readingDocs },
  { unitId: 'p08', lesson: severity },
  { unitId: 'p08', lesson: updates },
  { unitId: 'p08', lesson: interview },
  { unitId: 'p09', lesson: signals },
  { unitId: 'p09', lesson: timeAndPermissions },
  { unitId: 'p09', lesson: safeHandling }
]
