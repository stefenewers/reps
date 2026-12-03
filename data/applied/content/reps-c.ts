import type { Section } from '@/lib/types'
import { choice, code, explain, output, t } from '@/data/exercises/build'

/**
 * Micro-reps for P08 (product and support) and P09 (production awareness): severity, next owner, workaround vs
 * escalation, queue order, writing updates, failure ownership, redaction, UTC days, safe mitigation. All synthetic.
 */

const p08: Section = {
  id: 'ap-p08-reps-a',
  title: 'Product and support: judgment reps',
  summary: 'Severity, owner, workaround vs escalation, queue order, and clear written updates.',
  exercises: [
    choice({
      id: 'ap-p08-pick-severity',
      title: 'Pick the severity',
      skills: ['support_comms'],
      minutes: 2,
      prompt: md(
        'A customer writes at 11:05 UTC:',
        '',
        '> "Hi! Small thing, no rush. Since about 8 this morning none of our patients’ lab results have shown up in our app. Thanks!"',
        '',
        'They are a production customer with ~2,000 patients. Which severity is right?'
      ),
      options: [
        'S4: they said "no rush", so it is a low-priority question',
        'S3: one customer, so it is minor',
        'S1/S2: every result for a production customer for 3 hours; clinicians may be waiting on results',
        'Cannot tell: ask them how urgent it is before doing anything'
      ],
      answer: 2,
      explanation: 'Severity comes from scope × harm × time, not tone. All results for a production health customer, for hours, is high severity. Start checking whether it is just them (their endpoint) or many customers (our side or the lab).'
    }),
    choice({
      id: 'ap-p08-next-owner',
      title: 'Who owns the next step?',
      skills: ['support_comms', 'debug_workflow'],
      minutes: 2,
      prompt: md(
        'Evidence for a ticket:',
        '',
        '```',
        '09:14:02Z req=r-5512 org=kestrel POST /v1/orders status=422',
        'body: {"errors": [{"field": "patient.date_of_birth", "message": "must be YYYY-MM-DD"}]}',
        'request body (redacted): {"patient": {"date_of_birth": "03/07/1984", ...}}',
        '```',
        '',
        'Who acts next?'
      ),
      options: [
        'Our engineering team: the API rejected a valid order',
        'The customer: they send the date in the wrong format; show them the expected format',
        'The lab partner: orders are failing downstream',
        'Nobody: close the ticket as working as designed without replying'
      ],
      answer: 1,
      explanation: 'The 422 names the field and the expected format, and the request shows a US-style date. The customer changes their request; you reply with the exact field and format (and still reply, kindly).'
    }),
    choice({
      id: 'ap-p08-workaround-or-escalate',
      title: 'Workaround or escalate?',
      skills: ['support_comms'],
      minutes: 2,
      prompt: md(
        'Since our deploy at 08:55 UTC, `GET /v1/results?updated_since=…` ignores the filter and returns every result. Customers’ nightly syncs are slow but correct. `GET /v1/results?cursor=…` paging still works. What do you do?'
      ),
      options: [
        'Nothing: syncs are still correct',
        'Workaround only: tell customers to page through everything',
        'Escalate the regression with the deploy time and request ids, and give affected customers the safe workaround meanwhile',
        'Roll back the deploy yourself'
      ],
      answer: 2,
      explanation: 'It is our regression, so it needs an owner in engineering (escalate with evidence). Customers can keep working, so offer the workaround in parallel. Rolling back is engineering’s decision, not support’s.'
    }),
    choice({
      id: 'ap-p08-queue-order',
      title: 'Which ticket first?',
      skills: ['support_comms'],
      minutes: 3,
      prompt: md(
        'Your queue at 10:00 UTC:',
        '',
        '- **A** (08:10) "How do I filter results by date?"',
        '- **B** (09:40) "We pushed our production API key to a public GitHub repo an hour ago. What should we do?"',
        '- **C** (09:20) "One user is missing yesterday’s steps; a manual resync fixed it."',
        '- **D** (09:55) "Feature request: CSV export."',
        '',
        'What do you work first?'
      ),
      options: ['A: it is the oldest', 'B: a leaked production key is an active security risk', 'C: data is missing', 'D: it is the newest and quickest'],
      answer: 1,
      explanation: 'A leaked production key exposes data right now. Help them revoke and rotate it immediately and follow the security process. Then the rest, by severity and age.'
    }),
    explain({
      id: 'ap-p08-rewrite-update',
      title: 'Rewrite a vague update',
      skills: ['support_comms'],
      minutes: 5,
      prompt: md(
        'Rewrite this customer update. It is now 10:15 UTC. The facts:',
        '',
        '- Webhook deliveries to all customers in the US region have been delayed since 09:40 UTC.',
        '- Nothing is lost: they are queued. Engineering is on it.',
        '- `GET /v1/results?updated_since=` works.',
        '',
        '> "Hey, we’re seeing some issues on our end, team’s on it, should be fixed soon. Sorry!"'
      ),
      rubric: [
        'States the impact concretely: webhook deliveries delayed since 09:40 UTC',
        'States what is known without guessing the cause: queued on our side, not lost; engineering working on it',
        'Gives the safe workaround: poll GET /v1/results?updated_since=2026-…T09:40:00Z',
        'Promises a next update at a specific time with a time zone, not a fix time',
        'No blame, no "should be fixed soon", short'
      ]
    }),
    explain({
      id: 'ap-p08-clarify-questions',
      title: 'Clarifying questions for "data is missing"',
      skills: ['support_comms', 'debug_workflow'],
      minutes: 4,
      prompt: 'An interviewer gives you the ticket: "Some of our users’ heart-rate data is missing." Say (or write) your first three clarifying questions and what you would assume if you get no answer. Then name the first piece of evidence you would look at.',
      rubric: [
        'Asks about scope: which users (ids), how many, which data and date range',
        'Asks about time and change: since when, did it ever work, anything changed (deploy, key, provider)',
        'Asks about environment and evidence: production or sandbox, a request id or the exact request and response',
        'States a reasonable assumption if unanswered, and names a concrete first check (events for one affected user, or the request log by id)'
      ]
    })
  ]
}

