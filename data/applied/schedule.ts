import { parseLocal } from '@/lib/dates'

/**
 * The career schedule from Dec 3 (REPS_FINAL_CAREER_ALIGNMENT.md §3): periods, day budgets, the SWE dose and the
 * timed/mock/OA days. Static; lib/applied/plan.ts turns it into a day from what is actually done.
 */

export interface CareerPeriod {
  from: string
  to: string
  label: string
  kind: 'full' | 'light'
  /** Applied minutes: concept, micro-reps, case, mock/communication. */
  applied: { concept: number; reps: number; case: number; comms: number }
  /** SWE lane reps a day (one review item plus new reps). */
  swe: number
  /** Weekdays (0 = Sunday) with one timed DSA problem. */
  timedDays: number[]
  /** Job-search minutes. */
  search: number
}

export const CAREER_PERIODS: CareerPeriod[] = [
  { from: '2026-12-04', to: '2026-12-06', label: 'First days: HTTP, APIs, the product', kind: 'full', applied: { concept: 30, reps: 30, case: 45, comms: 30 }, swe: 4, timedDays: [], search: 30 },
  { from: '2026-12-07', to: '2026-12-13', label: 'Interview week', kind: 'full', applied: { concept: 30, reps: 30, case: 60, comms: 30 }, swe: 6, timedDays: [2, 4], search: 30 },
  { from: '2026-12-14', to: '2026-12-17', label: 'Backend, debugging and data', kind: 'full', applied: { concept: 30, reps: 30, case: 60, comms: 30 }, swe: 6, timedDays: [2, 4], search: 30 },
  { from: '2026-12-18', to: '2027-01-03', label: 'Light days: one narrow case a day', kind: 'light', applied: { concept: 20, reps: 0, case: 30, comms: 10 }, swe: 3, timedDays: [3], search: 10 },
  { from: '2027-01-04', to: '2027-01-18', label: 'Light days: unfamiliar cases', kind: 'light', applied: { concept: 20, reps: 0, case: 35, comms: 10 }, swe: 3, timedDays: [3, 6], search: 10 },
  { from: '2027-01-19', to: '2027-01-31', label: 'Full days: mocks, multi-file fixes, builds', kind: 'full', applied: { concept: 30, reps: 30, case: 60, comms: 30 }, swe: 7, timedDays: [2, 4, 6], search: 30 },
  { from: '2027-02-01', to: '2027-02-28', label: 'Convert: interviews, remediation, breadth', kind: 'full', applied: { concept: 30, reps: 30, case: 60, comms: 30 }, swe: 6, timedDays: [2, 4], search: 30 },
]

export const periodOn = (date: string): CareerPeriod | undefined => CAREER_PERIODS.find((p) => date >= p.from && date <= p.to)

/** The SWE lane's reps on a date (0 outside the career plan). */
export const sweDose = (date: string): number => periodOn(date)?.swe ?? 0

/** Days with a timed mixed mock (replaces the case block): the Dec 5 baseline, weekly after. */
export const MOCK_DAYS = ['2026-12-05', '2026-12-12', '2026-12-16', '2027-01-09', '2027-01-16', '2027-01-23', '2027-01-30', '2027-02-06', '2027-02-13', '2027-02-20', '2027-02-27']

/** Optional online assessments for the SWE lane (every other Saturday in full weeks). */
export const OA_DAYS = ['2027-01-23', '2027-02-06', '2027-02-20']

/** Readiness milestones (lib/applied/readiness.ts). */
export const MILESTONES = [
  { date: '2026-12-07', title: 'Baseline: API and product mock', units: ['p01', 'p02', 'p08'] },
  { date: '2027-01-04', title: 'Build and trace a simple app; SQL; a medium case', units: ['p03', 'p04', 'p06'] },
  { date: '2027-02-01', title: 'Unfamiliar codebase, a mixed mock, clear communication', units: ['p05', 'p06', 'p07', 'p09', 'p10'] },
]

/** Until the interview window closes, the pathway leads with what that interview needs (case codes and lesson ids). */
export const INTERVIEW_FIRST_UNTIL = '2026-12-12'
export const INTERVIEW_FIRST = ['unit:p01', 'lessons:p02', 'A01', 'A02', 'ap-p08-junction-product', 'A03', 'D02', 'W01', 'lessons:p08', 'T01', 'A04', 'A05', 'T02', 'W02', 'S01', 'T03', 'A06']

export const isWeekday = (date: string, days: number[]) => days.includes(parseLocal(date).getDay())

/** SWE four-level builds (data/builds): Wednesdays from the first full week after the light days. They replace that day's SWE reps. */
export const BUILD_DAYS = ['2027-01-20', '2027-01-27', '2027-02-03', '2027-02-10', '2027-02-17', '2027-02-24']
