import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CASES } from '@/data/applied'
import { CAREER_PERIODS, sweDose } from '@/data/applied/schedule'
import type { AppliedCase } from '@/data/applied/types'
import { dayType } from '@/data/course/calendar'
import { careerDayOn, clearCareerCache, INTERVIEW_KEY } from '@/lib/applied/plan'
import { apiCallCode, casePrelude } from '@/lib/applied/run'
import { scoreCase } from '@/lib/applied/score'
import { createContracts } from '@/lib/course/contract'
import { exportInput, type ExportLike } from '@/lib/course/export-input'
import { phaseFor } from '@/lib/course/phase'
import { runPythonBatch } from '@/lib/content-check'
import { addDays } from '@/lib/dates'

const bundle = JSON.parse(readFileSync('lib/course/__fixtures__/progress-nov16.json', 'utf8')) as ExportLike
const base = { ...exportInput(bundle), review: bundle.review_queue }
const withState = (st: Record<string, unknown>) => ({ ...base, state: (k: string) => st[k] })

test('career plan: Dec 2 and earlier keep their phase; Dec 3 is a reset day and Dec 4 the first career day, even with the Sprint unfinished', () => {
  assert.notEqual(phaseFor('2026-12-02', base), 'career')
  assert.equal(phaseFor('2026-12-03', base), 'career')
  // The fixture is the Nov 16 export: most of the Sprint is not done, yet the applied lane is open.
  assert.equal(careerDayOn('2026-12-03', withState({})), undefined, 'Dec 3 is a reset day: nothing due')
  const dec4 = careerDayOn('2026-12-04', withState({}))!
  assert.ok(dec4, 'a career day on Dec 4')
  assert.equal(dec4.light, false)
})

