/**
 * Online-assessment simulations: the formats the first application responses actually used (Nov 2026: Amazon OA,
 * CodeSignal, TestGorilla, HackerRank). Each is a timed set of problems drawn from units already ready
 * (lib/course/assessment.ts), run in the mock room, scored by hidden tests and logged under `assessment:<format>:<id>`.
 */
export type AssessmentFormat = 'gca' | 'hackerrank' | 'amazon-oa'

export interface AssessmentSpec {
  format: AssessmentFormat
  title: string
  minutes: number
  /** Difficulty of each coding problem, in order (escalating). 3 is a typical Medium. */
  difficulties: number[]
  /** A SQL query to finish too (graded SQL, from FORMAT_SQL_FROM), when there is one ready. */
  sql?: boolean
  note: string
  /** What the real thing adds that the app cannot simulate. */
  outside?: string
}

export const ASSESSMENTS: Record<AssessmentFormat, AssessmentSpec> = {
  gca: {
    format: 'gca',
    title: 'CodeSignal GCA-style',
    minutes: 70,
    difficulties: [2, 3, 3, 4],
    note: 'Four problems in 70 minutes, getting harder. Bank the first two fast and clean; partial credit counts on the last two, so submit what passes.',
  },
  hackerrank: {
    format: 'hackerrank',
    title: 'HackerRank-style',
    minutes: 90,
    difficulties: [3, 4],
    sql: true,
    note: 'Two Mediums and a SQL query in 90 minutes. Read every problem first and start with the one you can finish.',
  },
  'amazon-oa': {
    format: 'amazon-oa',
    title: 'Amazon OA-style',
    minutes: 90,
    difficulties: [3, 4],
    note: 'Two coding problems in 90 minutes. Hidden tests decide it: think through edge cases (empty, one item, duplicates, large input) before submitting.',
    outside:
      'The real OA also has a work-style survey and a work simulation. Answer them as yourself, against the Leadership Principles (customer first, ownership, bias for action, high standards); consistency across similar statements matters more than any one answer.',
  },
}

/** The Format lane during the Sprint: from FORMAT_FROM, three sessions a week alongside the reps (not counted in the target). */
export const FORMAT_FROM = '2026-12-01'
export const FORMAT_LANE: { dow: number; session: 'assessment-gca' | 'build' | 'assessment-alt' | 'sql' }[] = [
  { dow: 1, session: 'assessment-gca' },
  { dow: 2, session: 'sql' },
  { dow: 3, session: 'build' },
  { dow: 4, session: 'sql' },
  { dow: 5, session: 'assessment-alt' },
]

/** Graded SQL (data/exercises/course/sql.ts): Tue and Thu from this date, SQL_PER_SESSION queries a session. */
export const FORMAT_SQL_FROM = '2026-12-07'
export const SQL_PER_SESSION = 4
