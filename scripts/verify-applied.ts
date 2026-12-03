/**
 * Verifies the applied lane (data/applied) with local python3:
 *  - structure (ids, units, evidence, repair links, rubric fields) for every case, lesson and resource;
 *  - each case's canonical answer passes every objective check, and its starter fails at least one;
 *  - progressive builds pass every stage cumulatively;
 *  - the micro-reps run through the same checker as the rest of the curriculum.
 *   npx tsx scripts/verify-applied.ts [case-id-prefix]
 */
import { APPLIED_CASE_LESSONS, APPLIED_REP_SECTIONS, APPLIED_RESOURCES, APPLIED_UNITS, CASES, MOCKS } from '@/data/applied'
import { LESSON_BY_ID } from '@/data/course/lessons'
import { caseJobs, caseProblems, lessonProblems } from '@/lib/applied/verify'
import { runPythonBatch, verifyExercises } from '@/lib/content-check'

const only = process.argv[2]
const cases = only ? CASES.filter((c) => c.id.startsWith(only) || c.code.toLowerCase().startsWith(only.toLowerCase())) : CASES
const reps = APPLIED_REP_SECTIONS.flatMap((s) => s.exercises)
const problems: string[] = []

problems.push(...caseProblems(cases, { unitIds: new Set(APPLIED_UNITS.map((u) => u.id)), lessonIds: new Set(Object.keys(LESSON_BY_ID)), repIds: new Set(reps.map((r) => r.id)) }))
if (!only) {
  problems.push(...lessonProblems(APPLIED_CASE_LESSONS))
  for (const l of APPLIED_CASE_LESSONS) if (!l.id.startsWith('ap-')) problems.push(`${l.id}: applied lesson ids start with ap-`)
  for (const r of reps) if (!r.id.startsWith('ap-')) problems.push(`${r.id}: applied rep ids start with ap-`)
  problems.push(...verifyExercises(reps))
  for (const r of APPLIED_RESOURCES) {
    if (!LESSON_BY_ID[r.fallbackLessonId]) problems.push(`${r.id}: fallback lesson ${r.fallbackLessonId} does not exist`)
    if (!APPLIED_UNITS.some((u) => u.id === r.unitId)) problems.push(`${r.id}: unknown unit ${r.unitId}`)
    if (!r.checkedOn && !r.optional) problems.push(`${r.id}: an unchecked resource must be optional`)
  }
  for (const m of MOCKS) for (const id of m.caseIds) if (!CASES.some((c) => c.id === id)) problems.push(`mock ${m.id}: unknown case ${id}`)
}

const jobs = caseJobs(cases)
const results = runPythonBatch(jobs.map((j) => ({ id: j.id, code: j.code, tests: j.tests ?? [] })))
for (const j of jobs) {
  const r = results.get(j.id)
  if (!r) {
    problems.push(`${j.id}: no result`)
    continue
  }
  const allPass = !r.error && r.tests.length > 0 && r.tests.every((t) => t.passed)
  if (j.expect === 'pass' && !allPass) {
    const bad = r.error ? r.error : r.tests.filter((t) => !t.passed).map((t) => `${t.name}: ${t.error ?? `expected ${t.expected} got ${t.actual}`}`).join('; ')
    problems.push(`${j.id}: canonical answer fails: ${bad}`)
  }
  if (j.expect === 'fail' && allPass) problems.push(`${j.id}: the starter already passes every check (the case tests nothing)`)
}

const counts = {
  units: APPLIED_UNITS.length,
  lessons: APPLIED_CASE_LESSONS.length,
  reps: reps.length,
  cases: Object.fromEntries(['api', 'sql', 'codebase', 'ticket', 'product', 'build'].map((k) => [k, CASES.filter((c) => c.kind === k && !c.worked).length])),
  worked: CASES.filter((c) => c.worked).length,
  mocks: MOCKS.length,
  resources: APPLIED_RESOURCES.length
}
console.log(JSON.stringify(counts))
if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'))
  process.exit(1)
}
console.log(`Applied content verified: ${cases.length} cases, ${jobs.length} Python runs.`)
