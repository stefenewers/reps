import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { SECTION_BY_ID } from '@/data/course'
import { GATE_BY_ID, GATE_OF_EXERCISE } from '@/data/course/gates'
import { LAB_BY_ID, LABS } from '@/data/course/lessons'
import {
  BIG_TECH_PACK,
  isBigTech,
  MOCK_UNITS,
  SPRINT_CAP,
  SPRINT_END,
  SPRINT_PATHS,
  SPRINT_PREREQS,
  SPRINT_START,
  SPRINT_UNITS
} from '@/data/course/sprint'
import { UNIT_BY_ID, UNITS } from '@/data/course/units'
import { EXERCISE_BY_ID } from '@/data/curriculum'
import { MOCKS } from '@/data/mocks'
import { SKILLS } from '@/data/skills'
import { createContracts } from '@/lib/course/contract'
import { courseDailyPlan } from '@/lib/course/daily-plan'
import { exportInput, type ExportLike } from '@/lib/course/export-input'
import { labProgress } from '@/lib/course/labs'
import { prepDayOn, prepMockAllowed, storyKey } from '@/lib/course/prep-plan'
import { mockPolicy, transferGrade } from '@/lib/course/readiness'
import { courseQueue, courseStatus, type UnitStatus } from '@/lib/course/routing'
import { fadeFor, fadeSequence, nextFade, scaffoldKey, scaffoldProgress } from '@/lib/course/scaffold'
import { sprintDayOn, sprintPlanAsOf } from '@/lib/course/sprint-day'
import { trainingDaysBetween } from '@/lib/course/sprint-plan'
import { addDays, parseLocal } from '@/lib/dates'
import { MemoryLocalStore } from '@/lib/storage/local'
import { RepsRepository } from '@/lib/storage/repository'
import { SyncEngine } from '@/lib/storage/sync'
import { TABLES, type Table } from '@/lib/storage/types'
import { DAY_BY_DATE, LAST_DAY } from '@/data/curriculum'
import type { Attempt } from '@/lib/types'

/**
 * Sprint (Nov 16–30) and Prep (from Dec 1) on progress shaped like the learner's real export: a sanitized copy
 * (lib/course/__fixtures__/progress-nov16.json: code and free text redacted), or private/progress.json when present.
 */
const FIXTURE = existsSync('private/progress.json') ? 'private/progress.json' : 'lib/course/__fixtures__/progress-nov16.json'
const load = (file = FIXTURE) => JSON.parse(readFileSync(file, 'utf8')) as ExportLike & Record<Table, { id: string }[]> & { app: 'reps'; version: 1; exportedAt: string }
const bundle = load()
const input = exportInput(bundle)
const at = (date: string) => ({ attempts: input.attempts, mastery: input.mastery, exercises: input.exercises, sections: input.sections, today: date })
const FAST = { flushDelayMs: { attempts: 0, skill_mastery: 0, daily_progress: 0, review_queue: 0, generated_reps: 0, study_state: 0 }, retryDelaysMs: [20] }

function freshRepo() {
  const engine = new SyncEngine(new MemoryLocalStore(), null, FAST)
  const repo = new RepsRepository(engine, { skillIds: SKILLS.map((s) => s.id), dayFor: (d) => DAY_BY_DATE[d], lastDay: LAST_DAY })
  return { engine, repo }
}

const overlayDates = () => {
  const out: string[] = []
  for (let d = SPRINT_START; d <= '2026-12-31'; d = addDays(d, 1)) out.push(d)
  return out
}

