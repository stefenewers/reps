/**
 * Live debugging (on your own laptop): the Pulse API lab (labs/pulse-api). The ticket, logs and reproduction come from
 * the lab's own bug files, so Reps and `python reps.py start NN` always show the same thing. This file adds what an
 * interviewer brings: a briefing, answers to clarifying questions, nudges, hints, and the debrief.
 *
 * Formats modelled on public reports of live debugging rounds (Junction, GitLab, PostHog, Stripe): 45-60 minutes, your
 * own editor and terminal, a running service, reproduce first, hypotheses out loud, smallest fix, a regression test, a
 * customer update. Everything is synthetic: no company's real interview question.
 */
import b01 from '@/labs/pulse-api/.reps/bugs/01/bug.json'
import b02 from '@/labs/pulse-api/.reps/bugs/02/bug.json'
import b03 from '@/labs/pulse-api/.reps/bugs/03/bug.json'
import b04 from '@/labs/pulse-api/.reps/bugs/04/bug.json'
import b05 from '@/labs/pulse-api/.reps/bugs/05/bug.json'
import b06 from '@/labs/pulse-api/.reps/bugs/06/bug.json'
import b07 from '@/labs/pulse-api/.reps/bugs/07/bug.json'
import b08 from '@/labs/pulse-api/.reps/bugs/08/bug.json'

export type HelpLevel = 'guided' | 'prompted' | 'interview'

export interface LiveQuestion {
  /** Words that match a typed question (lowercase). */
  keys: string[]
  /** How the question reads when listed (guided level). */
  ask: string
  answer: string
}

export interface LiveBug {
  id: string
  slug: string
  title: string
  level: 1 | 2 | 3
  ticket: string
  logs: string
  repro: string
  /** What the interviewer says before the clock starts. */
  briefing: string
  questions: LiveQuestion[]
  hints: [string, string, string]
  rootCause: { file: string; summary: string }
  fix: string
  /** A model customer update. */
  update: string
  /** What a strong candidate does and says (shown in the debrief). */
  strong: string[]
  /** Follow-ups the interviewer asks after the fix: answer them out loud. */
  probes: string[]
}

type BugFile = { id: string; slug: string; title: string; level: number; ticket: string; logs: string; repro: string }
const FILES: Record<string, BugFile> = Object.fromEntries([b01, b02, b03, b04, b05, b06, b07, b08].map((b) => [b.id, b as BugFile]))

/** Answers every interviewer gives, whatever the bug. */
export const COMMON_QUESTIONS: LiveQuestion[] = [
  { keys: ['google', 'docs', 'search', 'documentation', 'stack overflow'], ask: 'Can I use docs and search?', answer: 'Yes. Docs and search are fine; say what you are looking up and why.' },
  { keys: ['ai', 'copilot', 'chatgpt', 'claude', 'llm'], ask: 'Can I use AI tools?', answer: 'Not in this session. Some interviews allow it; this one tests how you reason.' },
  { keys: ['print', 'log', 'debugger', 'pdb', 'breakpoint'], ask: 'Can I add prints or use a debugger?', answer: 'Yes, anything you would do on the job. Tell me what you expect to see before you run it.' },
  { keys: ['production', 'prod', 'real data', 'live'], ask: 'Is this production?', answer: 'It is a local copy with demo data. Treat customer data as real: no pasting it anywhere.' },
  { keys: ['test', 'pytest', 'suite'], ask: 'Are there tests I can run?', answer: 'Yes, `pytest -q`. They all pass right now, which tells you something about coverage.' },
  { keys: ['time', 'how long', 'minutes'], ask: 'How much time do I have?', answer: 'Sixty minutes, including the customer update. A good stopping point beats an unfinished rewrite.' }
]

const L = (id: string) => FILES[id]

