import type { AppliedMock } from '@/data/applied/types'

/**
 * Timed mixed mocks: cases worked cold in order under one clock. Their cases are kept out of the daily pathway
 * (lib/applied/plan.ts), so a mock is the first time you see them. Order matters: a mock day takes the first one not
 * done yet that fits the day (light days: 40 minutes at most).
 */
export const APPLIED_MOCKS: AppliedMock[] = [
  { id: 'm1-api-data-30', title: 'API troubleshooting and data, 30 minutes', minutes: 30, caseIds: ['a09-malformed-json', 'a10-wrong-id'], format: 'Two short API tickets: reproduce, fix the request, write the reply.' },
  { id: 'm2-codebase-45', title: 'Unfamiliar codebase, 45 minutes', minutes: 45, caseIds: ['c07-stale-cache', 't05-not-enough-evidence'], format: 'Find and fix a defect in a small repo with a regression test, then a ticket where the right move is to ask.' },
  { id: 'm3-ambiguous-support-45', title: 'Ambiguous support queue, 45 minutes', minutes: 45, caseIds: ['t06-queue-priorities', 't07-lab-partner-outage'], format: 'Several customers at once, then a third-party outage: prioritize, escalate with evidence, update.' },
  { id: 'm7-light-ticket-40', title: 'Light: an outage and a privacy ticket, 40 minutes', minutes: 40, caseIds: ['t04-regional-outage', 't09-phi-in-ticket'], format: 'Two tickets on a light day: who owns it, what you can say, what you must redact.' },
  { id: 'm8-light-integrations-40', title: 'Light: async and webhooks, 40 minutes', minutes: 40, caseIds: ['a06-accepted-not-complete', 't10-duplicate-webhooks'], format: 'Accepted is not complete; duplicate deliveries: explain state and a safe replay.' },
  { id: 'm4-practical-build-60', title: 'Practical build, 60 minutes', minutes: 60, caseIds: ['b04-inventory'], format: 'A four-level build: requirements revealed one level at a time, every earlier test kept green.' },
  { id: 'm5-mixed-60', title: 'Mixed: API, SQL and a permission request, 60 minutes', minutes: 62, caseIds: ['a11-dependency-500', 's08-affected-customers', 't08-permission-request'], format: 'A dependency failure, the scope in data, and a request you must not grant.' },
  { id: 'm6-take-home-90', title: 'Multi-customer take-home, 90 minutes', minutes: 88, caseIds: ['t11-out-of-order-status', 't12-missing-unit-regression', 'a12-silent-wrong-filter', 's07-latest-event'], format: 'A take-home-style queue: four customers, mixed evidence; write each update and the escalation.' },
]

export const MOCK_CASE_IDS = new Set(APPLIED_MOCKS.flatMap((m) => m.caseIds))