test('1. progress is preserved: rows round-trip exactly, every new function runs on it, nothing is written', async () => {
  const { engine, repo } = freshRepo()
  await engine.start()
  // Load every table as stored (no recomputation), as a synced device holds it.
  for (const t of TABLES) await engine.save(t, bundle[t] as never)
  const before = Object.fromEntries(TABLES.map((t) => [t, structuredClone(engine.all(t))]))
  const out = repo.exportData()
  for (const t of TABLES) assert.deepEqual(out[t], bundle[t], `${t}: export gives back every row as it was`)
  assert.deepEqual(out.rowCounts, Object.fromEntries(TABLES.map((t) => [t, bundle[t].length])))

  // The generated rep (gen-*) resolves through generated_reps; nothing drops or crashes on it.
  const gen = input.attempts.find((a) => a.exerciseId.startsWith('gen-'))
  assert.ok(gen && input.exercises[gen.exerciseId], 'the generated rep resolves')

  // Every new function, over the whole overlay window.
  const live = { ...input, review: repo.reviews(), state: (k: string) => repo.state(k) }
  for (const date of overlayDates()) {
    courseStatus(at(date))
    courseQueue(courseStatus(at(date)), at(date), new Set())
    courseDailyPlan(date, live)
    createContracts(live).dayContract(date)
    sprintDayOn(date, live)
    prepDayOn(date, live)
  }
  for (const lab of LABS.filter((l) => l.scaffold)) {
    scaffoldProgress(lab, repo.state(scaffoldKey(lab.id)))
    fadeFor(lab, LABS, input.labStates, {}, input.attempts)
  }
  for (const t of TABLES) assert.deepEqual(engine.all(t), before[t], `${t}: no row added, removed or changed`)

  // New study-state keys are only scaffold:* and story:*, and they never collide with an existing key.
  const keys = new Set(bundle.study_state.map((r) => r.id))
  for (const lab of LABS) assert.ok(!keys.has(scaffoldKey(lab.id)) || scaffoldKey(lab.id).startsWith('scaffold:'))
  assert.ok([...keys].every((k) => !k.startsWith('scaffold:') && !k.startsWith('story:')), 'the export has no keys in the new namespaces')
  assert.ok(storyKey('star-hard-bug').startsWith('story:'))

  // Import into a fresh device: the imported tables come back row for row (mastery and daily progress are derived and recomputed, as before).
  const other = freshRepo()
  await other.engine.start()
  await other.repo.importData(bundle)
  const back = other.repo.exportData()
  for (const t of ['attempts', 'review_queue', 'generated_reps', 'study_state'] as const)
    assert.deepEqual(
      [...back[t]].sort((a, b) => a.id.localeCompare(b.id)),
      [...bundle[t]].sort((a, b) => a.id.localeCompare(b.id)),
      `${t}: importData → exportData is lossless`
    )
  // A version-1 bundle without the new export fields still imports.
  const old = structuredClone(bundle) as Record<string, unknown>
  delete old.rowCounts
  delete old.syncStatus
  await assert.doesNotReject(freshRepo().repo.importData(old))
})

test('2. credit carries over: on Nov 16 weeks 1–3 add no teaching, the sprint starts with windows, review leads with shaky items, and ends by Nov 30', () => {
  const plan = sprintPlanAsOf('2026-11-16', input)
  const day = plan.days[0]
  assert.equal(day.date, '2026-11-16')
  const allNew = plan.days.flatMap((d) => d.newReps)
  assert.ok(allNew.every((r) => UNIT_BY_ID[r.unitId].week > 3 || UNIT_BY_ID[r.unitId].sprintOnly), 'no weeks 1–3 teaching')
  assert.equal(day.newReps[0].unitId, 'w4-windows')
  assert.ok(day.review.length > 0 && day.review[0].why === 'shaky', 'shaky review items come first')
  assert.ok(day.review.length <= 4)
  assert.equal(plan.behindBy, 0)
  assert.ok(plan.endsOn && plan.endsOn <= SPRINT_END, `ends ${plan.endsOn}`)
  // A passed rep never comes back as new work.
  const passed = new Set(input.attempts.filter((a) => a.passed && a.completedAt && !a.solutionViewed).map((a) => a.exerciseId))
  assert.ok(allNew.every((r) => !passed.has(r.exerciseId)))

  // Half the heaps sprint path already passed: less left, and the sprint ends no later.
  const half = SPRINT_PATHS['w9-heaps'].slice(0, 9)
  const extra: Attempt[] = half.map((id, i) => ({
    ...input.attempts[0],
    id: `half-${i}`,
    exerciseId: id,
    date: '2026-11-15',
    skills: EXERCISE_BY_ID[id].skills,
    stage: EXERCISE_BY_ID[id].stage,
    passed: true,
    solutionViewed: false,
    hintsUsed: 0,
    attemptsBeforePass: 0,
    startedAt: '2026-11-15T15:00:00Z',
    completedAt: '2026-11-15T15:05:00Z'
  }))
  const faster = sprintPlanAsOf('2026-11-16', { ...input, attempts: [...input.attempts, ...extra] })
  assert.equal(faster.remaining, plan.remaining - half.length)
  assert.ok(faster.endsOn! <= plan.endsOn!, `${faster.endsOn} <= ${plan.endsOn}`)
})

