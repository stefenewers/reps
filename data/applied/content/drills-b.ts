import type { Section } from '@/lib/types'
import { debug, t } from '@/data/exercises/build'

/**
 * Bug drills B: two-a-day, 5-minute "find the bug" warm-ups for product/support and SWE debugging rounds.
 * Each drill opens with a symptom (a failing test, a traceback, a log line or a short bug report), has one bug,
 * and needs a 1–3 line fix. Python stdlib only, so it runs in Pyodide; time zones use fixed UTC offsets.
 * Patterns here: time zones, date parsing, date ranges, retries, idempotency keys, cache keys, tenant checks,
 * status machines, None propagation, renamed JSON keys, HTTP status classes, bytes vs str and signatures,
 * spent generators, late-binding closures, set ordering, accumulator scope and boolean precedence.
 * Drills A (drills-a.ts) cover the other common slips.
 */

const p = (...lines: string[]) => lines.join('\n')

/** Python source written as-is (no escapes, no interpolation); the leading newline is dropped. */
const py = (s: TemplateStringsArray): string => String.raw({ raw: s.raw }).replace(/^\n/, '')

export const DRILLS_B: Section = {
  id: 'ap-drills-b',
  title: 'Bug drills B',
  summary: 'Spot the bug behind a symptom in small service code: time zones, retries, caches, tenants, webhooks, closures and more.',
  exercises: [
    debug({
      id: 'ap-drill-b01',
      title: 'Evening orders land on tomorrow',
      skills: ['debug_workflow', 'edge_cases'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'A store owner in Los Angeles writes: “Last night’s 7:15 pm order shows up under today in the daily report.”',
        '',
        '```text',
        'FAILED test_evening_order_counts_on_local_day',
        '  daily_totals([{"placed_at": "2026-03-04T03:15:00+00:00", "amount_cents": 1800}], -8)',
        "  expected {'2026-03-03': 1800}",
        "  got      {'2026-03-04': 1800}",
        '```',
        '',
        '`daily_totals(orders, utc_offset_hours)` sums `amount_cents` per calendar day in the store’s own time zone. `placed_at` is an ISO timestamp in UTC.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
from datetime import datetime, timedelta, timezone


def daily_totals(orders, utc_offset_hours):
    store_tz = timezone(timedelta(hours=utc_offset_hours))
    totals = {}
    for order in orders:
        placed = datetime.fromisoformat(order["placed_at"])
        day = placed.date().isoformat()
        totals[day] = totals.get(day, 0) + order["amount_cents"]
    return totals
`,
      solution: py`
from datetime import datetime, timedelta, timezone


def daily_totals(orders, utc_offset_hours):
    store_tz = timezone(timedelta(hours=utc_offset_hours))
    totals = {}
    for order in orders:
        placed = datetime.fromisoformat(order["placed_at"])
        day = placed.astimezone(store_tz).date().isoformat()
        totals[day] = totals.get(day, 0) + order["amount_cents"]
    return totals
`,
      tests: [
        t.eq('daily_totals([{"placed_at": "2026-03-04T03:15:00+00:00", "amount_cents": 1800}], -8)', '{"2026-03-03": 1800}', { name: 'an evening order counts on the local day' }),
        t.eq('daily_totals([{"placed_at": "2026-03-04T18:00:00+00:00", "amount_cents": 500}], -8)', '{"2026-03-04": 500}', { name: 'a midday order' }),
        t.eq(
          'daily_totals([{"placed_at": "2026-03-04T07:59:00+00:00", "amount_cents": 100}, {"placed_at": "2026-03-04T08:00:00+00:00", "amount_cents": 200}], -8)',
          '{"2026-03-03": 100, "2026-03-04": 200}',
          { name: 'local midnight splits the days' }
        ),
        t.eq('daily_totals([], -8)', '{}'),
        t.hidden('daily_totals([{"placed_at": "2026-03-04T16:30:00+00:00", "amount_cents": 700}], 9)', '{"2026-03-05": 700}', { name: 'a store east of UTC' }),
        t.hidden('daily_totals([{"placed_at": "2026-03-04T23:59:00+00:00", "amount_cents": 50}], 0)', '{"2026-03-04": 50}', { name: 'a store on UTC' })
      ],
      hints: [
        'Look at the line that picks the day for each order.',
        'Which time zone is `placed` in when `.date()` reads it, and which one does the report want? Notice that `store_tz` is never used.',
        'Convert before taking the date: `day = placed.astimezone(store_tz).date().isoformat()`.'
      ],
      note: 'A timestamp only has a calendar date in some time zone. Convert to the zone the business reports in before calling .date(); an unused tz variable is a tell.'
    }),

    debug({
      id: 'ap-drill-b02',
      title: 'Token refresh job crashes',
      skills: ['debug_workflow', 'api_client'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'The nightly token refresh job dies on its first token:',
        '',
        '```text',
        'Traceback (most recent call last):',
        '  File "sync_worker.py", line 88, in refresh_tokens',
        '    if needs_refresh(token, datetime.now(timezone.utc)):',
        '  File "auth_tokens.py", line 6, in needs_refresh',
        '    return expires - now <= timedelta(minutes=5)',
        "TypeError: can't subtract offset-naive and offset-aware datetimes",
        '```',
        '',
        '`needs_refresh(token, now)` returns True if the token expires within 5 minutes or already has. `expires_at` is a UTC string like `2026-05-12T09:03:00Z`; `now` is an aware UTC datetime.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
from datetime import datetime, timedelta, timezone


def needs_refresh(token, now):
    expires = datetime.strptime(token["expires_at"], "%Y-%m-%dT%H:%M:%SZ")
    return expires - now <= timedelta(minutes=5)
`,
      solution: py`
from datetime import datetime, timedelta, timezone


def needs_refresh(token, now):
    expires = datetime.strptime(token["expires_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    return expires - now <= timedelta(minutes=5)
`,
      tests: [
        t.eq('needs_refresh({"expires_at": "2026-05-12T09:03:00Z"}, datetime(2026, 5, 12, 9, 0, tzinfo=timezone.utc))', 'True', { name: 'expires in 3 minutes' }),
        t.eq('needs_refresh({"expires_at": "2026-05-12T11:00:00Z"}, datetime(2026, 5, 12, 9, 0, tzinfo=timezone.utc))', 'False', { name: 'expires in 2 hours' }),
        t.eq('needs_refresh({"expires_at": "2026-05-12T08:00:00Z"}, datetime(2026, 5, 12, 9, 0, tzinfo=timezone.utc))', 'True', { name: 'already expired' }),
        t.hidden('needs_refresh({"expires_at": "2026-05-12T09:05:00Z"}, datetime(2026, 5, 12, 9, 0, tzinfo=timezone.utc))', 'True', { name: 'exactly 5 minutes left' }),
        t.hidden('needs_refresh({"expires_at": "2026-05-12T09:05:01Z"}, datetime(2026, 5, 12, 9, 0, tzinfo=timezone.utc))', 'False', { name: 'just over 5 minutes left' })
      ],
      hints: [
        'The traceback names two datetimes. Which of them carries a time zone?',
        'Compare what `strptime` returns with what `datetime.now(timezone.utc)` returns: one has `tzinfo`, one does not.',
        'The trailing `Z` means UTC, so say so: `datetime.strptime(...).replace(tzinfo=timezone.utc)`.'
      ],
      note: 'strptime never attaches a time zone, even when the string ends in Z. Make both sides aware (or both naive UTC) before comparing or subtracting datetimes.'
    }),

    debug({
      id: 'ap-drill-b03',
      title: 'Latest invoice is from last year',
      skills: ['debug_workflow', 'sort_key'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'A support teammate writes: “The portal says Harbor Bakery’s latest invoice is from December. They were billed again on January 5.”',
        '',
        '```text',
        'FAILED test_latest_across_new_year',
        "  expected 'INV-0105'",
        "  got      'INV-1205'",
        '```',
        '',
        '`latest_invoice(invoices)` returns the id of the most recently issued invoice, or None for an empty list. The billing export writes `issued_on` as `MM/DD/YYYY`.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
from datetime import datetime


def latest_invoice(invoices):
    if not invoices:
        return None
    newest = max(invoices, key=lambda inv: inv["issued_on"])
    return newest["id"]
`,
      solution: py`
from datetime import datetime


def latest_invoice(invoices):
    if not invoices:
        return None
    newest = max(invoices, key=lambda inv: datetime.strptime(inv["issued_on"], "%m/%d/%Y"))
    return newest["id"]
`,
      tests: [
        t.eq('latest_invoice([{"id": "INV-1205", "issued_on": "12/05/2025"}, {"id": "INV-0105", "issued_on": "01/05/2026"}])', '"INV-0105"', { name: 'latest across new year' }),
        t.eq('latest_invoice([{"id": "INV-0301", "issued_on": "03/01/2026"}, {"id": "INV-0315", "issued_on": "03/15/2026"}])', '"INV-0315"', { name: 'same month' }),
        t.eq('latest_invoice([])', 'None'),
        t.hidden('latest_invoice([{"id": "INV-1015", "issued_on": "10/15/2025"}, {"id": "INV-0201", "issued_on": "02/01/2026"}, {"id": "INV-0901", "issued_on": "09/01/2025"}])', '"INV-0201"', { name: 'three invoices over two years' })
      ],
      hints: [
        'Look at the key `max` uses to rank invoices.',
        'What does `"12/05/2025" > "01/05/2026"` give? Strings compare character by character, starting with the month.',
        'Rank by the parsed date: `key=lambda inv: datetime.strptime(inv["issued_on"], "%m/%d/%Y")`.'
      ],
      note: 'Only ISO dates (YYYY-MM-DD) sort correctly as strings. Parse any other date format before comparing, sorting or taking max.'
    }),

    debug({
      id: 'ap-drill-b04',
      title: 'Partner bookings crash or shift',
      skills: ['debug_workflow', 'integrations'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'The import from the Lisbon partner fails on some rows. A teammate adds: “the rows that do import land on the wrong day: 04/03 became April 3.”',
        '',
        '```text',
        'import_bookings: row 14 "BK-77,25/03/2026,2"',
        "ValueError: time data '25/03/2026' does not match format '%m/%d/%Y'",
        '```',
        '',
        '`parse_booking(row)` reads `ref,date,guests`. This partner writes dates day first (DD/MM/YYYY).',
        '',
        'Fix it.'
      ),
      brokenCode: py`
from datetime import datetime


def parse_booking(row):
    ref, raw_date, guests = row.split(",")
    booked = datetime.strptime(raw_date, "%m/%d/%Y").date()
    return {"ref": ref, "date": booked.isoformat(), "guests": int(guests)}
`,
      solution: py`
from datetime import datetime


def parse_booking(row):
    ref, raw_date, guests = row.split(",")
    booked = datetime.strptime(raw_date, "%d/%m/%Y").date()
    return {"ref": ref, "date": booked.isoformat(), "guests": int(guests)}
`,
      tests: [
        t.eq('parse_booking("BK-77,25/03/2026,2")', '{"ref": "BK-77", "date": "2026-03-25", "guests": 2}', { name: 'day 25 is not a month' }),
        t.eq('parse_booking("BK-78,04/03/2026,4")["date"]', '"2026-03-04"', { name: '04/03 is the 4th of March' }),
        t.eq('parse_booking("BK-79,01/01/2026,1")["date"]', '"2026-01-01"'),
        t.hidden('parse_booking("BK-80,31/12/2026,3")["date"]', '"2026-12-31"'),
        t.hidden('parse_booking("BK-81,12/11/2026,2")["date"]', '"2026-11-12"')
      ],
      hints: [
        'The error and the wrong dates come from the same line.',
        'Read the format string field by field and compare it with how this partner writes `25/03/2026`.',
        'Day first: `datetime.strptime(raw_date, "%d/%m/%Y")`.'
      ],
      note: 'A day/month swap only crashes when the day is over 12; the rest import silently on the wrong date. Pin the format per source and test a day above 12.'
    }),

    debug({
      id: 'ap-drill-b05',
      title: 'March report misses March 31',
      skills: ['debug_workflow', 'edge_cases'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Ticket from Fernhill Outfitters: “The March report (Mar 1 to Mar 31) is missing every order from March 31.”',
        '',
        '```text',
        'FAILED test_end_date_is_inclusive',
        "  expected ['A1', 'A2', 'A3']",
        "  got      ['A1', 'A2']",
        '```',
        '',
        '`orders_in_range(orders, start, end)` returns ids of orders placed from `start` through `end`, both dates included. `placed_at` is a datetime.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
from datetime import date, datetime, time, timedelta


def orders_in_range(orders, start, end):
    lo = datetime.combine(start, time.min)
    hi = datetime.combine(end, time.min)
    return [o["id"] for o in orders if lo <= o["placed_at"] <= hi]
`,
      solution: py`
from datetime import date, datetime, time, timedelta


def orders_in_range(orders, start, end):
    lo = datetime.combine(start, time.min)
    hi = datetime.combine(end + timedelta(days=1), time.min)
    return [o["id"] for o in orders if lo <= o["placed_at"] < hi]
`,
      tests: [
        t.eq(
          'orders_in_range([{"id": "A1", "placed_at": datetime(2026, 3, 1, 9, 0)}, {"id": "A2", "placed_at": datetime(2026, 3, 15, 12, 0)}, {"id": "A3", "placed_at": datetime(2026, 3, 31, 14, 5)}], date(2026, 3, 1), date(2026, 3, 31))',
          '["A1", "A2", "A3"]',
          { name: 'end date is inclusive' }
        ),
        t.eq('orders_in_range([{"id": "B1", "placed_at": datetime(2026, 2, 28, 23, 59)}, {"id": "B2", "placed_at": datetime(2026, 3, 1, 0, 0)}], date(2026, 3, 1), date(2026, 3, 31))', '["B2"]', { name: 'start boundary' }),
        t.eq('orders_in_range([{"id": "C1", "placed_at": datetime(2026, 3, 10, 18, 30)}], date(2026, 3, 10), date(2026, 3, 10))', '["C1"]', { name: 'a one-day range' }),
        t.hidden('orders_in_range([{"id": "D1", "placed_at": datetime(2026, 4, 1, 0, 0)}, {"id": "D2", "placed_at": datetime(2026, 3, 31, 23, 59, 59)}], date(2026, 3, 1), date(2026, 3, 31))', '["D2"]', { name: 'next midnight is out' })
      ],
      hints: [
        'Look at how the upper bound `hi` is built.',
        'Which instant is `datetime.combine(end, time.min)`? Compare it with an order at 14:05 on the end date.',
        'Use the next midnight as an exclusive bound: `hi = datetime.combine(end + timedelta(days=1), time.min)` and `< hi`.'
      ],
      note: 'An inclusive end date means "before the next midnight" once you compare datetimes. Prefer half-open ranges: start <= t < end + 1 day.'
    }),

    debug({
      id: 'ap-drill-b06',
      title: 'Full month billed as 30 of 31 days',
      skills: ['debug_workflow', 'edge_cases'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'A customer writes: “I was on the plan all of January and was charged $29.03, not $30.00.”',
        '',
        '```text',
        'FAILED test_full_month',
        '  prorated_cents(3000, date(2026, 1, 1), date(2026, 1, 31), 31)',
        '  expected 3000',
        '  got      2903',
        '```',
        '',
        '`prorated_cents(monthly_cents, start, end, days_in_month)` charges for service from `start` through `end`, both days included, rounding down to the cent.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
from datetime import date


def prorated_cents(monthly_cents, start, end, days_in_month):
    days_used = (end - start).days
    return monthly_cents * days_used // days_in_month
`,
      solution: py`
from datetime import date


def prorated_cents(monthly_cents, start, end, days_in_month):
    days_used = (end - start).days + 1
    return monthly_cents * days_used // days_in_month
`,
      tests: [
        t.eq('prorated_cents(3000, date(2026, 1, 1), date(2026, 1, 31), 31)', '3000', { name: 'full month' }),
        t.eq('prorated_cents(3000, date(2026, 1, 10), date(2026, 1, 10), 31)', '96', { name: 'a single day' }),
        t.eq('prorated_cents(3000, date(2026, 1, 1), date(2026, 1, 15), 31)', '1451', { name: 'first half' }),
        t.hidden('prorated_cents(2800, date(2026, 2, 15), date(2026, 2, 28), 28)', '1400', { name: 'February' })
      ],
      hints: [
        'Look at how `days_used` is counted.',
        'How many days of service is Jan 10 through Jan 10? What does `(end - start).days` say?',
        'Both ends count: `days_used = (end - start).days + 1`.'
      ],
      note: 'Subtracting dates counts the gaps between them, not the days. An inclusive range of days has (end - start).days + 1 days.'
    }),

    debug({
      id: 'ap-drill-b07',
      title: 'Bad request retried four times',
      skills: ['api_client', 'http_basics'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'From the payments log:',
        '',
        '```text',
        'POST /v1/charges -> 400 invalid_currency (attempt 1)',
        'POST /v1/charges -> 400 invalid_currency (attempt 2)',
        'POST /v1/charges -> 400 invalid_currency (attempt 3)',
        'POST /v1/charges -> 400 invalid_currency (attempt 4)',
        '```',
        '',
        '`post_with_retry(send, max_attempts=4)` calls `send()` (which returns a status code) and returns `(final_status, attempts)`. Only 429 and 5xx are worth retrying; any other status is final.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def post_with_retry(send, max_attempts=4):
    for attempt in range(1, max_attempts + 1):
        status = send()
        if status < 400:
            return status, attempt
        retryable = status >= 400
        if not retryable or attempt == max_attempts:
            return status, attempt
`,
      solution: py`
def post_with_retry(send, max_attempts=4):
    for attempt in range(1, max_attempts + 1):
        status = send()
        if status < 400:
            return status, attempt
        retryable = status == 429 or status >= 500
        if not retryable or attempt == max_attempts:
            return status, attempt
`,
      tests: [
        t.eq('post_with_retry(iter([400, 200]).__next__)', '(400, 1)', { name: 'a 400 is final' }),
        t.eq('post_with_retry(iter([503, 503, 201]).__next__)', '(201, 3)', { name: '5xx is retried' }),
        t.eq('post_with_retry(iter([429, 200]).__next__)', '(200, 2)', { name: '429 is retried' }),
        t.eq('post_with_retry(iter([500, 500, 500, 500, 200]).__next__)', '(500, 4)', { name: 'gives up after max_attempts' }),
        t.hidden('post_with_retry(iter([404, 200]).__next__)', '(404, 1)'),
        t.hidden('post_with_retry(iter([502, 409, 200]).__next__)', '(409, 2)')
      ],
      hints: [
        'Look at the line that decides whether a failure is worth another try.',
        'Compare `retryable` for a 400 and for a 503. Can a bad request ever succeed on its own?',
        '`retryable = status == 429 or status >= 500`.'
      ],
      note: 'Retry what can heal on its own (timeouts, 429, 5xx). A 4xx other than 429 is the caller’s mistake: retrying wastes time and can trip rate limits.'
    }),

    debug({
      id: 'ap-drill-b08',
      title: 'Outage response waits too long',
      skills: ['api_client', 'debug_workflow'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Bug report: “When Ledgerly is down, our /balance endpoint takes 7 seconds to return 504. It should give up after 3 seconds of waiting.”',
        '',
        '```text',
        'FAILED test_no_sleep_after_last_attempt',
        '  AssertionError: sleeps [1, 2, 4]',
        '```',
        '',
        '`fetch_with_backoff(fetch, sleep, attempts=3, base_seconds=1)` tries `fetch()` up to `attempts` times, sleeping `base * 2**n` between tries, and re-raises the last `TimeoutError`.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def fetch_with_backoff(fetch, sleep, attempts=3, base_seconds=1):
    last_error = None
    for n in range(attempts):
        try:
            return fetch()
        except TimeoutError as exc:
            last_error = exc
            sleep(base_seconds * 2 ** n)
    raise last_error
`,
      solution: py`
def fetch_with_backoff(fetch, sleep, attempts=3, base_seconds=1):
    last_error = None
    for n in range(attempts):
        try:
            return fetch()
        except TimeoutError as exc:
            last_error = exc
            if n < attempts - 1:
                sleep(base_seconds * 2 ** n)
    raise last_error
`,
      tests: [
        t.check('no sleep after last attempt', p(
          'slept = []',
          'def down():',
          '    raise TimeoutError("upstream")',
          'try:',
          '    fetch_with_backoff(down, slept.append)',
          '    raise AssertionError("expected TimeoutError")',
          'except TimeoutError:',
          '    pass',
          'assert slept == [1, 2], f"sleeps {slept}"'
        )),
        t.check('success on the second try sleeps once', p(
          'slept = []',
          'replies = iter([TimeoutError("slow"), {"balance": 120}])',
          'def flaky():',
          '    r = next(replies)',
          '    if isinstance(r, Exception):',
          '        raise r',
          '    return r',
          'got = fetch_with_backoff(flaky, slept.append)',
          'assert got == {"balance": 120}, got',
          'assert slept == [1], f"sleeps {slept}"'
        )),
        t.check('success at once never sleeps', p(
          'slept = []',
          'assert fetch_with_backoff(lambda: "ok", slept.append) == "ok"',
          'assert slept == [], f"sleeps {slept}"'
        )),
        t.check('one attempt, no sleep', p(
          'slept = []',
          'def down():',
          '    raise TimeoutError("upstream")',
          'try:',
          '    fetch_with_backoff(down, slept.append, attempts=1)',
          '    raise AssertionError("expected TimeoutError")',
          'except TimeoutError:',
          '    pass',
          'assert slept == [], f"sleeps {slept}"'
        ), true),
        t.check('base and count respected', p(
          'slept = []',
          'def down():',
          '    raise TimeoutError("upstream")',
          'try:',
          '    fetch_with_backoff(down, slept.append, attempts=4, base_seconds=0.5)',
          'except TimeoutError:',
          '    pass',
          'assert slept == [0.5, 1.0, 2.0], f"sleeps {slept}"'
        ), true)
      ],
      hints: [
        'Count the sleeps for a fetch that always times out, and when each happens.',
        'After the third failure, is there a next try that the sleep is waiting for?',
        'Guard the sleep: `if n < attempts - 1:` before `sleep(...)`.'
      ],
      note: 'Backoff waits go between attempts, so N attempts have N - 1 waits. A wait after the final failure only delays the error.'
    }),

    debug({
      id: 'ap-drill-b09',
      title: 'Second same-second payment skipped',
      skills: ['integrations', 'set_membership'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer: “Two shoppers paid at the same moment and only one order was fulfilled.” The worker log shows:',
        '',
        '```text',
        'processed payment.succeeded evt_8Hd1 (created 1767225600)',
        'skipped duplicate payment.succeeded evt_9Kq2 (created 1767225600)',
        '```',
        '',
        '`make_dedupe()` returns `should_process(event)`. Providers resend events, so each event should be processed exactly once.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def make_dedupe():
    seen = set()

    def should_process(event):
        key = (event["type"], event["created"])
        if key in seen:
            return False
        seen.add(key)
        return True

    return should_process
`,
      solution: py`
def make_dedupe():
    seen = set()

    def should_process(event):
        key = event["id"]
        if key in seen:
            return False
        seen.add(key)
        return True

    return should_process
`,
      tests: [
        t.check('two events in the same second both run', p(
          'ok = make_dedupe()',
          'a = {"id": "evt_8Hd1", "type": "payment.succeeded", "created": 1767225600}',
          'b = {"id": "evt_9Kq2", "type": "payment.succeeded", "created": 1767225600}',
          'got = [ok(a), ok(b)]',
          'assert got == [True, True], got'
        )),
        t.check('a resent event is skipped', p(
          'ok = make_dedupe()',
          'e = {"id": "evt_1", "type": "invoice.paid", "created": 1767225000}',
          'got = [ok(e), ok(dict(e))]',
          'assert got == [True, False], got'
        )),
        t.check('different types run', p(
          'ok = make_dedupe()',
          'got = [ok({"id": "evt_2", "type": "invoice.paid", "created": 5}), ok({"id": "evt_3", "type": "invoice.created", "created": 5})]',
          'assert got == [True, True], got'
        )),
        t.check('a resend after other events is still skipped', p(
          'ok = make_dedupe()',
          'e = {"id": "evt_4", "type": "payment.succeeded", "created": 10}',
          'got = [ok(e), ok({"id": "evt_5", "type": "payment.succeeded", "created": 11}), ok(e)]',
          'assert got == [True, True, False], got'
        ), true)
      ],
      hints: [
        'Look at what goes into `key`.',
        'Compare the two log lines: which field differs between two real events, and which stays the same when the provider resends one?',
        'Use the event’s own identity: `key = event["id"]`.'
      ],
      note: 'A dedupe key must be unique per real event and stable across resends. The provider’s event id is; type plus timestamp collides under load.'
    }),

    debug({
      id: 'ap-drill-b10',
      title: 'Retry after timeout charged twice',
      skills: ['integrations', 'api_client'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Escalation: Juniper Florist was charged twice for order ORD-5521 after a gateway timeout. The gateway shows two different `Idempotency-Key` values for the same order.',
        '',
        '```text',
        'FAILED test_retry_reuses_key',
        "  idempotency_key(order, '2026-06-01T10:00:00Z') != idempotency_key(order, '2026-06-01T10:00:07Z')",
        '```',
        '',
        '`idempotency_key(order, attempted_at)` builds the key sent with `POST /charges`. Every retry of one order’s charge must send the same key.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
import hashlib


def idempotency_key(order, attempted_at):
    raw = f'{order["id"]}:{order["amount_cents"]}:{attempted_at}'
    return hashlib.sha256(raw.encode()).hexdigest()[:24]
`,
      solution: py`
import hashlib


def idempotency_key(order, attempted_at):
    raw = f'{order["id"]}:{order["amount_cents"]}'
    return hashlib.sha256(raw.encode()).hexdigest()[:24]
`,
      tests: [
        t.eq(
          'idempotency_key({"id": "ORD-5521", "amount_cents": 4200}, "2026-06-01T10:00:00Z") == idempotency_key({"id": "ORD-5521", "amount_cents": 4200}, "2026-06-01T10:00:07Z")',
          'True',
          { name: 'a retry reuses the key' }
        ),
        t.eq('idempotency_key({"id": "ORD-5521", "amount_cents": 4200}, "t1") == idempotency_key({"id": "ORD-5522", "amount_cents": 4200}, "t1")', 'False', { name: 'different orders differ' }),
        t.eq('len(idempotency_key({"id": "ORD-1", "amount_cents": 100}, "t1"))', '24'),
        t.hidden('idempotency_key({"id": "ORD-9", "amount_cents": 900}, "a") == idempotency_key({"id": "ORD-9", "amount_cents": 900}, "b")', 'True')
      ],
      hints: [
        'Look at what goes into `raw`.',
        'Which input changes between the first try and the retry, while the charge itself stays the same?',
        'Leave the attempt time out: `raw = f\'{order["id"]}:{order["amount_cents"]}\'`.'
      ],
      note: 'An idempotency key names the operation, not the attempt. Build it from what identifies the charge; never from a timestamp, attempt count or random value.'
    }),

    debug({
      id: 'ap-drill-b11',
      title: 'Wrong brand colour on dashboard',
      skills: ['backend_routes', 'dict_membership'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Escalation after the settings cache shipped: “Globex’s dashboard is showing Acme’s brand colour.”',
        '',
        '```text',
        'FAILED test_tenants_do_not_share_settings',
        "  get('globex', 'brand_color') -> '#d9480f'   (expected '#1c7ed6')",
        '```',
        '',
        '`make_settings_reader(load_settings)` returns `get_setting(tenant_id, name)`. `load_settings(tenant_id)` hits the database, so each setting is cached after its first read.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def make_settings_reader(load_settings):
    cache = {}

    def get_setting(tenant_id, name):
        key = name
        if key not in cache:
            cache[key] = load_settings(tenant_id)[name]
        return cache[key]

    return get_setting
`,
      solution: py`
def make_settings_reader(load_settings):
    cache = {}

    def get_setting(tenant_id, name):
        key = (tenant_id, name)
        if key not in cache:
            cache[key] = load_settings(tenant_id)[name]
        return cache[key]

    return get_setting
`,
      tests: [
        t.check('tenants do not share settings', p(
          'DB = {"acme": {"brand_color": "#d9480f"}, "globex": {"brand_color": "#1c7ed6"}}',
          'get = make_settings_reader(lambda tenant: DB[tenant])',
          'got = [get("acme", "brand_color"), get("globex", "brand_color")]',
          'assert got == ["#d9480f", "#1c7ed6"], got'
        )),
        t.check('repeat reads hit the cache', p(
          'calls = []',
          'def load(tenant):',
          '    calls.append(tenant)',
          '    return {"brand_color": "#2b8a3e", "locale": "en-GB"}',
          'get = make_settings_reader(load)',
          'get("initech", "brand_color")',
          'get("initech", "brand_color")',
          'assert calls == ["initech"], calls'
        )),
        t.check('different settings of one tenant', p(
          'get = make_settings_reader(lambda tenant: {"brand_color": "#000000", "locale": "fr-FR"})',
          'assert get("umbra", "locale") == "fr-FR"',
          'assert get("umbra", "brand_color") == "#000000"'
        )),
        t.check('each tenant loads once', p(
          'calls = []',
          'def load(tenant):',
          '    calls.append(tenant)',
          '    return {"brand_color": tenant}',
          'get = make_settings_reader(load)',
          'got = [get("a", "brand_color"), get("b", "brand_color"), get("a", "brand_color"), get("b", "brand_color")]',
          'assert got == ["a", "b", "a", "b"], got',
          'assert calls == ["a", "b"], calls'
        ), true)
      ],
      hints: [
        'Look at the cache key.',
        'The value depends on `tenant_id` and `name`. Which of the two does the key include?',
        'Key on both: `key = (tenant_id, name)`.'
      ],
      note: 'A cache key must include every input the cached value depends on. In a multi-tenant service, a key without the tenant leaks data between customers.'
    }),

    debug({
      id: 'ap-drill-b12',
      title: 'Page 2 repeats page 1',
      skills: ['api_client', 'dict_membership'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer: “Order history page 2 shows exactly the same orders as page 1.”',
        '',
        '```text',
        'GET /v1/orders?page=1  -> cache miss, 200',
        'GET /v1/orders?page=2  -> cache hit',
        '```',
        '',
        '`make_cached_get(http_get)` returns `cached_get(url)`, which caches responses from read-only endpoints in memory.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def make_cached_get(http_get):
    cache = {}

    def cached_get(url):
        key = url.split("?")[0]
        if key not in cache:
            cache[key] = http_get(url)
        return cache[key]

    return cached_get
`,
      solution: py`
def make_cached_get(http_get):
    cache = {}

    def cached_get(url):
        key = url
        if key not in cache:
            cache[key] = http_get(url)
        return cache[key]

    return cached_get
`,
      tests: [
        t.check('pages are cached separately', p(
          'get = make_cached_get(lambda url: {"url": url})',
          'got = [get("/v1/orders?page=1")["url"], get("/v1/orders?page=2")["url"]]',
          'assert got == ["/v1/orders?page=1", "/v1/orders?page=2"], got'
        )),
        t.check('a repeat request is served from cache', p(
          'calls = []',
          'def fetch(url):',
          '    calls.append(url)',
          '    return {"items": []}',
          'get = make_cached_get(fetch)',
          'get("/v1/orders?page=1")',
          'get("/v1/orders?page=1")',
          'assert calls == ["/v1/orders?page=1"], calls'
        )),
        t.check('different paths', p(
          'get = make_cached_get(lambda url: url)',
          'assert get("/v1/orders") == "/v1/orders"',
          'assert get("/v1/customers") == "/v1/customers"'
        )),
        t.check('other query params matter too', p(
          'get = make_cached_get(lambda url: url)',
          'assert get("/v1/orders?status=open") == "/v1/orders?status=open"',
          'assert get("/v1/orders?status=paid") == "/v1/orders?status=paid"'
        ), true)
      ],
      hints: [
        'The log says page 2 was a cache hit. What key did it hit?',
        'Compare the key for `?page=1` with the key for `?page=2`.',
        'The query string is part of the request: `key = url`.'
      ],
      note: 'Anything that changes the response (page, filters, user, tenant, locale) belongs in the cache key. Ask: could two requests with this key need different answers?'
    }),

    debug({
      id: 'ap-drill-b13',
      title: 'Outside editor changed our doc',
      skills: ['backend_routes', 'conditionals'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Security report: an editor at Brightline changed a Kestrel document by guessing its id. A Kestrel viewer also saved edits.',
        '',
        '```text',
        'FAILED test_editor_from_other_workspace',
        '  can_edit({"workspace_id": "ws_bright", "role": "editor"}, {"workspace_id": "ws_kestrel"})',
        '  expected False, got True',
        '```',
        '',
        '`can_edit(user, doc)` allows editors and owners to edit documents in their own workspace only.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def can_edit(user, doc):
    same_workspace = user["workspace_id"] == doc["workspace_id"]
    has_role = user["role"] in ("editor", "owner")
    return same_workspace or has_role
`,
      solution: py`
def can_edit(user, doc):
    same_workspace = user["workspace_id"] == doc["workspace_id"]
    has_role = user["role"] in ("editor", "owner")
    return same_workspace and has_role
`,
      tests: [
        t.eq('can_edit({"workspace_id": "ws_bright", "role": "editor"}, {"workspace_id": "ws_kestrel"})', 'False', { name: 'editor from another workspace' }),
        t.eq('can_edit({"workspace_id": "ws_kestrel", "role": "viewer"}, {"workspace_id": "ws_kestrel"})', 'False', { name: 'viewer in the same workspace' }),
        t.eq('can_edit({"workspace_id": "ws_kestrel", "role": "editor"}, {"workspace_id": "ws_kestrel"})', 'True'),
        t.eq('can_edit({"workspace_id": "ws_kestrel", "role": "owner"}, {"workspace_id": "ws_kestrel"})', 'True'),
        t.hidden('can_edit({"workspace_id": "ws_bright", "role": "viewer"}, {"workspace_id": "ws_kestrel"})', 'False'),
        t.hidden('can_edit({"workspace_id": "ws_bright", "role": "owner"}, {"workspace_id": "ws_kestrel"})', 'False')
      ],
      hints: [
        'Look at how the two conditions are combined.',
        'Both conditions are required. What does the return give when only one of them holds?',
        '`return same_workspace and has_role`.'
      ],
      note: 'Access checks are a list of requirements, so they join with and. Test each requirement failing on its own: right role in the wrong tenant, and wrong role in the right tenant.'
    }),

    debug({
      id: 'ap-drill-b14',
      title: 'Admin forbidden from own invoice',
      skills: ['backend_routes', 'debug_workflow'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Northwind’s admin gets 403 on every invoice in her own account. From the API log:',
        '',
        '```text',
        '403 GET /invoices/inv_204 user=usr_31 account=acct_9 invoice.account=acct_9',
        '```',
        '',
        '`get_invoice(user, invoices, invoice_id)` returns the invoice if it belongs to the caller’s account and raises `Forbidden` otherwise.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
class Forbidden(Exception):
    pass


def get_invoice(user, invoices, invoice_id):
    invoice = invoices[invoice_id]
    if invoice["account_id"] != user["id"]:
        raise Forbidden(invoice_id)
    return invoice
`,
      solution: py`
class Forbidden(Exception):
    pass


def get_invoice(user, invoices, invoice_id):
    invoice = invoices[invoice_id]
    if invoice["account_id"] != user["account_id"]:
        raise Forbidden(invoice_id)
    return invoice
`,
      tests: [
        t.eq(
          'get_invoice({"id": "usr_31", "account_id": "acct_9"}, {"inv_204": {"id": "inv_204", "account_id": "acct_9"}}, "inv_204")["id"]',
          '"inv_204"',
          { name: 'own account’s invoice' }
        ),
        t.check('another account is forbidden', p(
          'try:',
          '    get_invoice({"id": "usr_31", "account_id": "acct_9"}, {"inv_301": {"id": "inv_301", "account_id": "acct_12"}}, "inv_301")',
          '    raise AssertionError("expected Forbidden")',
          'except Forbidden:',
          '    pass'
        )),
        t.eq(
          'get_invoice({"id": "usr_44", "account_id": "acct_9"}, {"inv_205": {"id": "inv_205", "account_id": "acct_9"}}, "inv_205")["id"]',
          '"inv_205"',
          { name: 'a teammate in the same account' }
        ),
        t.check('a user id that looks like an account id grants nothing', p(
          'try:',
          '    get_invoice({"id": "acct_12", "account_id": "acct_9"}, {"inv_301": {"id": "inv_301", "account_id": "acct_12"}}, "inv_301")',
          '    raise AssertionError("expected Forbidden")',
          'except Forbidden:',
          '    pass'
        ), true)
      ],
      hints: [
        'The log line prints three ids. Which two should match for this request to pass?',
        'Compare the two values on each side of `!=`: an account id and a…?',
        '`if invoice["account_id"] != user["account_id"]:`.'
      ],
      note: 'Ownership checks compare like with like: account to account, user to user. Log the ids on both sides of a 403 so a mismatch is visible at a glance.'
    }),

    debug({
      id: 'ap-drill-b15',
      title: 'Voided invoice shows as paid',
      skills: ['backend_routes', 'dict_lookup'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Finance: “INV-3310 was voided last week, but this morning it shows as paid.” The audit log has `void -> paid by payment-sync`.',
        '',
        '```text',
        'FAILED test_void_cannot_be_paid',
        "  transition({'id': 'INV-3310', 'status': 'void'}, 'paid')",
        '  expected InvalidTransition, nothing raised',
        '```',
        '',
        '`transition(invoice, new_status)` returns a copy with the new status, or raises `InvalidTransition` if `ALLOWED` does not permit the move.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
ALLOWED = {
    "draft": {"open", "void"},
    "open": {"paid", "void"},
    "paid": {"refunded"},
    "void": set(),
    "refunded": set(),
}


class InvalidTransition(Exception):
    pass


def transition(invoice, new_status):
    current = invoice["status"]
    if new_status not in ALLOWED:
        raise InvalidTransition(f"{current} -> {new_status}")
    return {**invoice, "status": new_status}
`,
      solution: py`
ALLOWED = {
    "draft": {"open", "void"},
    "open": {"paid", "void"},
    "paid": {"refunded"},
    "void": set(),
    "refunded": set(),
}


class InvalidTransition(Exception):
    pass


def transition(invoice, new_status):
    current = invoice["status"]
    if new_status not in ALLOWED[current]:
        raise InvalidTransition(f"{current} -> {new_status}")
    return {**invoice, "status": new_status}
`,
      tests: [
        t.check('void cannot be paid', p(
          'try:',
          '    transition({"id": "INV-3310", "status": "void"}, "paid")',
          '    raise AssertionError("expected InvalidTransition")',
          'except InvalidTransition:',
          '    pass'
        )),
        t.eq('transition({"id": "INV-1", "status": "open"}, "paid")["status"]', '"paid"'),
        t.eq('transition({"id": "INV-2", "status": "draft"}, "open")["status"]', '"open"'),
        t.eq('transition({"id": "INV-3", "status": "paid"}, "refunded")', '{"id": "INV-3", "status": "refunded"}'),
        t.check('refunded cannot reopen', p(
          'try:',
          '    transition({"id": "INV-4", "status": "refunded"}, "open")',
          '    raise AssertionError("expected InvalidTransition")',
          'except InvalidTransition:',
          '    pass'
        ), true),
        t.check('draft cannot jump to paid', p(
          'try:',
          '    transition({"id": "INV-5", "status": "draft"}, "paid")',
          '    raise AssertionError("expected InvalidTransition")',
          'except InvalidTransition:',
          '    pass'
        ), true)
      ],
      hints: [
        'Look at the condition that guards the move.',
        '`new_status not in ALLOWED` checks the dict’s keys. Does it ever look at where the invoice is now?',
        'Check the moves allowed from the current status: `if new_status not in ALLOWED[current]:`.'
      ],
      note: 'A state machine check needs both ends: from the current state, is this target allowed? Checking only that the target is a known state allows every move.'
    }),

    debug({
      id: 'ap-drill-b16',
      title: 'Delivered parcel back in transit',
      skills: ['integrations', 'list_index'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer: “The tracking page says my parcel is in transit, but I signed for it an hour ago.” From the webhook log:',
        '',
        '```text',
        '10:02:11 shp_552 carrier event delivered       -> status delivered',
        '10:03:40 shp_552 carrier event in_transit (retry) -> status in_transit',
        '```',
        '',
        '`apply_carrier_event(shipment, event)` returns the updated shipment. Carrier webhooks can arrive late or twice; a shipment only moves forward through `STAGES`.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
STAGES = ["label_created", "in_transit", "out_for_delivery", "delivered"]


def apply_carrier_event(shipment, event):
    if event["status"] != shipment["status"]:
        shipment = {**shipment, "status": event["status"]}
    return shipment
`,
      solution: py`
STAGES = ["label_created", "in_transit", "out_for_delivery", "delivered"]


def apply_carrier_event(shipment, event):
    if STAGES.index(event["status"]) > STAGES.index(shipment["status"]):
        shipment = {**shipment, "status": event["status"]}
    return shipment
`,
      tests: [
        t.eq('apply_carrier_event({"id": "shp_552", "status": "delivered"}, {"status": "in_transit"})["status"]', '"delivered"', { name: 'a late event does not move back' }),
        t.eq('apply_carrier_event({"id": "shp_1", "status": "label_created"}, {"status": "in_transit"})["status"]', '"in_transit"'),
        t.eq('apply_carrier_event({"id": "shp_2", "status": "in_transit"}, {"status": "delivered"})["status"]', '"delivered"', { name: 'skipping a stage is fine' }),
        t.eq('apply_carrier_event({"id": "shp_3", "status": "in_transit"}, {"status": "in_transit"})["status"]', '"in_transit"', { name: 'a duplicate changes nothing' }),
        t.hidden('apply_carrier_event({"id": "shp_4", "status": "out_for_delivery"}, {"status": "label_created"})["status"]', '"out_for_delivery"')
      ],
      hints: [
        'Look at the condition that decides whether to take the event’s status.',
        'Compare the positions of the two statuses in `STAGES`, not just whether they differ.',
        '`if STAGES.index(event["status"]) > STAGES.index(shipment["status"]):`.'
      ],
      note: 'Webhooks arrive out of order. When states only move forward, compare positions (or event timestamps) instead of accepting whatever arrived last.'
    }),

    debug({
      id: 'ap-drill-b17',
      title: 'Checkout crashes on a typo code',
      skills: ['edge_cases', 'dict_get'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Checkout returns 500 when a shopper mistypes a coupon:',
        '',
        '```text',
        '  File "checkout.py", line 11, in checkout_total',
        '    subtotal_cents -= subtotal_cents * coupon["percent"] // 100',
        "TypeError: 'NoneType' object is not subscriptable",
        '```',
        '',
        '`checkout_total(subtotal_cents, coupon_code=None)` applies a valid coupon. An unknown or missing code just means no discount.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
COUPONS = {"SPRING10": {"percent": 10}, "VIP25": {"percent": 25}}


def find_coupon(code):
    return COUPONS.get(code.strip().upper())


def checkout_total(subtotal_cents, coupon_code=None):
    if coupon_code:
        coupon = find_coupon(coupon_code)
        subtotal_cents -= subtotal_cents * coupon["percent"] // 100
    return subtotal_cents
`,
      solution: py`
COUPONS = {"SPRING10": {"percent": 10}, "VIP25": {"percent": 25}}


def find_coupon(code):
    return COUPONS.get(code.strip().upper())


def checkout_total(subtotal_cents, coupon_code=None):
    if coupon_code:
        coupon = find_coupon(coupon_code)
        if coupon is not None:
            subtotal_cents -= subtotal_cents * coupon["percent"] // 100
    return subtotal_cents
`,
      tests: [
        t.eq('checkout_total(4000, "SPRNG10")', '4000', { name: 'an unknown code gives no discount' }),
        t.eq('checkout_total(4000, "SPRING10")', '3600'),
        t.eq('checkout_total(4000)', '4000', { name: 'no code' }),
        t.hidden('checkout_total(2000, " vip25 ")', '1500'),
        t.hidden('checkout_total(999, "")', '999')
      ],
      hints: [
        'The traceback says `coupon` is None. Where does `coupon` come from?',
        'What does `find_coupon` return for a code that is not in `COUPONS`? Does the next line handle that?',
        'Guard the discount: `if coupon is not None:` around the subtraction.'
      ],
      note: 'A lookup that can find nothing returns None. Handle that case right where you call it, before indexing or calling methods on the result.'
    }),

    debug({
      id: 'ap-drill-b18',
      title: 'Cart with an ebook breaks shipping',
      skills: ['edge_cases', 'accumulator'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Since digital products launched, shipping quotes fail for some carts:',
        '',
        '```text',
        'quote_shipping cart=crt_7f2 items=3',
        "TypeError: unsupported operand type(s) for *: 'NoneType' and 'int'",
        '```',
        '',
        '`shipping_weight_kg(items)` returns the total weight of the physical items, rounded to 3 places. Digital items have `weight_kg` set to None.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def shipping_weight_kg(items):
    total = 0
    for item in items:
        total += item["weight_kg"] * item["qty"]
    return round(total, 3)
`,
      solution: py`
def shipping_weight_kg(items):
    total = 0
    for item in items:
        if item["weight_kg"] is None:
            continue
        total += item["weight_kg"] * item["qty"]
    return round(total, 3)
`,
      tests: [
        t.eq('shipping_weight_kg([{"sku": "MUG", "weight_kg": 0.4, "qty": 2}, {"sku": "EBOOK", "weight_kg": None, "qty": 1}, {"sku": "TEE", "weight_kg": 0.2, "qty": 1}])', '1.0', { name: 'a mixed cart' }),
        t.eq('shipping_weight_kg([{"sku": "MUG", "weight_kg": 0.4, "qty": 3}])', '1.2'),
        t.eq('shipping_weight_kg([])', '0'),
        t.hidden('shipping_weight_kg([{"sku": "GIFTCARD", "weight_kg": None, "qty": 2}])', '0', { name: 'only digital items' })
      ],
      hints: [
        'The error names a None on the left of `*`. Which value can be None?',
        'Compare a physical item with an ebook: what does `item["weight_kg"]` hold for each?',
        'Skip weightless items: `if item["weight_kg"] is None: continue` before adding.'
      ],
      note: 'When a field becomes optional, every arithmetic use of it needs a None branch. Search for the field name after the schema change.'
    }),

    debug({
      id: 'ap-drill-b19',
      title: 'Refund webhook KeyError after upgrade',
      skills: ['integrations', 'dict_lookup'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'We moved the Paylane webhook endpoint to API version 2026-01 this morning. Since then:',
        '',
        '```text',
        '  File "webhooks/refunds.py", line 3, in refund_summary',
        "KeyError: 'amount'",
        '```',
        '',
        'The Paylane changelog for 2026-01 says: “Refund objects: `amount` is renamed `amount_cents`.” `refund_summary(payload)` returns a line like `re_1: 12.50 USD`.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def refund_summary(payload):
    refund = payload["data"]["object"]
    return f'{refund["id"]}: {refund["amount"] / 100:.2f} {refund["currency"].upper()}'
`,
      solution: py`
def refund_summary(payload):
    refund = payload["data"]["object"]
    return f'{refund["id"]}: {refund["amount_cents"] / 100:.2f} {refund["currency"].upper()}'
`,
      tests: [
        t.eq('refund_summary({"data": {"object": {"id": "re_1", "amount_cents": 1250, "currency": "usd"}}})', '"re_1: 12.50 USD"'),
        t.eq('refund_summary({"data": {"object": {"id": "re_2", "amount_cents": 99, "currency": "eur"}}})', '"re_2: 0.99 EUR"'),
        t.eq('refund_summary({"data": {"object": {"id": "re_3", "amount_cents": 0, "currency": "gbp"}}})', '"re_3: 0.00 GBP"'),
        t.hidden('refund_summary({"data": {"object": {"id": "re_4", "amount_cents": 100000, "currency": "cad"}}})', '"re_4: 1000.00 CAD"')
      ],
      hints: [
        'The KeyError names the key. Where is it read?',
        'Compare the keys the code reads with the keys in the new payload shape from the changelog.',
        'Read the renamed key: `refund["amount_cents"]`.'
      ],
      note: 'After an API version bump, diff the payloads, not just the docs. A KeyError right after an upgrade is usually a renamed or moved field.'
    }),

    debug({
      id: 'ap-drill-b20',
      title: 'Export stops at 100 contacts',
      skills: ['api_client', 'dict_get'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer: “Our CSV export has exactly 100 contacts, but we have 342.”',
        '',
        '```text',
        'GET /v2/contacts?limit=100 -> 200 (100 contacts, next_cursor="c_100")',
        'export finished: 100 contacts',
        '```',
        '',
        '`export_contacts(get_page)` collects every contact. Each page looks like `{"contacts": [...], "next_cursor": "..." or None}`, and the first call passes `cursor=None`.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def export_contacts(get_page):
    contacts = []
    cursor = None
    while True:
        page = get_page(cursor)
        contacts.extend(page["contacts"])
        cursor = page.get("next")
        if cursor is None:
            return contacts
`,
      solution: py`
def export_contacts(get_page):
    contacts = []
    cursor = None
    while True:
        page = get_page(cursor)
        contacts.extend(page["contacts"])
        cursor = page.get("next_cursor")
        if cursor is None:
            return contacts
`,
      tests: [
        t.check('every page is fetched', p(
          'PAGES = {None: {"contacts": [1, 2], "next_cursor": "c_2"}, "c_2": {"contacts": [3, 4], "next_cursor": "c_4"}, "c_4": {"contacts": [5], "next_cursor": None}}',
          'got = export_contacts(lambda c: PAGES[c])',
          'assert got == [1, 2, 3, 4, 5], got'
        )),
        t.check('a single page', p(
          'got = export_contacts(lambda c: {"contacts": ["ana@example.com"], "next_cursor": None})',
          'assert got == ["ana@example.com"], got'
        )),
        t.check('no contacts', p(
          'got = export_contacts(lambda c: {"contacts": [], "next_cursor": None})',
          'assert got == [], got'
        )),
        t.check('two pages', p(
          'PAGES = {None: {"contacts": ["a"], "next_cursor": "x"}, "x": {"contacts": ["b"], "next_cursor": None}}',
          'got = export_contacts(lambda c: PAGES[c])',
          'assert got == ["a", "b"], got'
        ), true)
      ],
      hints: [
        'The log shows the API did send a cursor. Where does the code read it?',
        'Compare the key the code reads with the key in the page shape. What does `.get` return for a key that is not there?',
        '`cursor = page.get("next_cursor")`.'
      ],
      note: '.get on a misspelled or renamed key fails silently by returning None, so the loop ends early with no error. When results are short, check what the code reads against a real response.'
    }),

    debug({
      id: 'ap-drill-b21',
      title: 'Created contacts logged as failures',
      skills: ['http_basics', 'api_client'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'The sync dashboard is red, but a teammate says the contacts do show up in the CRM:',
        '',
        '```text',
        "ERROR create_contact failed status=201 error='unknown error'",
        "ERROR create_contact failed status=201 error='unknown error'",
        '```',
        '',
        '`create_contact(post, contact)` calls `post(path, body)`, which returns `(status, body)`. It reports `ok: True` for any success status, else `ok: False` with the error message.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def create_contact(post, contact):
    status, body = post("/v3/contacts", contact)
    if status == 200:
        return {"ok": True, "status": status, "id": body.get("id")}
    return {"ok": False, "status": status, "error": body.get("message", "unknown error")}
`,
      solution: py`
def create_contact(post, contact):
    status, body = post("/v3/contacts", contact)
    if 200 <= status < 300:
        return {"ok": True, "status": status, "id": body.get("id")}
    return {"ok": False, "status": status, "error": body.get("message", "unknown error")}
`,
      tests: [
        t.eq('create_contact(lambda path, body: (201, {"id": "ct_88"}), {"email": "li@example.com"})', '{"ok": True, "status": 201, "id": "ct_88"}', { name: '201 Created is a success' }),
        t.eq('create_contact(lambda path, body: (200, {"id": "ct_12"}), {"email": "jo@example.com"})["ok"]', 'True'),
        t.eq(
          'create_contact(lambda path, body: (422, {"message": "email is invalid"}), {"email": "nope"})',
          '{"ok": False, "status": 422, "error": "email is invalid"}'
        ),
        t.hidden('create_contact(lambda path, body: (202, {}), {"email": "q@example.com"})["ok"]', 'True'),
        t.hidden('create_contact(lambda path, body: (500, {}), {"email": "q@example.com"})["ok"]', 'False')
      ],
      hints: [
        'Look at the condition that decides success.',
        'Which status does a create endpoint usually return, and which statuses does the condition accept?',
        'Accept the whole 2xx class: `if 200 <= status < 300:`.'
      ],
      note: 'Success is a class of statuses, not one code: 201 Created, 202 Accepted and 204 No Content are all 2xx. Check the range.'
    }),

    debug({
      id: 'ap-drill-b22',
      title: 'Maintenance window paged on-call',
      skills: ['http_basics', 'conditionals'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'On-call was paged 400 times at 03:12 during the CRM’s maintenance window. None of the requests were retried.',
        '',
        '```text',
        "sync alert: status=503 action='alert'",
        "sync alert: status=429 action='alert'",
        '```',
        '',
        '`next_action(status)` tells the sync job what to do: `done` for 2xx, `retry` for 429 or 5xx, and `alert` for anything else.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def next_action(status):
    if 200 <= status < 300:
        return "done"
    if status >= 400:
        return "alert"
    if status >= 500 or status == 429:
        return "retry"
    return "alert"
`,
      solution: py`
def next_action(status):
    if 200 <= status < 300:
        return "done"
    if status >= 500 or status == 429:
        return "retry"
    if status >= 400:
        return "alert"
    return "alert"
`,
      tests: [
        t.eq('next_action(503)', '"retry"'),
        t.eq('next_action(429)', '"retry"'),
        t.eq('next_action(404)', '"alert"'),
        t.eq('next_action(204)', '"done"'),
        t.hidden('next_action(500)', '"retry"'),
        t.hidden('[next_action(400), next_action(301), next_action(200)]', '["alert", "alert", "done"]')
      ],
      hints: [
        'Follow `next_action(503)` through the conditions from the top.',
        'Which condition does 503 meet first? Can the `retry` branch ever be reached?',
        'Check the narrower case before the wider one: move the `retry` check above `status >= 400`.'
      ],
      note: 'In an if chain, the first match wins, so narrow conditions go before wide ones. Here, 5xx and 429 must be checked before "any status of 400 or more".'
    }),

    debug({
      id: 'ap-drill-b23',
      title: 'Outgoing webhook signer crashes',
      skills: ['integrations', 'string_methods'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Every outgoing webhook fails before it is sent:',
        '',
        '```text',
        '  File "webhooks/sign.py", line 6, in sign_payload',
        '    return hmac.new(secret, body, hashlib.sha256).hexdigest()',
        "TypeError: key: expected bytes or bytearray, but got 'str'",
        '```',
        '',
        '`sign_payload(secret, body)` returns the hex HMAC-SHA256 of the raw body bytes. The secret comes from config as a string like `whsec_demo`.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
import hashlib
import hmac


def sign_payload(secret, body):
    return hmac.new(secret, body, hashlib.sha256).hexdigest()
`,
      solution: py`
import hashlib
import hmac


def sign_payload(secret, body):
    return hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
`,
      tests: [
        t.eq('sign_payload("whsec_demo", b\'{"id":"evt_1"}\')', 'hmac.new(b"whsec_demo", b\'{"id":"evt_1"}\', hashlib.sha256).hexdigest()'),
        t.eq('len(sign_payload("whsec_demo", b"{}"))', '64'),
        t.eq('sign_payload("a", b"x") == sign_payload("b", b"x")', 'False', { name: 'the secret matters' }),
        t.hidden('sign_payload("whsec_ümlaut", b"[]")', 'hmac.new("whsec_ümlaut".encode("utf-8"), b"[]", hashlib.sha256).hexdigest()')
      ],
      hints: [
        'The error is about the key, the first argument to `hmac.new`.',
        'Compare the type of `secret` with the type of `body`. Which one is already bytes?',
        'Encode the secret: `hmac.new(secret.encode(), body, hashlib.sha256)`.'
      ],
      note: 'Hashes and HMACs work on bytes. Encode strings (UTF-8) at the edge, once, and keep the raw body as the bytes you received.'
    }),

    debug({
      id: 'ap-drill-b24',
      title: 'Every incoming webhook rejected',
      skills: ['integrations', 'debug_workflow'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'Since we started parsing events in the receiver, every Paylane webhook is rejected. Paylane’s own tester says our secret is right.',
        '',
        '```text',
        'POST /webhooks/paylane -> 401 invalid signature (evt_42)',
        'POST /webhooks/paylane -> 401 invalid signature (evt_43)',
        '```',
        '',
        '`verify_webhook(secret, raw_body, signature)` returns the parsed event if `signature` is the hex HMAC-SHA256 of the request body bytes exactly as Paylane sent them, else None.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
import hashlib
import hmac
import json


def verify_webhook(secret, raw_body, signature):
    event = json.loads(raw_body)
    signed = json.dumps(event).encode()
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature):
        return None
    return event
`,
      solution: py`
import hashlib
import hmac
import json


def verify_webhook(secret, raw_body, signature):
    event = json.loads(raw_body)
    signed = raw_body
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature):
        return None
    return event
`,
      tests: [
        t.check('a genuine webhook is accepted', p(
          'raw = b\'{"id":"evt_42","type":"invoice.paid"}\'',
          'sig = hmac.new(b"whsec_demo", raw, hashlib.sha256).hexdigest()',
          'got = verify_webhook("whsec_demo", raw, sig)',
          'assert got == {"id": "evt_42", "type": "invoice.paid"}, got'
        )),
        t.check('a tampered body is rejected', p(
          'raw = b\'{"id":"evt_42","amount":500}\'',
          'sig = hmac.new(b"whsec_demo", raw, hashlib.sha256).hexdigest()',
          'assert verify_webhook("whsec_demo", b\'{"id":"evt_42","amount":5}\', sig) is None'
        )),
        t.check('the wrong secret is rejected', p(
          'raw = b\'{"id":"evt_43"}\'',
          'sig = hmac.new(b"whsec_other", raw, hashlib.sha256).hexdigest()',
          'assert verify_webhook("whsec_demo", raw, sig) is None'
        )),
        t.check('body bytes are used as sent, spacing and all', p(
          'raw = b\'{ "type":"customer.created",  "id":"evt_44" }\'',
          'sig = hmac.new(b"whsec_demo", raw, hashlib.sha256).hexdigest()',
          'got = verify_webhook("whsec_demo", raw, sig)',
          'assert got == {"type": "customer.created", "id": "evt_44"}, got'
        ), true)
      ],
      hints: [
        'Look at which bytes go into the HMAC.',
        'Compare `raw_body` with `json.dumps(json.loads(raw_body)).encode()` for `{"id":"evt_42"}`. Are they the same bytes?',
        'Sign what was received: `signed = raw_body`.'
      ],
      note: 'Verify a signature over the exact raw bytes received. Parsing and re-serializing changes spacing, key order or escaping, and the HMAC no longer matches.'
    }),

    debug({
      id: 'ap-drill-b25',
      title: 'Daily summary shows a $0 total',
      skills: ['debug_workflow', 'accumulator'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'This morning’s summary email for Copperleaf Tea said “3 orders, total $0.00”.',
        '',
        '```text',
        'FAILED test_summary',
        "  expected {'count': 3, 'total_cents': 4200}",
        "  got      {'count': 3, 'total_cents': 0}",
        '```',
        '',
        '`summarize(lines)` reads `order_id,amount_cents` lines, skips blank ones, and returns the order count and total.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def summarize(lines):
    rows = (line.split(",") for line in lines if line.strip())
    count = sum(1 for _ in rows)
    total = sum(int(cents) for _, cents in rows)
    return {"count": count, "total_cents": total}
`,
      solution: py`
def summarize(lines):
    rows = [line.split(",") for line in lines if line.strip()]
    count = sum(1 for _ in rows)
    total = sum(int(cents) for _, cents in rows)
    return {"count": count, "total_cents": total}
`,
      tests: [
        t.eq('summarize(["o1,1000", "o2,1200", "o3,2000"])', '{"count": 3, "total_cents": 4200}', { name: 'summary' }),
        t.eq('summarize([])', '{"count": 0, "total_cents": 0}'),
        t.eq('summarize(["o1,500", "", "  ", "o2,250"])', '{"count": 2, "total_cents": 750}', { name: 'blank lines skipped' }),
        t.hidden('summarize(["o9,1"])', '{"count": 1, "total_cents": 1}')
      ],
      hints: [
        'The count is right and the total is zero. What do the two lines that compute them both read?',
        'How many times can you loop over a generator expression? What is left in `rows` after the count?',
        'Build a list once: `rows = [line.split(",") for line in lines if line.strip()]`.'
      ],
      note: 'A generator can be consumed once; a second pass sees nothing and fails silently. Use a list when the data is read more than once.'
    }),

    debug({
      id: 'ap-drill-b26',
      title: 'Every handler logs the same event',
      skills: ['functions', 'dict_assign'],
      minutes: 5,
      difficulty: 3,
      prompt: p(
        'From the webhook router log. `evt_7` was a `customer.created` event:',
        '',
        '```text',
        'handled invoice.paid: evt_7',
        'handled invoice.paid: evt_8',
        '```',
        '',
        '`build_handlers(event_types, log)` returns one handler per event type. Each handler appends `"<type>: <event id>"` to `log` for the type it was built for.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def build_handlers(event_types, log):
    handlers = {}
    for event_type in event_types:
        handlers[event_type] = lambda event: log.append(f"{event_type}: {event['id']}")
    return handlers
`,
      solution: py`
def build_handlers(event_types, log):
    handlers = {}
    for event_type in event_types:
        handlers[event_type] = lambda event, event_type=event_type: log.append(f"{event_type}: {event['id']}")
    return handlers
`,
      tests: [
        t.check('each handler knows its own type', p(
          'log = []',
          'h = build_handlers(["customer.created", "invoice.paid"], log)',
          'h["customer.created"]({"id": "evt_7"})',
          'h["invoice.paid"]({"id": "evt_8"})',
          'assert log == ["customer.created: evt_7", "invoice.paid: evt_8"], log'
        )),
        t.check('the last type still works', p(
          'log = []',
          'h = build_handlers(["a", "b"], log)',
          'h["b"]({"id": "e1"})',
          'assert log == ["b: e1"], log'
        )),
        t.check('one handler per type', p(
          'h = build_handlers(["x", "y", "z"], [])',
          'assert sorted(h) == ["x", "y", "z"], sorted(h)'
        )),
        t.check('three types', p(
          'log = []',
          'h = build_handlers(["t1", "t2", "t3"], log)',
          'for name in ["t3", "t1", "t2"]:',
          '    h[name]({"id": "e"})',
          'assert log == ["t3: e", "t1: e", "t2: e"], log'
        ), true)
      ],
      hints: [
        'Every handler prints the last type in the list. When does a lambda read `event_type`?',
        'Compare when the lambda is created (inside the loop) with when it runs (after the loop has finished).',
        'Bind the value now with a default argument: `lambda event, event_type=event_type: ...`.'
      ],
      note: 'Closures look up loop variables when they run, not when they are made, so every one sees the final value. Bind it with a default argument or functools.partial.'
    }),

    debug({
      id: 'ap-drill-b27',
      title: 'Cart items reorder after adding',
      skills: ['set_create', 'dict_create'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Bug report from the mobile team: “After adding items, the cart comes back in a different order, so the list jumps around.”',
        '',
        '```text',
        'FAILED test_order_is_kept',
        '  merge_cart_items([42, 7], [19, 7, 3])',
        '  expected [42, 7, 19, 3]',
        '  got      [3, 42, 19, 7]',
        '```',
        '',
        '`merge_cart_items(existing_ids, added_ids)` returns line ids with no duplicates: existing items first, then new ones in the order they were added.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def merge_cart_items(existing_ids, added_ids):
    return list(set(existing_ids + added_ids))
`,
      solution: py`
def merge_cart_items(existing_ids, added_ids):
    return list(dict.fromkeys(existing_ids + added_ids))
`,
      tests: [
        t.eq('merge_cart_items([42, 7], [19, 7, 3])', '[42, 7, 19, 3]', { name: 'order is kept' }),
        t.eq('merge_cart_items([], [5, 5, 5])', '[5]'),
        t.eq('merge_cart_items([1, 2], [])', '[1, 2]'),
        t.eq('merge_cart_items([30, 10], [20, 10])', '[30, 10, 20]'),
        t.hidden('merge_cart_items([100, 64, 9], [9, 1, 64, 2])', '[100, 64, 9, 1, 2]')
      ],
      hints: [
        'Duplicates are gone, so the problem is the order. Which step loses it?',
        'Does a set remember insertion order? Which built-in container removes duplicate keys but does?',
        '`return list(dict.fromkeys(existing_ids + added_ids))`.'
      ],
      note: 'Sets have no meaningful order. To dedupe while keeping first-seen order, use dict.fromkeys (dicts keep insertion order) or a seen-set loop.'
    }),

    debug({
      id: 'ap-drill-b28',
      title: 'Invoice total shows the last line',
      skills: ['accumulator', 'dict_assign'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer: “Invoice INV-2 for Bluestem Studio lists three items but the total only covers the last one.”',
        '',
        '```text',
        'FAILED test_multi_line_invoice',
        "  expected {'INV-2': 4500}",
        "  got      {'INV-2': 1500}",
        '```',
        '',
        '`invoice_totals(invoices)` maps each invoice id to the sum of `qty * unit_cents` over its lines. An invoice with no lines totals 0.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def invoice_totals(invoices):
    totals = {}
    for invoice in invoices:
        for line in invoice["lines"]:
            subtotal = 0
            subtotal += line["qty"] * line["unit_cents"]
        totals[invoice["id"]] = subtotal
    return totals
`,
      solution: py`
def invoice_totals(invoices):
    totals = {}
    for invoice in invoices:
        subtotal = 0
        for line in invoice["lines"]:
            subtotal += line["qty"] * line["unit_cents"]
        totals[invoice["id"]] = subtotal
    return totals
`,
      tests: [
        t.eq(
          'invoice_totals([{"id": "INV-2", "lines": [{"qty": 1, "unit_cents": 2000}, {"qty": 2, "unit_cents": 500}, {"qty": 1, "unit_cents": 1500}]}])',
          '{"INV-2": 4500}',
          { name: 'a multi-line invoice' }
        ),
        t.eq('invoice_totals([{"id": "INV-1", "lines": [{"qty": 3, "unit_cents": 700}]}])', '{"INV-1": 2100}'),
        t.eq(
          'invoice_totals([{"id": "A", "lines": [{"qty": 1, "unit_cents": 100}, {"qty": 1, "unit_cents": 200}]}, {"id": "B", "lines": [{"qty": 2, "unit_cents": 50}]}])',
          '{"A": 300, "B": 100}'
        ),
        t.hidden('invoice_totals([{"id": "A", "lines": [{"qty": 1, "unit_cents": 900}]}, {"id": "EMPTY", "lines": []}])', '{"A": 900, "EMPTY": 0}', { name: 'an empty invoice after a full one' })
      ],
      hints: [
        'Look at where `subtotal` starts at zero.',
        'How many times does `subtotal = 0` run for one invoice? How many should it?',
        'Reset once per invoice: move `subtotal = 0` above the inner `for line` loop.'
      ],
      note: 'Initialise an accumulator one level outside the loop that adds to it: once per group for a per-group total, once overall for a grand total.'
    }),

    debug({
      id: 'ap-drill-b29',
      title: 'A $12 order shipped free',
      skills: ['conditionals', 'edge_cases'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Finance: “A $12 order to Ohio got free shipping. So did every other small US order this week.”',
        '',
        '```text',
        'FAILED test_small_us_order_pays',
        '  free_shipping({"country": "US", "subtotal_cents": 1200})',
        '  expected False, got True',
        '```',
        '',
        '`free_shipping(order)` is True for orders to the US or Canada with a subtotal of $50 or more.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def free_shipping(order):
    return order["country"] == "US" or order["country"] == "CA" and order["subtotal_cents"] >= 5000
`,
      solution: py`
def free_shipping(order):
    return (order["country"] == "US" or order["country"] == "CA") and order["subtotal_cents"] >= 5000
`,
      tests: [
        t.eq('free_shipping({"country": "US", "subtotal_cents": 1200})', 'False', { name: 'a small US order pays' }),
        t.eq('free_shipping({"country": "US", "subtotal_cents": 6000})', 'True'),
        t.eq('free_shipping({"country": "CA", "subtotal_cents": 1200})', 'False'),
        t.eq('free_shipping({"country": "CA", "subtotal_cents": 5000})', 'True'),
        t.hidden('free_shipping({"country": "DE", "subtotal_cents": 9000})', 'False'),
        t.hidden('free_shipping({"country": "US", "subtotal_cents": 4999})', 'False')
      ],
      hints: [
        'Only US orders are wrong; Canadian ones work. What does that say about how the condition groups?',
        '`and` binds tighter than `or`. Write out how Python groups `a or b and c`.',
        'Add parentheses: `(order["country"] == "US" or order["country"] == "CA") and ...`.'
      ],
      note: 'and binds tighter than or, so a or b and c means a or (b and c). Parenthesise mixed and/or, or use membership: country in ("US", "CA").'
    }),

    debug({
      id: 'ap-drill-b30',
      title: 'A viewer deleted a project',
      skills: ['conditionals', 'backend_routes'],
      minutes: 5,
      difficulty: 2,
      prompt: p(
        'Customer: “A viewer on our team deleted the Q3 roadmap project.”',
        '',
        '```text',
        'FAILED test_viewer_cannot_delete',
        '  can_delete_project({"role": "viewer", "suspended": False})',
        "  expected False, got 'owner'",
        '```',
        '',
        '`can_delete_project(member)` returns True only for admins and owners, and always False for suspended members.',
        '',
        'Fix it.'
      ),
      brokenCode: py`
def can_delete_project(member):
    if member["suspended"]:
        return False
    return member["role"] == "admin" or "owner"
`,
      solution: py`
def can_delete_project(member):
    if member["suspended"]:
        return False
    return member["role"] in ("admin", "owner")
`,
      tests: [
        t.eq('can_delete_project({"role": "viewer", "suspended": False})', 'False', { name: 'a viewer cannot delete' }),
        t.eq('can_delete_project({"role": "admin", "suspended": False})', 'True'),
        t.eq('can_delete_project({"role": "owner", "suspended": False})', 'True'),
        t.eq('can_delete_project({"role": "admin", "suspended": True})', 'False'),
        t.hidden('can_delete_project({"role": "editor", "suspended": False})', 'False')
      ],
      hints: [
        'The test got the string `owner` back. Which part of the return line can produce it?',
        'Python reads it as `(role == "admin") or "owner"`. Is a non-empty string truthy?',
        'Compare the role against both values: `return member["role"] in ("admin", "owner")`.'
      ],
      note: 'x == a or b does not compare x with b; it returns b whenever x != a, and a non-empty b is truthy. Write x in (a, b).'
    })
  ]
}