export const LIVE_BUGS: LiveBug[] = [
  {
    ...L('01'),
    level: 1,
    briefing: 'Priya from Northwind says their weekly report job gets a 500 for one user. I am the engineer on call with you. Start wherever you like; talk me through it.',
    questions: [
      { keys: ['which user', 'user id', 'other users', 'everyone'], ask: 'Is it only this user?', answer: 'Only user 4 as far as they know. The same job works for everyone else.' },
      { keys: ['when', 'started', 'thursday', 'change', 'deploy'], ask: 'Did anything change recently?', answer: 'No deploys this week. The job has run unchanged for months.' },
      { keys: ['range', 'dates', 'nov 20', 'smaller'], ask: 'Does a smaller date range work?', answer: 'Priya says Nov 20 to Nov 25 works. Nov 20 to Nov 27 fails.' },
      { keys: ['request id', 'rid', 'logs', 'traceback'], ask: 'Do we have logs for the failing request?', answer: 'Yes: the traceback in the ticket is from request 7d2e90b1.' }
    ],
    hints: [
      'The range that fails includes Nov 26 and Nov 27; the one that works does not. What is different about those days for this user?',
      'Read the traceback bottom up: which value is None, and where does it come from?',
      'A day with no heart-rate readings is real (the watch was charging). The average should skip missing readings, and be null when there are none.'
    ],
    rootCause: { file: 'app/service.py, daily_activity()', summary: 'Samples without a heart rate (watch off the wrist) are stored as null. The daily average sums the list without skipping None, so any day with a missing reading raises TypeError and the whole request is a 500.' },
    fix: 'Average only the readings that exist: `hrs = [h for h in d["heart_rate"] if h is not None]`, and return null when the list is empty. Do not drop the day: steps and distance are still real.',
    update: 'Hi Priya, thanks for the request id, it took us straight to it. Days where a user wore no watch for part of the day (no heart-rate readings) made our activity endpoint fail instead of returning a null average. User 4 had one such day, Nov 26. It is fixed: those days now return steps and distance as normal with avg_heart_rate null. No data was lost, and you can re-run the report now. Sorry for the disruption before Monday.',
    strong: [
      'Reproduced the 500 with the exact request before opening any file.',
      'Narrowed with the date range: "Nov 20-25 works, 20-27 fails, so something on the 26th or 27th."',
      'Read the traceback to the line, then checked the data: "there are null heart rates on Nov 26."',
      'Fixed the average, kept the day, and asked "is null the right output, or zero?" (null: zero would be a false reading).',
      'Added a test with a null-only day and a mixed day.'
    ],
    probes: ['Why null and not 0 for the average?', 'Where else do we use heart_rate that could fail the same way?', 'How would you have found this if there was no traceback in the logs?']
  },
  {
    ...L('02'),
    level: 1,
    briefing: 'Marcus at Northwind says the weekly export is missing Sundays. No errors anywhere. Over to you.',
    questions: [
      { keys: ['all users', 'every user', 'which user'], ask: 'Is it every user?', answer: 'Every user they checked.' },
      { keys: ['inclusive', 'docs', 'documented', 'exclusive'], ask: 'What do our docs promise?', answer: 'The docs say: "start and end are inclusive dates, in the user\'s time zone."' },
      { keys: ['single day', 'one day', 'same day'], ask: 'What does a single-day request return?', answer: 'An empty list, every time.' },
      { keys: ['error', 'status', '500', 'logs'], ask: 'Any errors in the logs?', answer: 'None. Every call is a 200.' }
    ],
    hints: [
      'A single-day request (start = end) returns nothing. What comparison would make that happen?',
      'Find where the requested range is applied to each day in app/service.py.',
      'Compare the comparison operators with "inclusive" in the docs.'
    ],
    rootCause: { file: 'app/service.py, daily_activity()', summary: 'The range filter uses `day < end` instead of `day <= end`, so the end date is always excluded. A single-day range is therefore empty.' },
    fix: 'Make the upper bound inclusive: `first <= day <= last`. Add tests for a two-day range and a single-day range.',
    update: 'Hi Marcus, you were right: the end date of every range was being left out, so weekly exports were missing the last day and single-day requests came back empty. That is fixed, and ranges are inclusive at both ends as documented. Please re-run any exports from the past weeks to fill in the missing days; the data was always stored correctly.',
    strong: [
      'Turned the report into a minimal reproduction: start = end = 2026-11-30.',
      'Read the docs first to settle what "correct" is (inclusive).',
      'Found the comparison quickly by following the route to the service.',
      'Mentioned that past exports are affected and the customer should re-run them.'
    ],
    probes: ['How would you tell the customer which past exports to re-run?', 'Why did our tests not catch this?', 'Are there other endpoints that take a date range?']
  },
  {
    ...L('03'),
    level: 2,
    briefing: 'Dana, a PM at Northwind, says distances look broken for some patients. Clinicians see this. Take it from here.',
    questions: [
      { keys: ['which', 'how many', 'some', 'patients', 'users'], ask: 'Which users are affected?', answer: 'Dana thinks only people who connected last week. User 5 is one; user 4 looks fine.' },
      { keys: ['steps', 'calories', 'other fields'], ask: 'Are steps and calories right?', answer: 'Steps look normal. Nobody checked calories.' },
      { keys: ['changelog', 'fitlink', 'provider', 'change', 'version'], ask: 'Did Fitlink change anything?', answer: 'Their public changelog is in the logs section of the ticket.' },
      { keys: ['raw', 'database', 'stored', 'sqlite'], ask: 'Can I look at the stored data?', answer: 'Yes: `sqlite3 pulse.db` or Python. Samples are stored in metres.' }
    ],
    hints: [
      'Compare one sample for user 4 and user 5 in the database: how big is distance_m?',
      'Fitlink sends a unit with every sample. Where do we read it?',
      'app/providers/fitlink.py normalize() and app/units.py.'
    ],
    rootCause: { file: 'app/providers/fitlink.py, normalize()', summary: 'Fitlink v2.4 sends distance in kilometres for new connections and says so in the `unit` field. We ignored the unit and stored the number as metres, so new connections were 1,000 times too small.' },
    fix: 'Convert with the unit the provider sends: `units.m_from_provider(raw["distance"]["value"], raw["distance"]["unit"])`. Then the stored data for affected users must be re-synced or corrected: the fix alone does not repair rows already written.',
    update: 'Hi Dana, thanks for the clear example. Fitlink started sending distance in kilometres for newly connected watches on Nov 20, and we were reading those values as metres, so distances were 1,000 times too small for those patients. Steps and calories were not affected. We have fixed the conversion and are re-processing the affected patients\' data now; I will confirm when it is done (today). Nothing needs to change on your side.',
    strong: [
      'Compared an affected and an unaffected user side by side.',
      'Went to the raw stored value before reading code: "distance_m is 5.8 for user 5 and 5800 for user 4."',
      'Read the provider changelog and connected it to the unit field.',
      'Said out loud that existing rows are still wrong and need a backfill, and kept the customer update honest about it.'
    ],
    probes: ['How do you fix the rows already stored?', 'How would you find every affected user?', 'What would stop the next unit change from slipping through?']
  },
  {
    ...L('04'),
    level: 2,
    briefing: 'Northwind\'s roster sync is two users short every night. No errors. Let\'s find out why.',
    questions: [
      { keys: ['which', 'missing', 'same ones'], ask: 'Which users are missing?', answer: 'nw_0051 and nw_0102, every night.' },
      { keys: ['limit', 'page size', '50', 'different'], ask: 'Does the page size matter?', answer: 'They use 50. They have not tried another size.' },
      { keys: ['cursor', 'unchanged', 'modify', 'their code'], ask: 'Could their client be changing the cursor?', answer: 'They pass next_cursor back unchanged. You can check what it decodes to.' },
      { keys: ['count', 'total', 'how many'], ask: 'How many users do they have?', answer: '120 Northwind users, nw_0001 to nw_0120.' }
    ],
    hints: [
      'Page through yourself with limit=50 and print the first and last id of each page.',
      'Decode a next_cursor (it is base64): which id does it point at, and is that the last id on the page?',
      'list_users fetches limit + 1 rows to know if there is more. Which row should the cursor point to?'
    ],
    rootCause: { file: 'app/service.py, list_users()', summary: 'The service fetches one extra row to know whether another page exists, then builds next_cursor from that extra row instead of the last row it returned. The next page starts after the extra row, so one user is skipped at every page boundary.' },
    fix: 'Build the cursor from the last row on the page: `pagination.encode(page[-1]["id"])`. Test with several pages, including an exact multiple of the page size.',
    update: 'Hi Priya, thanks, your list of missing users made this quick. Our pagination skipped one user at each page boundary (the first user of every page after the first), which is why nw_0051 and nw_0102 were always missing. It is fixed; no code change is needed on your side, and tonight\'s sync will include all 120 users. No user data was affected, only the listing.',
    strong: [
      'Reproduced with the customer\'s exact page size and counted the results.',
      'Looked at page boundaries: "the missing ids are always the first of a page."',
      'Decoded the cursor instead of guessing.',
      'Tested an exact multiple of the page size, where off-by-one bugs like to hide.'
    ],
    probes: ['Why fetch limit + 1 rows at all?', 'What happens if a user is deleted between two page requests?', 'Would offset pagination have had this problem?']
  },
  {
    ...L('05'),
    level: 3,
    briefing: 'Sam, the support lead at Acme Fitness, flagged a "weird user" in their admin tool. They think it is a test account. Treat it as you would on the job.',
    questions: [
      { keys: ['whose', 'nw_0004', 'which team', 'northwind'], ask: 'Whose user is nw_0004?', answer: 'Not Acme\'s. You can check which team owns it in the database.' },
      { keys: ['other endpoints', 'activity', 'data', 'see more'], ask: 'Could they see more than the profile?', answer: 'Their logs show a call to /v1/users/7/activity right after. Find out what it returned.' },
      { keys: ['escalate', 'security', 'incident', 'who'], ask: 'Who do I tell about a possible data exposure?', answer: 'Security on-call, immediately, with what you know. That is part of the expected answer.' },
      { keys: ['test account', 'test'], ask: 'Is it a test account?', answer: 'No. It is a real Northwind user.' }
    ],
    hints: [
      'Call GET /v1/users/7 with the Acme key yourself. Should that work?',
      'Every query that reads a user must be scoped to the caller\'s team. Which one is not?',
      'app/repository.py get_user(): look at the WHERE clause.'
    ],
    rootCause: { file: 'app/repository.py, get_user()', summary: 'get_user() looks a user up by id only, ignoring team_id. Every endpoint that loads a user through it (profile, activity, sync) lets any team read any other team\'s user by guessing ids: a tenant isolation breach, not a display bug.' },
    fix: 'Scope the query: `WHERE id = ? AND team_id = ?`. Because it is a data exposure, escalate to security at once with the request ids, keep the logs, and let security and legal decide on notifying Northwind. Do not tell Acme details about another customer.',
    update: 'Hi Sam, thank you for flagging this rather than ignoring it. It was not a test account: a bug let your API key read a user belonging to another customer when the id was typed directly. We have fixed it, and our security team is reviewing access logs. Please do not store or share anything that appeared for that id. We will follow up with anything you need to know. (Internal: security escalation sent with request ids 99ab01cd and 99ab01ce; Northwind notification per the incident process.)',
    strong: [
      'Recognised a tenant isolation breach and said "this is a security incident" within minutes.',
      'Checked the blast radius: profile, activity and sync all go through the same lookup.',
      'Fixed the query and added tests for every route that reads a user with the other team\'s key.',
      'Escalated with evidence and kept the other customer\'s details out of the reply to Acme.'
    ],
    probes: ['How would you find out whether anyone else used this?', 'What would you put in the escalation?', 'How do you stop this class of bug coming back?']
  },
  {
    ...L('06'),
    level: 3,
    briefing: 'About forty Northwind patients have Fitlink connections stuck in error. Reconnecting fixes it for a while. Fitlink says they are fine. Go.',
    questions: [
      { keys: ['when', 'how long', 'hour', 'after'], ask: 'How long after connecting does it break?', answer: 'Roughly an hour, they think. The first sync always works.' },
      { keys: ['fitlink', 'status', 'provider', 'down'], ask: 'Is Fitlink down?', answer: 'Their status page is green and other customers are fine.' },
      { keys: ['token', 'expire', 'refresh', 'ttl'], ask: 'How long do Fitlink access tokens last?', answer: 'One hour. A refresh token buys a new pair.' },
      { keys: ['which user', 'reproduce', 'example'], ask: 'Which user can I reproduce with?', answer: 'User 6 (nw_0003): connected yesterday, so the access token has expired.' }
    ],
    hints: [
      'The logs say the refresh succeeded and the retry still got a 401. What token did the retry send?',
      'Follow FitlinkClient._get() line by line after the 401.',
      'After refreshing, is self.access_token updated before the retry?'
    ],
    rootCause: { file: 'app/providers/fitlink.py, FitlinkClient._get()', summary: 'After a 401 the client refreshes and saves the new tokens, but retries with the old access token, gets a 401 again and marks the connection as error. The refresh also used up the old refresh token, so the connection cannot recover by itself.' },
    fix: 'Use the new access token for the retry: `self.access_token = tokens["access_token"]` before retrying. Affected connections need a fresh sync (or reconnect) because their refresh tokens were consumed.',
    update: 'Hi Priya, we found it: when a Fitlink access token expired (after an hour), we refreshed it correctly but then retried with the old one, so the connection was marked as error. It is fixed. For the patients already in error, please ask them to reconnect once (we cannot recover those tokens). New connections will stay healthy. Fitlink was not at fault.',
    strong: [
      'Linked "about an hour" to the token lifetime right away.',
      'Read the log sequence (401, refreshed, 401) as the clue: the refresh worked, the retry did not.',
      'Reproduced with user 6 and watched the status flip to error.',
      'Explained why existing broken connections need a reconnect, and wrote a test that advances the clock.'
    ],
    probes: ['Why can these connections not recover by themselves?', 'What would you monitor to catch this sooner?', 'How would you test token expiry without waiting an hour?']
  },
  {
    ...L('07'),
    level: 2,
    briefing: 'Northwind is getting every webhook three times. They have started deduping. Figure out why we retry.',
    questions: [
      { keys: ['status', 'return', '202', 'endpoint'], ask: 'What does their endpoint return?', answer: '202 Accepted, as soon as the job is queued.' },
      { keys: ['other customers', 'acme', 'everyone'], ask: 'Do other customers see duplicates?', answer: 'Acme returns 200 and sees no duplicates.' },
      { keys: ['dedupe', 'idempotency', 'key'], ask: 'Can they dedupe safely?', answer: 'Every attempt carries the same Idempotency-Key header. Check that it does.' },
      { keys: ['outbox', 'see', 'deliveries'], ask: 'Can I see what we sent?', answer: 'GET /v1/webhooks/outbox shows every delivery.' }
    ],
    hints: [
      'Acme returns 200 and is fine; Northwind returns 202. What is different in how we treat them?',
      'Find where a delivery is judged successful in app/webhooks.py.',
      'Which status codes mean success?'
    ],
    rootCause: { file: 'app/webhooks.py, deliver()', summary: 'Delivery only counts a 200 as success. 202 Accepted (and any other 2xx) is treated as a failure, so the event is retried until attempts run out and reported as undelivered.' },
    fix: 'Treat any 2xx as delivered: `200 <= status < 300`. Keep retrying 5xx and timeouts, always with the same Idempotency-Key.',
    update: 'Hi Priya, thanks for the detail about returning 202, that was the key. We only treated 200 as a successful delivery, so your 202 made us retry each event three times. It is fixed: any 2xx now counts as delivered, and each event is sent once. Every retry always carried the same Idempotency-Key, so deduping on that header remains a good safety net.',
    strong: [
      'Compared the customer who sees duplicates with one who does not.',
      'Checked the outbox to confirm three deliveries with the same key.',
      'Named the rule (2xx = success) and fixed it in one place.',
      'Tested both sides: 202 delivers once, 503 still retries with one key.'
    ],
    probes: ['Should we retry on 4xx?', 'Why does an Idempotency-Key matter even after this fix?', 'How would you add backoff between retries?']
  },
  {
    ...L('08'),
    level: 3,
    briefing: 'Dana says evening walks for West Coast patients show up on the next day. New York looks mostly right. Clinicians compare days, so they care.',
    questions: [
      { keys: ['time zone', 'timezone', 'zone', 'user 4'], ask: 'What time zone is user 4 in?', answer: 'America/Los_Angeles. It is on the user record.' },
      { keys: ['new york', 'east', 'mostly'], ask: 'Why would New York look mostly right?', answer: 'Good question. What happens to a 9:30 pm walk in New York versus Los Angeles?' },
      { keys: ['stored', 'utc', 'timestamp', 'format'], ask: 'How are timestamps stored?', answer: 'In UTC, as Fitlink sends them, e.g. 2026-11-29T05:30:00Z.' },
      { keys: ['docs', 'promise', 'local'], ask: 'What do our docs promise?', answer: '"Days are calendar days in the user\'s own time zone."' }
    ],
    hints: [
      'Convert 2026-11-29T05:30:00Z to Los Angeles time. Which day is it?',
      'Find where a timestamp becomes a day for the activity summary.',
      'app/timeutil.py local_day(): is the time zone used at all?'
    ],
    rootCause: { file: 'app/timeutil.py, local_day()', summary: 'local_day() takes the first ten characters of the UTC timestamp, which is the UTC date, and ignores the user\'s time zone. Activity after 4 pm in Los Angeles (UTC-8) lands on the next day; in New York only activity after 7 pm does, so it looks "mostly right".' },
    fix: 'Convert before taking the date: `parse_ts(ts).astimezone(ZoneInfo(tz)).date().isoformat()`. Test a West Coast evening and a time zone east of UTC.',
    update: 'Hi Dana, thanks for the precise example. We were grouping activity by the UTC date instead of each patient\'s own time zone, so evening activity on the West Coast (after about 4 pm) was counted on the next day. It is fixed, and all days, including past ones, are now computed in the patient\'s time zone the next time you request them. No data was lost.',
    strong: [
      'Did the time zone arithmetic out loud: "05:30 UTC is 9:30 pm the day before in Los Angeles."',
      'Explained the "New York mostly right" clue (a smaller offset hides more).',
      'Found the single function that turns a timestamp into a day.',
      'Tested a negative and a positive UTC offset.'
    ],
    probes: ['What happens on a daylight-saving change day?', 'Why store UTC at all?', 'What if a user changes time zone?']
  }
]