test('3. pre-sprint identity: every day before Nov 16 is exactly what main computed', async () => {
  const { execFileSync } = await import('node:child_process')
  const now = execFileSync('npx', ['tsx', 'scripts/pre-sprint-snapshot.ts', 'lib/course/__fixtures__/progress-nov16.json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  assert.deepEqual(JSON.parse(now), JSON.parse(readFileSync('lib/course/__fixtures__/pre-sprint-snapshot.json', 'utf8')))
})

test('4. from Nov 16 grids wait on queue basics, not trees; the big-tech pack is not required before the Level-up (Dec 18) and never in the Sprint plan', () => {
  const nov28 = courseStatus(at('2026-11-28'))
  const grids = nov28.find((s) => s.unit.id === 'w8-grids')!
  assert.ok(!grids.blockedBy.includes('w7-trees') && !grids.blockedBy.includes('w8-queue-bfs'), `grids blocked by ${grids.blockedBy}`)
  assert.deepEqual(UNIT_BY_ID['w8-grids'].prerequisites, ['w8-queue-bfs'], 'units.ts itself is untouched')
  for (const date of overlayDates()) {
    const statuses = courseStatus(at(date))
    assert.ok(
      date >= '2026-12-18' || courseQueue(statuses, at(date), new Set()).every((q) => !q.required || !isBigTech(q.unitId)),
      `${date}: a big-tech unit is required`
    )
    const day = sprintDayOn(date, input)
    if (day) assert.ok([...day.newReps.map((r) => r.unitId), ...day.gates.map((g) => g.unitId)].every((u) => !isBigTech(u)), `${date}: big-tech in the sprint plan`)
  }
})

test('5. target math: weekdays in the band (20–24 to Nov 30, 15–18 from Dec 1), Saturdays lower; an impossible backlog says "behind by N" and spills into Prep’s first week', () => {
  const plan = sprintPlanAsOf('2026-11-16', input)
  const full = plan.days.filter((d) => parseLocal(d.date).getDay() !== 6 && d.newReps.length && d.date < plan.endsOn!)
  for (const d of plan.days) {
    const sat = parseLocal(d.date).getDay() === 6
    assert.ok(d.target <= (d.date < '2026-12-01' ? 24 : SPRINT_CAP), `${d.date}: ${d.target}`)
    if (sat && d.date < '2026-11-30') assert.ok(d.target < 20, `${d.date} (Saturday): ${d.target}`)
  }
  // A day whose remaining work waits on tomorrow's checkpoint asks only for what exists; nearly every full day sits in the band.
  assert.ok(full.filter((d) => d.target >= 15).length >= full.length * 0.8, full.map((d) => `${d.date}:${d.target}`).join(' '))
  // Nothing done from Nov 16 to Dec 15: two training days left cannot hold the sprint.
  const late = sprintPlanAsOf('2026-12-16', input)
  assert.ok(late.behindBy > 0, 'behind')
  assert.ok(late.days.every((d) => d.behindBy === late.behindBy))
  const spill = late.days.filter((d) => d.kind === 'spill')
  assert.ok(spill.length && spill.every((d) => d.date > SPRINT_END && d.date <= '2026-12-23'), 'spills into Dec 18–23')
  assert.ok(late.days.filter((d) => d.kind === 'weekday').every((d) => d.target === SPRINT_CAP), 'at the cap')
  // The lowest priority goes first: linked lists before anything above it.
  const spilledUnits = new Set(spill.flatMap((d) => d.newReps.map((r) => r.unitId)))
  assert.ok(spilledUnits.has('w5-linked-lists'))
  // Rest days owe nothing; from Nov 30 Saturdays are full training days and Sundays rest (six-day week).
  for (const d of ['2026-11-22', '2026-11-26', '2026-11-27', '2026-11-29', '2026-12-06']) assert.equal(createContracts(input).dayContract(d).reps.target, 0, d)
  // From Dec 3 the career plan sets the day (lib/applied/applied.test.ts); Dec 1–2 are still Sprint days at 15+.
  for (const d of ['2026-12-01', '2026-12-02']) assert.ok(createContracts(input).dayContract(d).reps.target >= 15, d)
})

test('6. Dec 18 unlock: closed on Dec 17, light Prep Dec 18–Jan 18 with small Level-up doses, the full template and mocks from Jan 19 on ready units only', () => {
  const transfer = transferGrade(input.attempts, input.exercises, (SECTION_BY_ID['c13-transfer']?.exercises ?? []).map((e) => e.id))
  assert.equal(mockPolicy(transfer.grade).mocksAllowed, 0, 'Dec 17: the old readiness policy, closed')
  assert.equal(prepDayOn('2026-12-17', input), undefined)
  const dec1 = prepDayOn('2026-12-18', input)!
  assert.ok(dec1, 'Prep on Dec 18')
  assert.ok(dec1.light, 'a light (travel) day')
  assert.equal(dec1.timed.length, 1)
  assert.ok(dec1.timed.every((id) => !isBigTech(UNITS.find((u) => u.path?.includes(id))?.id ?? '')))
  assert.ok(!dec1.format && !dec1.ai && !dec1.design && dec1.story && dec1.review.length <= 3)
  assert.ok(!dec1.learn || (dec1.learn.newReps.length <= 3 && !dec1.learn.labsDue.length), 'a small dose, no builds')
  assert.ok(dec1.carry, 'unfinished sprint work comes first on Dec 18')
  const jan19 = prepDayOn('2027-01-19', input)!
  assert.ok(!jan19.light && jan19.timed.length === 2 && jan19.format, 'the full template from Jan 19')
  assert.ok(jan19.learn, 'the Level-up from Jan 19')

  const status = (id: string, state: UnitStatus['state'], cleared = true) => ({ unit: UNIT_BY_ID[id], state, gates: [{ cleared }] }) as unknown as UnitStatus
  const allReady = Object.keys(UNIT_BY_ID).map((id) => status(id, 'ready'))
  assert.equal(prepMockAllowed('2027-01-18', 'mock-1', allReady), false)
  assert.equal(prepMockAllowed('2027-01-19', 'mock-1', allReady), true)
  const gridsNotReady = allReady.map((s) => (s.unit.id === 'w8-grids' ? status('w8-grids', 'practicing') : s))
  assert.equal(prepMockAllowed('2027-01-19', 'mock-1', gridsNotReady), false, 'a mock waits on its units')
  const treesNotReady = allReady.map((s) => (s.unit.id === 'w7-trees' ? status('w7-trees', 'practicing') : s))
  assert.equal(prepMockAllowed('2027-01-19', 'mock-2', treesNotReady), false, 'mock-2 waits on trees (a Sprint unit since Nov 29)')
  assert.equal(prepMockAllowed('2027-01-19', 'mock-2', allReady), true, 'mock-2 can open: no big-tech unit in it')
  for (const m of MOCKS) assert.ok(MOCK_UNITS[m.id], `${m.id} maps to units`)
})

test('7. fading: full, full, partial, partial, minimal; a reveal sends the next lab back to full', () => {
  const clean = { revealed: false }
  assert.deepEqual(fadeSequence([clean, clean, clean, clean, clean]), ['full', 'full', 'partial', 'partial', 'minimal'])
  assert.equal(nextFade([]), 'full')
  assert.equal(nextFade([clean, clean, clean, clean, clean]), 'minimal')
  assert.deepEqual(fadeSequence([clean, clean, { revealed: true }, clean]), ['full', 'full', 'partial', 'full'])
  assert.equal(nextFade([clean, clean, clean, clean, { revealed: true }]), 'full')
  // The six labs finished before the Sprint are unscaffolded and do not count: the first sprint lab starts at full.
  const first = LAB_BY_ID['lab-activity-window']
  assert.equal(fadeFor(first, LABS, input.labStates, {}, input.attempts), 'full')
  const done = LABS.filter((l) => labProgress(l, input.labStates[l.id], input.attempts).done)
  assert.equal(done.length, 6)
  assert.ok(done.every((l) => !l.scaffold))
})

test('8. content integrity: every sprint id exists once, scaffolds name real exercises, new units sit in the right weeks', () => {
  for (const id of [...SPRINT_UNITS, ...BIG_TECH_PACK]) assert.ok(UNIT_BY_ID[id], id)
  assert.equal(new Set(SPRINT_UNITS).size, SPRINT_UNITS.length)
  for (const [unit, path] of Object.entries(SPRINT_PATHS)) {
    assert.equal(new Set(path).size, path.length, `${unit}: duplicate`)
    for (const id of path) {
      assert.ok(EXERCISE_BY_ID[id], `${unit}: missing ${id}`)
      // Existing path ids only. The light linked-list path also takes "remove from the end" and "cycle check" from
      // w6-fast-slow's path (the brief asks for them; w5-linked-lists' own path has neither).
      const own = [...UNIT_BY_ID[unit].path!, ...(unit === 'w5-linked-lists' ? UNIT_BY_ID['w6-fast-slow'].path! : [])]
      assert.ok(own.includes(id), `${unit}: ${id} is an existing path id`)
      assert.ok(!GATE_OF_EXERCISE[id])
    }
  }
  for (const [unit, pre] of Object.entries(SPRINT_PREREQS)) for (const p of [unit, ...pre]) assert.ok(UNIT_BY_ID[p], p)
  for (const u of UNITS.filter((x) => x.sprintOnly)) {
    for (const id of u.path!) assert.ok(EXERCISE_BY_ID[id], `${u.id}: missing ${id}`)
    for (const g of u.gateIds) {
      assert.ok(GATE_BY_ID[g], g)
      assert.ok(GATE_BY_ID[g].pool.length >= 2 && GATE_BY_ID[g].pool.every((id) => EXERCISE_BY_ID[id]?.gate), `${g}: cold variants`)
    }
    for (const l of u.labIds) assert.ok(LAB_BY_ID[l], l)
  }
  const scaffolded = ['lab-activity-window', 'lab-undo-redo', 'lab-priority-queue', 'lab-calendar-conflicts', 'lab-bank-system', 'lab-product-catalog', 'lab-evacuation-map', 'lab-dependency-planner', 'lab-inmemory-db', 'lab-support-router']
  for (const id of scaffolded) {
    const lab = LAB_BY_ID[id]
    assert.ok(lab?.scaffold, `${id}: scaffold`)
    for (const s of lab.scaffold!.steps) assert.ok(EXERCISE_BY_ID[s.checkpoint.exerciseId ?? lab.buildExerciseId])
    assert.equal(lab.scaffold!.referenceSolution, EXERCISE_BY_ID[lab.buildExerciseId].solution, `${id}: reference is the build's solution`)
  }
  assert.ok(LAB_BY_ID['lab-inmemory-db'].optional, 'the Prep build is optional in the course')
  // Training days in the sprint (to Dec 7): weekdays, Saturdays and the Nov 29 make-up Sunday, not Thanksgiving.
  assert.deepEqual(trainingDaysBetween(SPRINT_START, SPRINT_END), [
    '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21',
    '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-28', '2026-11-30',
    '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07',
    '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14',
    '2026-12-15', '2026-12-16', '2026-12-17'
  ])
})

test('9. from Nov 16 the week, readiness and builds read the sprint: planned checkpoints, behind-by not calendar weeks, a reveal needs a later pass', async () => {
  const { readiness, evidenceSummary } = await import('@/lib/course/readiness')
  const { builtOwnWork } = await import('@/lib/course/labs')
  // The Nov 16 week lists the checkpoints and builds the sprint plan puts in it, none from the old Week 4 schedule alone.
  const c = createContracts({ ...input, review: input.review })
  const week = c.weekContract(4, '2026-11-16')
  const planned = sprintPlanAsOf('2026-11-16', input).days.filter((d) => d.date <= '2026-11-22')
  assert.deepEqual(new Set(week.gates.map((g) => g.id)), new Set(planned.flatMap((d) => d.gatesDue)))
  assert.deepEqual(new Set(week.labs.map((l) => l.id)), new Set(planned.flatMap((d) => d.labsDue)))
  assert.ok(week.gates.every((g) => !isBigTech(GATE_BY_ID[g.id].unitId)))
  assert.equal(week.status, 'on-track')
  // Readiness: on Dec 1 the frontier unit's week no longer makes it "weeks behind"; the sprint's own measure does.
  const base = { statuses: courseStatus(at('2026-12-01')), finishedWeeks: [] as never[], evidence: evidenceSummary(input.attempts, input.entries, input.exercises, '2026-12-01'), labs: [], mocksDone: 0, today: '2026-12-01' }
  assert.ok(readiness({ ...base, sprintBehind: 0 }).why.every((w) => !w.includes('behind the calendar')))
  assert.ok(readiness({ ...base }).why.some((w) => w.includes('behind the calendar')), 'without the sprint measure it would say weeks behind')
  assert.ok(readiness({ ...base, sprintBehind: 30 }).why.some((w) => w.includes('Sprint is behind by 30')))
  // A scaffold reveal: a build passed the same day is not own work; passed on a later day it is.
  const lab = LAB_BY_ID['lab-activity-window']
  const pass = (date: string): Attempt => ({ ...input.attempts[0], id: `rv-${date}`, exerciseId: lab.buildExerciseId, date, passed: true, solutionViewed: false, hintsUsed: 0, attemptsBeforePass: 0, startedAt: `${date}T15:00:00Z`, completedAt: `${date}T15:05:00Z` })
  assert.equal(builtOwnWork(lab.buildExerciseId, [pass('2026-11-17')], '2026-11-17'), false)
  assert.equal(builtOwnWork(lab.buildExerciseId, [pass('2026-11-18')], '2026-11-17'), true)
  assert.equal(labProgress(lab, undefined, [pass('2026-11-17')], { explainDone: true, revealedOn: '2026-11-17' }).buildPassed, false)
  assert.equal(labProgress(lab, undefined, [pass('2026-11-17')]).buildPassed, true, 'unscaffolded rules unchanged')
})

test('10. the whole program reads the Sprint: no lesson is stranded on a big-tech unit, library items say where they sit, the goal is the offer', async () => {
  const { appliedByUnitOn, APPLIED_BY_UNIT, APPLIED_SCHEDULE } = await import('@/data/course/applied')
  const { planPlace } = await import('@/lib/course/library')
  const { goalOn, PREP_LESSONS } = await import('@/data/course/sprint')
  const { STORY_PROMPTS: checklist } = await import('@/data/stories')
  const { STORY_PROMPTS: prepStories } = await import('@/data/course/prep-content')
  // Before the Sprint the applied schedule is untouched; from it, every applied lesson has a sprint, weeks 1–3 or Prep home.
  assert.equal(appliedByUnitOn('2026-11-10'), APPLIED_BY_UNIT)
  const now = appliedByUnitOn('2026-11-16')
  const placed = new Set(Object.values(now).flat())
  for (const { lessonId } of APPLIED_SCHEDULE) assert.ok(placed.has(lessonId) || PREP_LESSONS.includes(lessonId), `${lessonId} has a home`)
  assert.ok(Object.keys(now).every((u) => !isBigTech(u)), 'no applied lesson waits on a big-tech unit')
  assert.deepEqual(
    [planPlace('l-while', 'lesson'), planPlace('lab-evacuation-map', 'lab'), planPlace('ae-evals', 'lesson'), planPlace('trees', 'lesson')].map((p) => p?.label),
    ['Week 1', 'Sprint 9', 'Prep · Dec 18', 'Sprint 12']
  )
  assert.equal(planPlace('lab-dependency-planner', 'lab')?.label, 'Sprint 10')
  assert.equal(planPlace('lab-category-tree', 'lab')?.label, 'Level-up · Dec 18–Feb 27')
  assert.deepEqual([goalOn('2026-11-10').short, goalOn('2026-11-16').short, goalOn('2027-02-05').short], ['Feb 1', 'the Apr 30 offer goal', 'the Feb 28 offer goal'])
  // story:<id> is shared by the Interview checklist and Prep's daily prompt: their ids never collide.
  const ids = new Set(checklist.map((s) => s.id))
  assert.ok(prepStories.every((s) => !ids.has(s.id)))
})

test('11. a doubled day takes the next training day’s reps and review; checkpoints keep their cold, next-day timing', () => {
  const day = '2026-11-17'
  const normal = sprintPlanAsOf(day, { ...input, doubleDays: [] })
  const doubled = sprintPlanAsOf(day, { ...input, doubleDays: [day] })
  const [today, tomorrow] = normal.days
  const twice = doubled.days[0]
  assert.equal(twice.target, today.target + tomorrow.target)
  assert.equal(twice.review.length, Math.min(8, today.review.length + tomorrow.review.length))
  assert.ok(today.newReps.every((r) => twice.newReps.some((x) => x.exerciseId === r.exerciseId)), 'today’s own reps stay')
  assert.ok(twice.newReps.length > today.newReps.length, 'tomorrow’s reps move in')
  assert.deepEqual(twice.gates, today.gates, 'no checkpoint is pulled forward onto the day its unit finishes')
  assert.ok(doubled.behindBy <= normal.behindBy)
  // Only the doubled date changes: the next day is planned from what was actually done.
  assert.deepEqual(sprintPlanAsOf('2026-11-18', { ...input, doubleDays: [day] }).days[0], sprintPlanAsOf('2026-11-18', { ...input, doubleDays: [] }).days[0])
})

test('11. phase dates follow progress: nothing done keeps the configured dates; the six-day week rests one weekday only when chosen', async () => {
  const { prepStartFor, mocksFromFor, phaseFor } = await import('@/lib/course/phase')
  const { sixDayRest } = await import('@/data/course/calendar')
  const { PREP_START, MOCKS_FROM } = await import('@/data/course/sprint')
  const empty = { attempts: [], entries: [], mastery: {}, labStates: {}, exercises: input.exercises, sections: input.sections }
  assert.equal(prepStartFor(empty), PREP_START)
  assert.equal(mocksFromFor(empty), MOCKS_FROM)
  assert.deepEqual(['2026-11-10', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-18'].map((d) => phaseFor(d, empty)), ['course', 'sprint', 'sprint', 'career', 'career'])
  // The fixture (real progress) has not finished the list: Prep stays on its date.
  assert.equal(prepStartFor(input), PREP_START)
  assert.equal(sixDayRest('2026-12-06', 0), true, 'a Sunday in the every-day Sprint')
  assert.equal(sixDayRest('2026-12-05', 0), false)
  assert.equal(sixDayRest('2026-11-22', 0), false, 'before the every-day Sprint the old rules apply')
  assert.equal(sixDayRest('2026-12-20', 0), false, 'Prep keeps its own rest days')
  assert.equal(sixDayRest('2026-12-06', null), false, 'null: every day trains')
})

test('12. format practice runs alongside the Sprint from Dec 1: GCA Monday, a build Wednesday, HackerRank/Amazon Friday; assessments are timed, escalating, from ready units', async () => {
  const { formatLaneOn, assessmentFor, assessable } = await import('@/lib/course/assessment')
  const { formatFor } = await import('@/lib/course/prep-plan')
  assert.equal(formatLaneOn('2026-11-30', input), undefined, 'before Dec 1')
  const lane = (d: string) => formatLaneOn(d, input)
  assert.deepEqual(['2026-12-07', '2026-12-09', '2026-12-04', '2026-12-11', '2026-12-12'].map((d) => { const l = lane(d); return l ? (l.kind === 'assessment' ? l.format : l.kind) : '-' }), ['gca', 'build', 'hackerrank', 'amazon-oa', '-'])
  const gca = assessmentFor('gca', '2026-12-07', input)
  assert.equal(gca.exerciseIds.length, 4)
  assert.equal(new Set(gca.exerciseIds).size, 4)
  assert.ok(gca.exerciseIds.every((id) => assessable(input.exercises[id])))
  const d = gca.exerciseIds.map((id) => input.exercises[id].difficulty ?? 2)
  assert.ok(d[3] >= d[0], `escalating: ${d}`)
  assert.deepEqual(assessmentFor('gca', '2026-12-07', input), gca, 'stable within a day')
  // Prep: Friday GCA, Saturday HackerRank/Amazon.
  assert.equal(formatFor('2026-12-18', input)?.assessment, 'gca')
  assert.ok(['hackerrank', 'amazon-oa'].includes(formatFor('2026-12-19', input)?.assessment ?? ''))
})

test('13. stories: the bank’s prompts, intro first, no career-changer prompt, resume numbers only as given; written stories come back for a spoken retell every few days', async () => {
  const { STORY_PROMPTS } = await import('@/data/course/prep-content')
  const { storyFor, RETELL_DAYS } = await import('@/lib/course/prep-plan')
  assert.equal(STORY_PROMPTS[0].id, 'intro-90s')
  assert.ok(!STORY_PROMPTS.some((p) => /career|move into software|teach yourself/i.test(p.prompt)))
  assert.equal(new Set(STORY_PROMPTS.map((p) => p.id)).size, STORY_PROMPTS.length)
  // Only the resume's own numbers appear in prompts or tips.
  const numbers = STORY_PROMPTS.filter((p) => p.experience || p.kind === 'intro').flatMap((p) => [p.prompt, ...p.tips].join(' ').match(/\d[\d,.]*\+?%?/g) ?? [])
  assert.ok(numbers.every((n) => ['60%', '15,000+', '35%', '90'].includes(n)), numbers.join(' '))
  for (const p of STORY_PROMPTS.filter((x) => x.kind === 'star' && x.experience)) assert.ok(p.lps?.length, `${p.id} maps to a Leadership Principle`)
  const store = new Map<string, unknown>()
  const state = (k: string) => store.get(k)
  assert.equal(storyFor('2026-12-01', state).id, 'intro-90s', 'nothing written: the intro')
  store.set('story:intro-90s', { answer: 'x', savedOn: '2026-12-01' })
  assert.equal(storyFor('2026-12-02', state).id, STORY_PROMPTS[1].id, 'then the next unwritten prompt')
  for (const p of STORY_PROMPTS) store.set(`story:${p.id}`, { answer: 'x', savedOn: '2026-12-05', retold: p.id === 'intro-90s' ? [] : ['2026-12-06'] })
  store.set('story:intro-90s', { answer: 'x', savedOn: '2026-12-01' })
  assert.equal(storyFor(`2026-12-0${1 + RETELL_DAYS}`, state).id, 'intro-90s', 'all written: the one retold longest ago')
})

test('14. graded SQL: 32 queries, Tue/Thu from Dec 8 four at a time, unsolved first; the HackerRank-style assessment ends on one; Prep Thursday points at them', async () => {
  const { sqlNext, sqlForAssessment, formatLaneOn, assessmentFor } = await import('@/lib/course/assessment')
  const { formatFor } = await import('@/lib/course/prep-plan')
  const all = (SECTION_BY_ID['prep-sql']?.exercises ?? []).map((e) => e.id)
  assert.equal(all.length, 32)
  assert.ok(all.every((id) => input.exercises[id]?.tests?.some((x) => x.hidden)), 'every query is checked on hidden data')
  assert.equal(formatLaneOn('2026-12-03', input)?.kind, undefined, 'no SQL before Dec 7')
  const tue = formatLaneOn('2026-12-08', input)
  assert.ok(tue?.kind === 'sql' && tue.exerciseIds.length === 4)
  assert.deepEqual(sqlNext('2026-12-08', input), all.slice(0, 4), 'in order while unsolved')
  const solved = { ...input, attempts: [...input.attempts, { exerciseId: all[0], date: '2026-12-08', passed: true, completedAt: '2026-12-08T12:00:00Z', solutionViewed: false } as (typeof input.attempts)[number]] }
  assert.deepEqual(sqlNext('2026-12-10', solved), [...all.slice(1, 4), all[4]], 'a solved query goes to the back')
  const sql = sqlForAssessment('2026-12-11', input)
  assert.equal(sql.length, 1)
  assert.ok((input.exercises[sql[0]].difficulty ?? 0) >= 3)
  assert.equal(assessmentFor('hackerrank', '2026-12-11', input, sql).exerciseIds.at(-1), sql[0])
  assert.deepEqual(formatFor('2027-01-07', input)?.exerciseIds, sqlNext('2027-01-07', input), 'Prep Thursday: graded SQL')
})

test('15. the plan to April: 15 a day from Dec 1 (past targets unchanged), light days Dec 18–Jan 18 with small Level-up doses, full Level-up days from Jan 19, the job search alongside', async () => {
  const { dailyTargetOn } = await import('@/data/course/calendar')
  const { levelUpDayOn, levelUpPlanAsOf } = await import('@/lib/course/sprint-day')
  const { designStepFor } = await import('@/lib/course/prep-plan')
  const { jobSearchOn } = await import('@/data/course/job-search')
  const { LEVELUP_CAP, LEVELUP_LIGHT_CAP } = await import('@/data/course/sprint')
  // Past Sprint days keep 20; from Dec 1, 15; light Prep days 4; full Prep 6.
  assert.deepEqual(['2026-11-17', '2026-11-30', '2026-12-02', '2026-12-21', '2027-01-20'].map(dailyTargetOn), [20, 20, 15, 4, 10])
  // The Level-up is planned from Dec 18, inside the day's cap (small doses and no builds while traveling), big-tech units only.
  assert.equal(levelUpDayOn('2026-12-17', input), undefined)
  const level = levelUpPlanAsOf('2026-12-18', input)
  assert.ok(level.remaining > 100, `${level.remaining} big-tech reps`)
  for (const d of level.days) {
    const light = d.date <= '2027-01-18'
    assert.ok(d.date >= '2026-12-18' && d.target <= (light ? LEVELUP_LIGHT_CAP : LEVELUP_CAP), `${d.date}: ${d.target}`)
    if (light) assert.equal(d.labsDue.length, 0, `${d.date}: builds wait for Jan 19`)
    assert.ok([...d.newReps.map((r) => r.unitId), ...d.gates.map((g) => g.unitId)].every(isBigTech), d.date)
    assert.equal(d.review.length, 0, 'Prep owns the review block')
  }
  // Big-tech reps are extras before the Level-up, never required.
  const dec10 = courseStatus(at('2026-12-10'))
  assert.ok(courseQueue(dec10, at('2026-12-10'), new Set()).every((q) => !q.required || !isBigTech(q.unitId)))
  // Light system design and the job search (since Dec 3: from now to the Feb 28 goal): from their dates only.
  assert.equal(designStepFor('2027-01-18'), undefined)
  assert.ok(designStepFor('2027-01-19'))
  assert.deepEqual(['2026-12-20', '2027-01-05', '2027-01-20', '2027-03-15', '2027-05-02'].map((d) => jobSearchOn(d)?.key), ['light', 'light-checkpoint', 'full', undefined, undefined])
})
