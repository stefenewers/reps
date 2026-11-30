import { ASSESSMENTS, FORMAT_FROM, FORMAT_LANE, FORMAT_SQL_FROM, SQL_PER_SESSION, type AssessmentFormat, type AssessmentSpec } from '@/data/assessments'
import { SECTION_BY_ID } from '@/data/course'
import { LAB_BY_ID } from '@/data/course/lessons'
import { labProgress } from '@/lib/course/labs'
import { readyStatuses } from '@/lib/course/prep-plan'
import { unitInventory } from '@/lib/course/routing'
import type { OverlayInput } from '@/lib/course/sprint-day'
import { daysBetween, parseLocal } from '@/lib/dates'
import type { Exercise, MockResult } from '@/lib/types'

/** A coding problem that reads like an assessment question: code, not a lab or checkpoint, a capstone/pattern/interview rep. */
export const assessable = (e: Exercise) =>
  e.kind === 'code' && !e.lab && !e.gate && (e.repType === 'capstone' || e.stage === 'pattern' || e.stage === 'interview') && (e.difficulty ?? 2) >= 2

export interface Assessment {
  spec: AssessmentSpec
  /** Stable for the day: picked from attempts before it. */
  id: string
  exerciseIds: string[]
}

/**
 * The day's assessment: one problem per requested difficulty (nearest available), from ready units, never-passed first
 * then passed longest ago, at most one per unit while units last. Stable within a day.
 */
export function assessmentFor(format: AssessmentFormat, date: string, input: OverlayInput, sqlIds: string[] = []): Assessment {
  const spec = ASSESSMENTS[format]
  const before = input.attempts.filter((a) => a.date < date)
  const lastPass = new Map<string, string>()
  for (const a of before) if (a.passed && a.completedAt && !a.solutionViewed && a.date > (lastPass.get(a.exerciseId) ?? '')) lastPass.set(a.exerciseId, a.date)
  const pool = new Map<string, { e: Exercise; unitId: string }>()
  for (const s of readyStatuses(date, input)) for (const e of [...s.path, ...unitInventory(s.unit, input)]) if (assessable(e) && !pool.has(e.id)) pool.set(e.id, { e, unitId: s.unit.id })
  const freshness = (id: string) => lastPass.get(id) ?? ''
  const picked: string[] = []
  const units = new Set<string>()
  for (const want of spec.difficulties) {
    const options = [...pool.values()]
      .filter((x) => !picked.includes(x.e.id))
      .sort(
        (a, b) =>
          Number(units.has(a.unitId)) - Number(units.has(b.unitId)) ||
          Math.abs((a.e.difficulty ?? 2) - want) - Math.abs((b.e.difficulty ?? 2) - want) ||
          freshness(a.e.id).localeCompare(freshness(b.e.id)) ||
          a.e.id.localeCompare(b.e.id)
      )
    const next = options[0]
    if (!next) break
    picked.push(next.e.id)
    units.add(next.unitId)
  }
  const sql = spec.sql ? sqlIds.slice(0, 1) : []
  return { spec, id: `${format}-${date}`, exerciseIds: [...picked, ...sql] }
}

/** The next graded SQL queries: never passed first (in order), then passed longest ago. Stable within a day. */
export function sqlNext(date: string, input: Pick<OverlayInput, 'attempts'>, n = SQL_PER_SESSION): string[] {
  const all = (SECTION_BY_ID['prep-sql']?.exercises ?? []).map((e) => e.id)
  const lastPass = new Map<string, string>()
  for (const a of input.attempts) if (a.date < date && a.passed && a.completedAt && !a.solutionViewed && a.date > (lastPass.get(a.exerciseId) ?? '')) lastPass.set(a.exerciseId, a.date)
  return [...all].sort((a, b) => (lastPass.get(a) ?? '').localeCompare(lastPass.get(b) ?? '') || all.indexOf(a) - all.indexOf(b)).slice(0, n)
}

/** The SQL query a HackerRank-style assessment ends with: the next one at difficulty 3+. */
export function sqlForAssessment(date: string, input: Pick<OverlayInput, 'attempts' | 'exercises'>): string[] {
  const next = sqlNext(date, input, 40).find((id) => (input.exercises[id]?.difficulty ?? 2) >= 3)
  return next ? [next] : []
}

export type FormatSession =
  | { kind: 'assessment'; format: AssessmentFormat; title: string; minutes: number; note: string }
  | { kind: 'build'; title: string; minutes: number; note: string; labId: string }
  | { kind: 'sql'; title: string; minutes: number; note: string; exerciseIds: string[] }

/** The Sprint's Format lane for a date (Mon: GCA-style, Wed: a 4-level build, Fri: HackerRank- or Amazon-style, alternating weeks). */
export function formatLaneOn(date: string, input: OverlayInput): FormatSession | undefined {
  if (date < FORMAT_FROM) return undefined
  const slot = FORMAT_LANE.find((x) => x.dow === parseLocal(date).getDay())
  if (!slot) return undefined
  if (slot.session === 'sql') {
    if (date < FORMAT_SQL_FROM) return undefined
    return { kind: 'sql', title: 'Graded SQL', minutes: 30, exerciseIds: sqlNext(date, input), note: 'Four queries, checked against hidden data with NULLs, ties and duplicates. Write each query before running it.' }
  }
  if (slot.session === 'build') {
    const labId = ['lab-inmemory-db', 'lab-bank-system'].find((id) => LAB_BY_ID[id] && !labProgress(LAB_BY_ID[id], input.labStates[id], input.attempts).done) ?? 'lab-inmemory-db'
    return {
      kind: 'build',
      labId,
      minutes: 90,
      title: 'CodeSignal-style 4-level build',
      note: 'One project in four levels, each extending the last. Finish level 1 cleanly before moving on; tests per level.',
    }
  }
  const format: AssessmentFormat = slot.session === 'assessment-gca' ? 'gca' : Math.floor(daysBetween(FORMAT_FROM, date) / 7) % 2 === 0 ? 'hackerrank' : 'amazon-oa'
  const spec = ASSESSMENTS[format]
  return { kind: 'assessment', format, title: spec.title, minutes: spec.minutes, note: spec.note }
}

export interface AssessmentScore {
  id: string
  format: string
  date: string
  passed: number
  total: number
  tests: number
  testsTotal: number
}

/** Logged assessment results (study_state `assessment:<format>-<date>:<runId>`), newest first. */
export function assessmentScores(rows: { id: string; value: unknown }[]): AssessmentScore[] {
  return rows
    .filter((r) => r.id.startsWith('assessment:'))
    .map((r) => {
      const v = r.value as MockResult
      return {
        id: r.id,
        format: v.mockId.replace(/-\d{4}-\d{2}-\d{2}$/, ''),
        date: (v.completedAt ?? v.startedAt).slice(0, 10),
        passed: v.problems.filter((p) => p.passed).length,
        total: v.problems.length,
        tests: v.problems.reduce((n, p) => n + p.testsPassed, 0),
        testsTotal: v.problems.reduce((n, p) => n + p.testsTotal, 0),
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}