test('career calendar: Sundays and holidays rest; Dec 18–Jan 18 light; full days from Jan 19; nothing after Feb 28', () => {
  const s = withState({})
  for (const d of ['2026-12-06', '2026-12-13', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-31', '2027-01-01', '2027-02-28']) {
    assert.equal(careerDayOn(d, s), undefined, `${d} rests`)
    assert.equal(createContracts(s).dayContract(d).reps.target, 0, `${d} owes nothing`)
  }
  for (const d of ['2026-12-18', '2027-01-04', '2027-01-18']) assert.ok(careerDayOn(d, s)?.light, `${d} is light`)
  for (const d of ['2026-12-07', '2026-12-17', '2027-01-19', '2027-02-01']) assert.equal(careerDayOn(d, s)?.light, false, `${d} is full`)
  assert.equal(careerDayOn('2027-03-01', s), undefined)
  // Every career training day falls in a period.
  for (let d = '2026-12-03'; d <= '2027-02-27'; d = addDays(d, 1)) if (dayType(d) === 'training') assert.ok(CAREER_PERIODS.some((p) => d >= p.from && d <= p.to), d)
})

test('career load is bounded: light days about 60–100 minutes, full days under four hours, and missed days do not pile up', () => {
  const s = withState({})
  for (let d = '2026-12-03'; d <= '2027-02-27'; d = addDays(d, 1)) {
    const day = careerDayOn(d, s)
    if (!day) continue
    // Up to four pathway tasks, plus the live session, the 10-minute bug drills and a one-time orientation.
    assert.ok(day.applied.filter((t) => t.kind !== 'live' && t.kind !== 'guide' && !t.key.startsWith('drills:')).length <= 4, `${d}: ${day.applied.length} applied tasks`)
    assert.ok(day.applied.filter((t) => t.key.startsWith('drills:')).every((t) => t.ids.length === 2 && t.minutes === 10), `${d}: two drills`)
    assert.ok(day.applied.filter((t) => t.kind === 'live').length <= 1, `${d}: one live session at most`)
    assert.ok(day.target <= sweDose(d) + 1 + 6, `${d}: target ${day.target}`)
    if (day.light) assert.ok(day.minutes <= 110, `${d}: light day ${day.minutes} min`)
    else assert.ok(day.minutes <= 250, `${d}: full day ${day.minutes} min`)
  }
})

test('interview override: the day before and the day itself are rehearsal, not new material', () => {
  const s = withState({ [INTERVIEW_KEY]: { date: '2026-12-09', company: 'Junction' } })
  const before = careerDayOn('2026-12-08', s)!
  const day = careerDayOn('2026-12-09', s)!
  assert.ok(before.interview && !before.interview.today)
  assert.ok(day.interview?.today)
  // The day before may include a live debugging session: it is rehearsal of the round itself. The day itself is rest and rehearsal only.
  assert.ok(before.applied.every((t) => ['lesson', 'worked', 'interview', 'live', 'guide'].includes(t.kind) || t.key.startsWith('drills:')), 'rehearsal only')
  assert.ok(day.applied.every((t) => ['lesson', 'worked', 'interview'].includes(t.kind)), 'rehearsal only on the day')
  assert.equal(day.swe, undefined, 'no SWE reps on the interview day')
  assert.ok(!careerDayOn('2026-12-10', s)!.interview, 'back to normal after')
})

const fakeCase: AppliedCase = {
  id: 'x01-test',
  code: 'X01',
  unitIds: ['p02'],
  title: 'Test',
  kind: 'api',
  difficulty: 1,
  minutes: 10,
  customerReport: 'r',
  expectedBehavior: 'e',
  evidence: [
    { id: 'log-1', label: 'l', kind: 'log', text: 't' },
    { id: 'req-1', label: 'r', kind: 'request', text: 't' }
  ],
  files: [
    { path: '_server.py', hidden: true, editable: false, text: "def handle(req):\n    if req['headers'].get('authorization') != 'Bearer sk_test_SECRET':\n        return 401, {}, {'error': 'unauthorized'}\n    return 200, {'x-request-id': 'r1'}, {'ok': True}\n" }
  ],
  api: { start: { method: 'GET', path: '/v1/orders' } },
  deliverables: ['d'],
  hints: [],
  checks: [{ call: "api_send(REQUEST)['status']", expected: '200' }],
  diagnosis: { question: 'q', options: ['a', 'b', 'c'], answer: 1 },
  keyEvidence: ['log-1', 'req-1'],
  decisions: ['fix', 'workaround'],
  lookFors: { communication: ['x'] },
  secrets: ['sk_test_SECRET'],
  solution: { summary: 's', request: { method: 'GET', path: '/v1/orders', headers: { Authorization: 'Bearer sk_test_SECRET' } } },
  repair: { lessonIds: ['sd-apis'] }
}

test('case scoring: automatic parts, labeled self-review, and critical fails (echoed secret, invented evidence)', () => {
  const good = scoreCase(fakeCase, { diagnosis: 1, evidenceIds: ['log-1', 'req-1'], decision: 'fix', customerUpdate: 'Use your key in the Authorization header.' }, { objectivePassed: true, elapsedSec: 300, self: { resolution: 1, communication: 1 }, criticalSelf: [] })
  assert.equal(good.total, 100)
  assert.ok(good.passed)
  const leak = scoreCase(fakeCase, { diagnosis: 1, evidenceIds: ['log-1', 'req-1', 'log-9'], decision: 'fix', customerUpdate: 'Your key sk_test_SECRET works.' }, { objectivePassed: true, elapsedSec: 300, self: { resolution: 1, communication: 1 }, criticalSelf: [] })
  assert.equal(leak.passed, false)
  assert.ok(leak.critical.some((c) => /secret/i.test(c)))
  assert.ok(leak.critical.some((c) => /log-9/.test(c)))
  const wrong = scoreCase(fakeCase, { diagnosis: 0, evidenceIds: [], decision: 'escalate' }, { objectivePassed: false, elapsedSec: 2000, self: {}, criticalSelf: [] })
  assert.equal(wrong.total, 0)
  // No checks: verification is self-review, labeled so.
  const noChecks = scoreCase({ ...fakeCase, checks: [] }, { diagnosis: 1, evidenceIds: ['log-1'], decision: 'workaround' }, { objectivePassed: null, elapsedSec: 300, self: { verification: 0.5 }, criticalSelf: [] })
  assert.equal(noChecks.lines.find((l) => l.id === 'verification')!.how, 'self')
})

test('the API runner answers the edited request, offline; mounts never leak state between runs', () => {
  const ok = { method: 'GET', path: '/v1/orders', headers: { Authorization: 'Bearer sk_test_SECRET' } }
  const results = runPythonBatch([
    { id: 'bad', code: apiCallCode(fakeCase, { method: 'GET', path: '/v1/orders' }), tests: [] },
    { id: 'good', code: apiCallCode(fakeCase, ok), tests: [] },
    { id: 'isolated', code: `${casePrelude({ ...fakeCase, files: [{ path: 'm.py', editable: true, text: 'X = 2\n' }] })}import m\nprint(m.X)\n`, tests: [] },
    { id: 'again', code: `${casePrelude({ ...fakeCase, files: [{ path: 'm.py', editable: true, text: 'X = 3\n' }] })}import m\nprint(m.X)\n`, tests: [] }
  ])
  assert.equal(JSON.parse(results.get('bad')!.stdout).status, 401)
  assert.equal(JSON.parse(results.get('good')!.stdout).status, 200)
  assert.equal(results.get('isolated')!.stdout.trim(), '2')
  assert.equal(results.get('again')!.stdout.trim(), '3')
})

test('every case links to real units and lessons (content is verified by scripts/verify-applied.ts)', () => {
  for (const c of CASES) assert.ok(c.unitIds.length && c.repair.lessonIds.length, c.id)
})

test('live debugging: one session each training day from Dec 4, easiest bug first, next bug once one passes, help fades with passes', async () => {
  const { liveKey, helpLevel, parseResultCode, scoreAttempt, fnv } = await import('@/lib/live/score')
  const st: Record<string, unknown> = {}
  const s = withState(st)
  const live = (d: string) => careerDayOn(d, s)?.applied.find((t) => t.kind === 'live')
  // The first session is the walkthrough (bug 00); it does not count toward help levels and never comes back.
  assert.equal(live('2026-12-04')?.ids[0], '00')
  assert.equal(live('2026-12-03'), undefined, 'the reset day has none')
  const pass0 = { date: '2026-12-03', level: 'guided', minutes: 25, fixed: true, suite: true, regression: true, hints: 0, self: [true, true, true], score: 100, passed: true }
  st[liveKey('00')] = { attempts: [pass0] }
  clearCareerCache(s)
  assert.equal(live('2026-12-04')?.ids[0], '01', 'walkthrough done early: the first real bug')
  assert.equal(helpLevel((k) => st[k], '2026-12-04'), 'guided', 'the walkthrough does not move the help level')
  assert.ok((live('2026-12-18')?.minutes ?? 0) <= 35, 'light days only take 35-minute bugs')
  const pass = (id: string, date: string) => ({ date, level: 'guided', minutes: 50, fixed: true, suite: true, regression: true, hints: 0, self: [true, true, true], score: 100, passed: true })
  st[liveKey('01')] = { attempts: [pass('01', '2026-12-04')] }
  clearCareerCache(s)
  assert.equal(live('2026-12-04')?.done, true)
  assert.equal(live('2026-12-05')?.ids[0], '02')
  st[liveKey('02')] = { attempts: [pass('02', '2026-12-05')] }
  assert.equal(helpLevel((k) => st[k], '2026-12-07'), 'prompted', 'two passes: prompted')
  // The lab's result code round-trips, and a typo is caught.
  const code = (payload: string) => `${payload}-${fnv('reps-live|' + payload).slice(0, 4)}`
  assert.deepEqual(parseResultCode(code('03-111-42'), '03'), { fixed: true, suite: true, regression: true, minutes: 42 })
  assert.ok('error' in parseResultCode(code('03-111-42'), '04'))
  assert.ok('error' in parseResultCode('03-111-42-0000', '03'))
  // A fix without a regression test or a clear update can still pass; no fix never does.
  assert.equal(scoreAttempt({ fixed: true, suite: true, regression: false, minutes: 55, self: [true, true, false], hints: 0, level: 'guided' }).passed, true)
  assert.equal(scoreAttempt({ fixed: false, suite: true, regression: true, minutes: 30, self: [true, true, true], hints: 0, level: 'guided' }).passed, false)
})

test('live debugging content: the generated list matches the lab folders, and every bug has a full interviewer script', async () => {
  const { execFileSync } = await import('node:child_process')
  execFileSync('npx', ['tsx', 'scripts/gen-live.ts', '--check'], { stdio: 'pipe' })
  const { LIVE_BUGS } = await import('@/data/live')
  const ids = new Set<string>()
  for (const b of LIVE_BUGS) {
    assert.ok(!ids.has(b.id), `${b.id}: duplicate id`)
    ids.add(b.id)
    assert.ok([35, 60].includes(b.minutes) || (b.tutorial && b.minutes === 30 && (b.walkthrough?.length ?? 0) >= 5 && !b.walkthrough!.some((s) => /reps\.py|terminal|uvicorn/i.test(s.title + s.body))), `${b.id}: minutes`)
    assert.ok(b.ticket && b.logs && b.repro && b.briefing && b.fix && b.update, `${b.id}: text`)
    assert.equal(b.hints.length, 3, `${b.id}: three hints`)
    assert.ok(b.questions.length >= 4 && b.questions.every((q) => q.keys.length && q.keys.every((k) => k === k.toLowerCase())), `${b.id}: questions`)
    assert.ok(b.strong.length >= 4 && b.probes.length >= 3, `${b.id}: debrief`)
  }
  assert.ok(LIVE_BUGS.some((b) => b.minutes === 35) && LIVE_BUGS.some((b) => b.lab.dir === 'dispatch-api'))
  assert.equal(LIVE_BUGS.filter((b) => b.tutorial).length, 1, 'one walkthrough')
})

test('SWE builds: Wednesdays from Jan 20 replace the SWE reps, the least-practised build comes next, and scoring gives partial credit by level', async () => {
  const { scoreBuild, nextBuild, buildKey, unlocksNext } = await import('@/lib/builds/score')
  const { BUILDS } = await import('@/data/builds')
  const st: Record<string, unknown> = {}
  const s = withState(st)
  const day = careerDayOn('2027-01-20', s)!
  assert.equal(day.applied.find((t) => t.kind === 'build')?.ids[0], BUILDS[0].id)
  assert.equal(day.swe, undefined, 'the build replaces the SWE reps')
  assert.ok(!day.applied.some((t) => t.key.startsWith('drills:')), 'no drills on a build day')
  assert.ok(!careerDayOn('2027-01-21', s)!.applied.some((t) => t.kind === 'build'))
  assert.equal(day.applied[0].key, 'guide:builds', 'the builds tour comes first on the first build day')
  st['guide:builds'] = { date: '2027-01-19' }
  clearCareerCache(s)
  assert.ok(!careerDayOn('2027-01-27', s)!.applied.some((t) => t.key === 'guide:builds'), 'once read, gone')
  st[buildKey(BUILDS[0].id)] = { attempts: [{ date: '2027-01-20', minutes: 90, levels: [1, 0.5, 0, 0], score: 28, levelsPassed: 1 }] }
  assert.equal(nextBuild(BUILDS, (k) => st[k], '2027-01-27')?.id, BUILDS[1].id)
  assert.deepEqual(scoreBuild([1, 1, 0.5, 0]), { score: 55, levelsPassed: 2 })
  assert.deepEqual(scoreBuild([1, 1, 1, 1]), { score: 100, levelsPassed: 4 })
  assert.equal(unlocksNext([{ passed: true, hidden: false }, { passed: false, hidden: true }]), true, 'hidden tests do not block unlocking')
  assert.equal(unlocksNext([{ passed: false, hidden: false }]), false)
})
