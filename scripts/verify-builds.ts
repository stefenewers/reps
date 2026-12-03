/**
 * Verifies the progressive builds (data/builds) with local python3, through the same harness as the browser:
 *  - structure: unique ids, four levels, 5+ visible and 2+ hidden tests per level, expected values are Python literals;
 *  - the reference `solution` passes every test of every level;
 *  - `solutionAtLevel2` passes every level 1 and 2 test and fails at least one level 3 test;
 *  - the starter code fails at least one level 1 test;
 *  - every test runs well under a second on the reference solution.
 *   npx tsx scripts/verify-builds.ts [build-id]
 */
import { BUILDS, BUILD_HELPER } from '@/data/builds'
import type { ProgressiveBuild } from '@/data/builds'
import { runPythonBatch } from '@/lib/content-check'
import type { TestCase } from '@/lib/types'

/** Per-test budget on the reference solution (the browser runs Pyodide, several times slower than CPython). */
const MAX_SECONDS = 0.1

const only = process.argv[2]
const builds = only ? BUILDS.filter((b) => b.id === only) : BUILDS
const problems: string[] = []

type Job = { id: string; code: string; tests: TestCase[] }
const jobs: Job[] = []

// ── structure ────────────────────────────────────────────────────────────────
const seen = new Set<string>()
for (const b of BUILDS) {
  if (seen.has(b.id)) problems.push(`${b.id}: duplicate id`)
  seen.add(b.id)
}
if (!only && BUILDS.length !== 6) problems.push(`expected 6 builds, found ${BUILDS.length}`)
if (only && !builds.length) problems.push(`no build with id ${only}`)

function structure(b: ProgressiveBuild) {
  const where = b.id
  if (!b.id.startsWith('b-')) problems.push(`${where}: build ids start with b-`)
  if (b.minutes !== 90) problems.push(`${where}: minutes must be 90`)
  if (!b.title.trim() || !b.intro.trim()) problems.push(`${where}: empty title or intro`)
  if (!new RegExp(`^class ${b.className}\\b`, 'm').test(b.starterCode)) problems.push(`${where}: starter code does not define ${b.className}`)
  if (!b.solution.includes(`class ${b.className}`) || !b.solutionAtLevel2.includes(`class ${b.className}`)) problems.push(`${where}: a reference does not define ${b.className}`)
  if (b.levels.length !== 4) problems.push(`${where}: needs exactly 4 levels, has ${b.levels.length}`)
  b.levels.forEach((level, i) => {
    const at = `${where} L${i + 1}`
    if (!level.title.trim() || !level.spec.trim()) problems.push(`${at}: empty title or spec`)
    const visible = level.tests.filter((t) => !t.hidden).length
    const hidden = level.tests.length - visible
    if (visible < 5) problems.push(`${at}: needs 5+ visible tests, has ${visible}`)
    if (hidden < 2) problems.push(`${at}: needs 2+ hidden tests, has ${hidden}`)
    const names = new Set<string>()
    for (const t of level.tests) {
      if (!t.name) problems.push(`${at}: a test has no name`)
      else if (names.has(t.name)) problems.push(`${at}: duplicate test name "${t.name}"`)
      names.add(t.name ?? '')
      if (!t.call || t.expected === undefined) problems.push(`${at} "${t.name}": needs call and expected`)
    }
  })
}

// ── Python jobs ──────────────────────────────────────────────────────────────
const levelTests = (b: ProgressiveBuild, levels: number[]) => levels.flatMap((i) => b.levels[i].tests)

/** Runs the call once under a timer; fails when the call is slower than MAX_SECONDS. */
const timed = (t: TestCase): TestCase => ({
  name: `${t.name} (timing)`,
  check: [
    'import time as _t',
    '_start = _t.perf_counter()',
    `${t.call}`,
    '_spent = _t.perf_counter() - _start',
    `assert _spent < ${MAX_SECONDS}, f'took {_spent:.3f}s'`
  ].join('\n')
})

/** The expected value must be a plain Python literal (ast.literal_eval), not an arbitrary expression. */
const literal = (t: TestCase): TestCase => ({
  name: `${t.name} (literal)`,
  check: `__import__('ast').literal_eval(${JSON.stringify(t.expected ?? '')})`
})

for (const b of builds) {
  structure(b)
  const all = levelTests(b, [0, 1, 2, 3])
  jobs.push({ id: `${b.id}::solution`, code: b.solution + BUILD_HELPER, tests: all })
  jobs.push({ id: `${b.id}::timing`, code: b.solution + BUILD_HELPER, tests: all.map(timed) })
  jobs.push({ id: `${b.id}::literals`, code: '', tests: all.map(literal) })
  jobs.push({ id: `${b.id}::l2-early`, code: b.solutionAtLevel2 + BUILD_HELPER, tests: levelTests(b, [0, 1]) })
  jobs.push({ id: `${b.id}::l2-l3`, code: b.solutionAtLevel2 + BUILD_HELPER, tests: levelTests(b, [2]) })
  jobs.push({ id: `${b.id}::starter`, code: b.starterCode + BUILD_HELPER, tests: levelTests(b, [0]) })
}

const results = runPythonBatch(jobs)
let runs = 0
for (const job of jobs) {
  const r = results.get(job.id)
  const [id, what] = job.id.split('::')
  if (!r) {
    problems.push(`${id} ${what}: no result`)
    continue
  }
  runs += r.tests.length
  const failed = r.tests.filter((t) => !t.passed)
  const detail = (list: typeof failed) =>
    list.map((t) => `\n    ${t.name}: ${t.error ?? `expected ${t.expected}, got ${t.actual}`}`).join('')
  if (r.error) {
    problems.push(`${id} ${what}: code raised: ${r.error}`)
    continue
  }
  switch (what) {
    case 'solution':
      if (failed.length) problems.push(`${id}: the solution fails ${failed.length} test(s):${detail(failed)}`)
      break
    case 'timing':
      if (failed.length) problems.push(`${id}: slow tests (budget ${MAX_SECONDS}s each):${detail(failed)}`)
      break
    case 'literals':
      if (failed.length) problems.push(`${id}: expected values that are not Python literals:${detail(failed)}`)
      break
    case 'l2-early':
      if (failed.length) problems.push(`${id}: solutionAtLevel2 fails level 1-2 test(s):${detail(failed)}`)
      break
    case 'l2-l3':
      if (!failed.length) problems.push(`${id}: solutionAtLevel2 already passes every level 3 test (level 3 tests nothing new)`)
      break
    case 'starter':
      if (!failed.length) problems.push(`${id}: the starter code already passes every level 1 test`)
      break
  }
}

for (const b of builds) {
  const counts = b.levels.map((l, i) => `L${i + 1} ${l.tests.filter((t) => !t.hidden).length}+${l.tests.filter((t) => t.hidden).length}`)
  console.log(`${b.id.padEnd(10)} ${b.className.padEnd(13)} ${counts.join('  ')}  (visible+hidden)`)
}
if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'))
  process.exit(1)
}
const total = builds.reduce((n, b) => n + b.levels.reduce((m, l) => m + l.tests.length, 0), 0)
console.log(`Builds verified: ${builds.length} builds, ${total} tests, ${runs} Python checks.`)