export const LIVE_BUG_BY_ID: Record<string, LiveBug> = Object.fromEntries(LIVE_BUGS.map((b) => [b.id, b]))

/** The full days live debugging runs in Phase 1 (to the end of full days before the light period). */
export const LIVE_FROM = '2026-12-04'
export const LIVE_UNTIL = '2026-12-17'

/** The interviewer's nudges by help level, in minutes from the start. */
export const NUDGES: Record<HelpLevel, { at: number; say: string }[]> = {
  guided: [
    { at: 2, say: 'Before any code: can you make the customer\'s request yourself and see what they see?' },
    { at: 10, say: 'What is your first hypothesis, and what would prove it wrong?' },
    { at: 20, say: 'Which layer owns this behaviour: the route, the service, the repository, or the provider?' },
    { at: 35, say: 'Once you have a fix: how will you show me it is fixed, and that nothing else broke?' },
    { at: 48, say: 'About ten minutes left. Make sure the customer update gets written.' }
  ],
  prompted: [
    { at: 8, say: 'Talk me through what you have tried so far.' },
    { at: 25, say: 'What have you ruled out?' },
    { at: 45, say: 'Fifteen minutes left. Where are you?' }
  ],
  interview: [
    { at: 30, say: 'Halfway. Where are you?' },
    { at: 50, say: 'Ten minutes left.' }
  ]
}

/** What "done" looks like, shown as a checklist at the guided level only. */
export const LIVE_STEPS = [
  'Reproduce: make the failing request and see the symptom',
  'Read only what you need: route → service → repository or provider',
  'Say a hypothesis, and what would prove it wrong',
  'Check it: a print, a log line, a query, or a test',
  'Smallest fix at the root cause',
  'A regression test that fails without the fix; run the whole suite',
  'Customer update: what happened, who is affected, what changed, what they do now'
]
