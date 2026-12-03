import { APPLIED_UNIT_META } from '@/data/applied/units'
import type { AppliedCase, AppliedMock, AppliedResource, AppliedUnit } from '@/data/applied/types'
import { LESSONS_A } from '@/data/applied/content/lessons-a'
import { LESSONS_B } from '@/data/applied/content/lessons-b'
import { LESSONS_C } from '@/data/applied/content/lessons-c'
import { LESSONS_D } from '@/data/applied/content/lessons-d'
import { REPS_A } from '@/data/applied/content/reps-a'
import { REPS_B } from '@/data/applied/content/reps-b'
import { REPS_C } from '@/data/applied/content/reps-c'
import { REPS_D } from '@/data/applied/content/reps-d'
import { CASES_API } from '@/data/applied/content/cases-api'
import { CASES_SQL } from '@/data/applied/content/cases-sql'
import { CASES_CODE } from '@/data/applied/content/cases-code'
import { CASES_TICKET } from '@/data/applied/content/cases-ticket'
import { CASES_PRODUCT } from '@/data/applied/content/cases-product'
import { CASES_BUILD } from '@/data/applied/content/cases-build'
import { RESOURCES } from '@/data/applied/content/resources'
import { APPLIED_MOCKS } from '@/data/applied/mocks'

/** Everything in the applied lane, composed from the content files (one owner per file). */

const LESSON_ENTRIES = [...LESSONS_A, ...LESSONS_B, ...LESSONS_C, ...LESSONS_D]
const REP_ENTRIES = [...REPS_A, ...REPS_B, ...REPS_C, ...REPS_D]

export { APPLIED_CASE_LESSONS } from '@/data/applied/content-lessons'
export { APPLIED_REP_SECTIONS } from '@/data/applied/content-reps'
export const CASES: AppliedCase[] = [...CASES_API, ...CASES_SQL, ...CASES_CODE, ...CASES_TICKET, ...CASES_PRODUCT, ...CASES_BUILD]
export const CASE_BY_ID: Record<string, AppliedCase> = Object.fromEntries(CASES.map((c) => [c.id, c]))
export const APPLIED_RESOURCES: AppliedResource[] = RESOURCES
export const MOCKS: AppliedMock[] = APPLIED_MOCKS
export const MOCK_BY_ID: Record<string, AppliedMock> = Object.fromEntries(MOCKS.map((m) => [m.id, m]))

export const APPLIED_UNITS: AppliedUnit[] = APPLIED_UNIT_META.map((u) => {
  const cases = CASES.filter((c) => c.unitIds[0] === u.id && !c.worked)
  return {
    id: u.id,
    code: u.code,
    title: u.title,
    why: u.why,
    lessonIds: LESSON_ENTRIES.filter((e) => e.unitId === u.id).map((e) => e.lesson.id),
    repIds: REP_ENTRIES.filter((e) => e.unitId === u.id).flatMap((e) => e.section.exercises.map((x) => x.id)),
    caseIds: cases.map((c) => c.id),
    // The proof: the unit's hardest case(s), worked cold.
    proofCaseIds: [...cases].sort((a, b) => b.difficulty - a.difficulty).slice(0, 2).map((c) => c.id),
    resourceIds: RESOURCES.filter((r) => r.unitId === u.id).map((r) => r.id),
    prerequisites: u.prerequisites
  }
})
export const APPLIED_UNIT_BY_ID: Record<string, AppliedUnit> = Object.fromEntries(APPLIED_UNITS.map((u) => [u.id, u]))
export const WORKED_CASES: AppliedCase[] = CASES.filter((c) => c.worked)
