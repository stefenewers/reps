import { APPLIED_UNITS, CASES } from '@/data/applied'
import { MILESTONES } from '@/data/applied/schedule'
import type { CaseState } from '@/data/applied/types'
import { LESSON_BY_ID } from '@/data/course/lessons'
import { caseKey, caseStatus } from '@/lib/applied/score'
import type { Attempt } from '@/lib/types'

/**
 * Applied readiness, kept separate from the SWE readiness read: observed evidence per unit (lessons read, reps passed,
 * cases passed cold), what is missing, and where to repair. No percentages: two distinct independent case passes make a
 * unit "ready" (all of them when it has fewer; lessons and reps when it has none); one is "emerging".
 */

export interface UnitReadiness {
  unitId: string
  code: string
  title: string
  lessons: { done: number; total: number }
  reps: { done: number; total: number }
  cases: { tried: number; passed: number; independent: number; total: number }
  level: 'not started' | 'learning' | 'emerging' | 'ready'
  missing: string[]
  repair: { id: string; title: string }[]
}

export function appliedReadiness(attempts: Attempt[], state: (key: string) => unknown): UnitReadiness[] {
  const passed = new Set(attempts.filter((a) => a.passed && a.completedAt && !a.solutionViewed).map((a) => a.exerciseId))
  return APPLIED_UNITS.map((u) => {
    const lessonsDone = u.lessonIds.filter((id) => Boolean((state(`lesson:${id}`) as { completedOn?: string } | undefined)?.completedOn)).length
    const repsDone = u.repIds.filter((id) => passed.has(id)).length
    const statuses = u.caseIds.map((id) => ({ id, s: caseStatus(state(caseKey(id)) as CaseState | undefined) }))
    const tried = statuses.filter((x) => x.s.tried).length
    const passedCases = statuses.filter((x) => x.s.passed).length
    const independent = statuses.filter((x) => x.s.independentPass).length
    // Two independent case passes make a unit ready; a unit with fewer cases needs them all, and a unit with none is
    // ready on its lessons and practice reps alone.
    const need = Math.min(2, u.caseIds.length)
    const studied = lessonsDone === u.lessonIds.length && repsDone === u.repIds.length
    const level: UnitReadiness['level'] =
      need === 0 ? (studied ? 'ready' : lessonsDone || repsDone ? 'learning' : 'not started') : independent >= need ? 'ready' : independent >= 1 ? 'emerging' : lessonsDone || repsDone || tried ? 'learning' : 'not started'
    const missing: string[] = []
    if (lessonsDone < u.lessonIds.length) missing.push(`${u.lessonIds.length - lessonsDone} lesson${u.lessonIds.length - lessonsDone === 1 ? '' : 's'} to read`)
    if (repsDone < u.repIds.length) missing.push(`${u.repIds.length - repsDone} practice reps`)
    if (independent < need) missing.push(`${need - independent} more independent case pass${need - independent === 1 ? '' : 'es'}`)
    const failed = statuses.filter((x) => x.s.tried && !x.s.passed).map((x) => CASES.find((c) => c.id === x.id)!)
    const repair = [...new Set(failed.flatMap((c) => c.repair.lessonIds))].map((id) => ({ id, title: LESSON_BY_ID[id]?.title ?? id }))
    return { unitId: u.id, code: u.code, title: u.title, lessons: { done: lessonsDone, total: u.lessonIds.length }, reps: { done: repsDone, total: u.repIds.length }, cases: { tried, passed: passedCases, independent, total: u.caseIds.length }, level, missing, repair }
  })
}

export function milestoneStatus(units: UnitReadiness[]) {
  return MILESTONES.map((m) => {
    const us = units.filter((u) => m.units.includes(u.unitId))
    return { ...m, units: us, met: us.every((u) => u.level === 'ready' || u.level === 'emerging') }
  })
}