const p09: Section = {
  id: 'ap-p09-reps-a',
  title: 'Production awareness reps',
  summary: 'Whose failure is it, what is sensitive, UTC days, and safe mitigation.',
  exercises: [
    choice({
      id: 'ap-p09-whose-failure',
      title: 'Client, platform or third party?',
      skills: ['debug_workflow', 'integrations'],
      minutes: 2,
      prompt: md(
        'Three customers report errors. Logs for their failed requests:',
        '',
        '```',
        '10:05:11Z req=r-71 org=acme  GET /v1/results status=502 upstream=northlab ms=10003',
        '10:05:40Z req=r-72 org=beta  GET /v1/results status=502 upstream=northlab ms=10001',
        '10:06:02Z req=r-73 org=gamma GET /v1/users   status=200 upstream=-        ms=41',
        '```',
        '',
        'Whose failure is the 502?'
      ),
      options: ['Client: their requests are malformed', 'Platform: our API is down', 'Third party: our calls to the northlab partner time out at ~10 s', 'Network: the customers’ internet is down'],
      answer: 2,
      explanation: 'Only calls that go to the northlab upstream fail, each after ~10 s (a timeout), across customers, while other endpoints work. That points at the partner; escalate to its owner and tell customers.'
    }),
    choice({
      id: 'ap-p09-spot-sensitive',
      title: 'Spot what must not be sent',
      skills: ['support_comms'],
      minutes: 2,
      prompt: md(
        'Your escalation draft:',
        '',
        '```',
        'Customer: Harbor Clinics (org_311), production',
        'Request: req=r-9012 at 2026-12-02T14:03:11Z, POST /v1/orders -> 500',
        'Header: Authorization: Bearer hk_live_Pz81QmT0',
        'Patient: Ana Ruiz, DOB 1988-02-14, order ord_7Q2',
        '```',
        '',
        'Which lines must change before it is sent?'
      ),
      options: [
        'None: engineering is internal, so everything is fine',
        'The Header line (a live key) and the Patient line’s name and DOB; keep org_311, r-9012, ord_7Q2 and the timestamp',
        'Only the Customer line: the customer’s name is private',
        'All of it: escalations should not include ids'
      ],
      answer: 1,
      explanation: 'Keys and PHI (name, date of birth) never go into escalations, even internal ones. Ids and timestamps are exactly what engineers need. Also ask the customer to rotate the key if they sent it to you.'
    }),
    code({
      id: 'ap-p09-redact',
      title: 'Redact a log line',
      skills: ['support_comms'],
      minutes: 5,
      prompt: md(
        'Write `redact(line)`. A line is space-separated `key=value` parts (other words may appear too). Replace the **value** of any part whose key is `api_key`, `token`, `patient` or `dob` with `[REDACTED]`. Keep every other part exactly as it is, in order.',
        '',
        '`redact("req=r-1 api_key=hk_live_9 status=401")` → `"req=r-1 api_key=[REDACTED] status=401"`',
        '',
        'A line with nothing sensitive comes back unchanged:',
        '',
        '`redact("req=r-2 status=200")` → `"req=r-2 status=200"`'
      ),
      starterCode: 'def redact(line):\n    pass\n',
      solution: `SENSITIVE = {'api_key', 'token', 'patient', 'dob'}


def redact(line):
    out = []
    for part in line.split(' '):
        key, sep, _ = part.partition('=')
        out.append(key + '=[REDACTED]' if sep and key in SENSITIVE else part)
    return ' '.join(out)
`,
      tests: [
        t.eq('redact("req=r-1 api_key=hk_live_9 status=401")', '"req=r-1 api_key=[REDACTED] status=401"'),
        t.eq('redact("patient=Ana_Ruiz dob=1988-02-14 order=ord_7Q2")', '"patient=[REDACTED] dob=[REDACTED] order=ord_7Q2"'),
        t.eq('redact("token=abc retried twice")', '"token=[REDACTED] retried twice"'),
        t.hidden('redact("req=r-2 status=200")', '"req=r-2 status=200"'),
        t.hidden('redact("my_api_key_note=keep api_key=x")', '"my_api_key_note=keep api_key=[REDACTED]"')
      ]
    }),
    output({
      id: 'ap-p09-utc-day',
      title: 'Which UTC day?',
      skills: ['integrations'],
      minutes: 2,
      prompt: 'A clinic in Los Angeles (UTC-8 in December) records a reading at 11:15 pm on Dec 31. What does this print?',
      code: `from datetime import datetime, timezone, timedelta

local = datetime(2026, 12, 31, 23, 15, tzinfo=timezone(timedelta(hours=-8)))
utc = local.astimezone(timezone.utc)
print(utc.date(), utc.strftime('%H:%M'))`,
      expectedOutput: '2027-01-01 07:15'
    }),
    choice({
      id: 'ap-p09-safe-mitigation',
      title: 'Choose the safe mitigation',
      skills: ['integrations', 'support_comms'],
      minutes: 2,
      prompt: 'A lab partner has been down for an hour. 400 orders are stuck in `submitted` and the retry worker is hammering the partner every second. Which mitigation is safe?',
      options: [
        'Delete the stuck orders so customers can resubmit them',
        'Mark the stuck orders as failed in the database by hand',
        'Slow the retries with backoff (or pause them), keep the orders, tell customers results are delayed, and replay by order id when the partner recovers',
        'Disable the partner’s response validation so whatever comes back is accepted'
      ],
      answer: 2,
      explanation: 'Reversible and data-preserving: back off, keep records, communicate, replay idempotently. Deleting or hand-editing data and switching off checks are unsafe production changes.'
    }),
    explain({
      id: 'ap-p09-escalation-note',
      title: 'Write the escalation',
      skills: ['support_comms', 'debug_workflow'],
      minutes: 6,
      prompt: md(
        'Write an internal escalation from these facts. Leave out anything that should not be in it.',
        '',
        '- Customer Brightpath (org_204), production, US region.',
        '- Since 09:40 UTC, `GET /v1/results` returns 503 for them and at least two other orgs (org_118, org_377). EU is fine.',
        '- Request ids: r-7781 (09:41:02Z), r-7790 (09:44:15Z).',
        '- Deploy log: results-service v2.14 deployed to US at 09:37 UTC.',
        '- Log line: `results-service: connection pool exhausted (max=20)`.',
        '- The customer’s email included their API key and a patient’s name.'
      ),
      rubric: [
        'Title with symptom, scope, start time in UTC and a severity',
        'Impact: several production orgs in the US region, EU unaffected',
        'Ids and timestamps (r-7781, r-7790, org ids) and the quoted log line',
        'Suspected layer stated as a suspicion: correlates with the 09:37 deploy, not proven',
        'A clear ask (on-call to assess rollback) and what the customer was told / next update time',
        'No API key and no patient name anywhere'
      ]
    })
  ]
}

function md(...lines: string[]) {
  return lines.join('\n')
}

export const REPS_C: { unitId: string; section: Section }[] = [
  { unitId: 'p08', section: p08 },
  { unitId: 'p09', section: p09 }
]
