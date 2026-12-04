import { APPLIED_UNITS, CASES, MOCKS, WORKED_CASES } from '@/data/applied'
import { LIVE_BUGS, LIVE_FROM, LIVE_UNTIL } from '@/data/live'
import { DRILL_IDS } from '@/data/applied/content-reps'
import { BUILDS } from '@/data/builds'
import { buildDoneOn, nextBuild } from '@/lib/builds/score'
import { helpLevel, LIVE_BUG_BY_ID, liveDoneOn, nextLiveBug } from '@/lib/live/score'
import { MOCK_CASE_IDS } from '@/data/applied/mocks'
import { BUILD_DAYS, INTERVIEW_FIRST, INTERVIEW_FIRST_UNTIL, isWeekday, MOCK_DAYS, OA_DAYS, periodOn, type CareerPeriod } from '@/data/applied/schedule'
import type { AppliedCase } from '@/data/applied/types'
import { dayType } from '@/data/course/calendar'
import { LESSON_BY_ID } from '@/data/course/lessons'
import { CAREER_FROM } from '@/data/course/sprint'
import { caseKey, mockKey } from '@/lib/applied/score'
import { guideKey } from '@/lib/guide'
import { readyStatuses, storyFor, timedPicks } from '@/lib/course/prep-plan'
import { planInputAsOf, type OverlayInput } from '@/lib/course/sprint-day'
import { sprintPlan, SWE_CONFIG, type SprintDay } from '@/lib/course/sprint-plan'
import { addDays, daysBetween } from '@/lib/dates'
import type { CaseState } from '@/data/applied/types'
import type { StoryPrompt } from '@/data/course/prep-content'

/**
 * The career day (from CAREER_FROM): the applied (primary) block first, then the SWE lane, a story and the job search.
 * Derived as of the START of the date from attempts and study state, so a day's list never changes during the day
 * (items done today stay listed, ticked). Nothing scheduled piles up: an unfinished item is simply next again tomorrow.
 */

export type CareerInput = OverlayInput & { state?: (key: string) => unknown }

export interface AppliedTask {
  key: string
  kind: 'lesson' | 'reps' | 'case' | 'retest' | 'worked' | 'mock' | 'interview' | 'live' | 'build' | 'guide'
  title: string
  minutes: number
  href: string
  /** Rep ids (reps), or the lesson/case/mock id. */
  ids: string[]
  unitId?: string
  why: string
  done: boolean
}

export interface CareerDay {
  date: string
  period: CareerPeriod
  light: boolean
  interview?: { date: string; company?: string; today: boolean }
  applied: AppliedTask[]
  swe?: SprintDay
  timed: string[]
  oa?: { format: 'gca' | 'hackerrank' | 'amazon-oa' }
  story: StoryPrompt
  /** Qualifying reps the day asks for: the SWE lane's reps, the timed problems and today's micro-reps. */
  target: number
  minutes: number
}

export interface InterviewSetting {
  date?: string
  company?: string
  round?: string
}
export const INTERVIEW_KEY = 'career:interview'

const passedOk = (a: { passed: boolean; completedAt?: string; solutionViewed?: boolean }) => a.passed && Boolean(a.completedAt) && !a.solutionViewed

interface Done {
  lessonBefore: (id: string) => boolean
  lessonToday: (id: string) => boolean
  repBefore: (id: string) => boolean
  repToday: (id: string) => boolean
  caseState: (id: string) => CaseState | undefined
  mockOn: (id: string) => string | undefined
}

function doneIndex(date: string, input: CareerInput): Done {
  const firstPass = new Map<string, string>()
  for (const a of input.attempts) if (passedOk(a) && (!firstPass.has(a.exerciseId) || a.date < firstPass.get(a.exerciseId)!)) firstPass.set(a.exerciseId, a.date)
  const lessonOn = (id: string) => (input.state?.(`lesson:${id}`) as { completedOn?: string } | undefined)?.completedOn
  return {
    lessonBefore: (id) => (lessonOn(id) ?? '9999') < date,
    lessonToday: (id) => lessonOn(id) === date,
    repBefore: (id) => (firstPass.get(id) ?? '9999') < date,
    repToday: (id) => firstPass.get(id) === date,
    caseState: (id) => input.state?.(caseKey(id)) as CaseState | undefined,
    mockOn: (id) => (input.state?.(mockKey(id)) as { completedOn?: string } | undefined)?.completedOn
  }
}

const caseByCode = (code: string) => CASES.find((c) => c.code === code)

/** Cases tried before `date` (any attempt). */
const triedBefore = (s: CaseState | undefined, date: string) => (s?.attempts ?? []).some((a) => a.date < date)
const triedOn = (s: CaseState | undefined, date: string) => (s?.attempts ?? []).some((a) => a.date === date)

type Item = { kind: 'lesson'; id: string; unitId: string } | { kind: 'reps'; ids: string[]; unitId: string } | { kind: 'case'; c: AppliedCase }

/** The pathway in order: interview-first items until the window closes, then each unit's lessons, micro-reps (in chunks of up to 6) and cases. */
export function pathway(date: string): Item[] {
  const out: Item[] = []
  const seen = new Set<string>()
  const key = (x: Item) => (x.kind === 'lesson' ? `l:${x.id}` : x.kind === 'reps' ? `r:${x.ids.join(',')}` : `c:${x.c.id}`)
  const push = (x: Item) => {
    const k = key(x)
    if (!seen.has(k)) {
      seen.add(k)
      out.push(x)
    }
  }
  const lessonsOf = (unitId: string) => APPLIED_UNITS.find((u) => u.id === unitId)?.lessonIds ?? []
  const repChunks = (unitId: string): string[][] => {
    const ids = APPLIED_UNITS.find((u) => u.id === unitId)?.repIds ?? []
    const chunks: string[][] = []
    for (let i = 0; i < ids.length; i += 6) chunks.push(ids.slice(i, i + 6))
    return chunks
  }
  const unitItems = (unitId: string): Item[] => [
    ...lessonsOf(unitId).map((id) => ({ kind: 'lesson' as const, id, unitId })),
    ...repChunks(unitId).map((ids) => ({ kind: 'reps' as const, ids, unitId })),
    ...CASES.filter((c) => c.unitIds[0] === unitId && !c.worked).map((c) => ({ kind: 'case' as const, c }))
  ]
  if (date <= INTERVIEW_FIRST_UNTIL) {
    for (const k of INTERVIEW_FIRST) {
      if (k.startsWith('unit:')) unitItems(k.slice(5)).forEach(push)
      else if (k.startsWith('lessons:')) lessonsOf(k.slice(8)).forEach((id) => push({ kind: 'lesson', id, unitId: k.slice(8) }))
      else if (LESSON_BY_ID[k]) push({ kind: 'lesson', id: k, unitId: 'p08' })
      else {
        const c = caseByCode(k)
        if (c) push({ kind: 'case', c })
      }
    }
  }
  for (const u of APPLIED_UNITS) unitItems(u.id).forEach(push)
  return out
}

const lessonTask = (id: string, unitId: string, done: boolean, why: string): AppliedTask => ({
  key: `lesson:${id}`,
  kind: 'lesson',
  title: LESSON_BY_ID[id]?.title ?? id,
  minutes: LESSON_BY_ID[id]?.minutes ?? 15,
  href: `/learn/${id}`,
  ids: [id],
  unitId,
  why,
  done
})

const caseTask = (c: AppliedCase, kind: AppliedTask['kind'], done: boolean, why: string): AppliedTask => ({
  key: `${kind}:${c.id}`,
  kind,
  title: `${c.code} · ${c.title}`,
  minutes: c.minutes,
  href: `/case/${c.id}`,
  ids: [c.id],
  unitId: c.unitIds[0],
  why,
  done
})

const cache = new WeakMap<object, Map<string, CareerDay | null>>()

export function careerDayOn(date: string, input: CareerInput): CareerDay | undefined {
  if (date < CAREER_FROM) return undefined
  const period = periodOn(date)
  if (!period || dayType(date) !== 'training') return undefined
  let byDate = cache.get(input)
  if (!byDate) cache.set(input, (byDate = new Map()))
  if (byDate.has(date)) return byDate.get(date) ?? undefined

  const done = doneIndex(date, input)
  const light = period.kind === 'light'
  const setting = input.state?.(INTERVIEW_KEY) as InterviewSetting | undefined
  const interview = setting?.date && setting.date >= date && daysBetween(date, setting.date) <= 1 ? { date: setting.date, company: setting.company, today: setting.date === date } : undefined
  const applied: AppliedTask[] = []

  if (interview) {
    // Interview override: rehearse, do not learn new material. The day itself is light.
    const junction = LESSON_BY_ID['ap-p08-junction-product']
    if (junction && /junction/i.test(interview.company ?? 'junction')) applied.push(lessonTask(junction.id, 'p08', done.lessonToday(junction.id), 'Explain the product back in 60 seconds; reread your questions for them.'))
    const worked = WORKED_CASES.find((c) => !triedBefore(done.caseState(c.id), date)) ?? WORKED_CASES[0]
    if (worked && !interview.today) applied.push(caseTask(worked, 'worked', triedOn(done.caseState(worked.id), date), 'Read a worked interview aloud: clarifying questions, hypotheses, evidence, close.'))
    applied.push({ key: 'interview:rehearse', kind: 'interview', title: interview.today ? 'Interview today: intro, product summary, your questions, then rest' : 'Rehearse: 90-second intro, a troubleshooting walk-through, your questions', minutes: interview.today ? 20 : 30, href: '/interview', ids: [], why: 'Evidence-based troubleshooting out loud; truthful examples only.', done: false })
  } else {
    // A failed case comes back for a retest two days later, after its repair lesson.
    const retest = CASES.find((c) => {
      if (c.worked) return false
      const s = done.caseState(c.id)
      const before = (s?.attempts ?? []).filter((a) => a.date < date)
      return before.length > 0 && !before.some((a) => a.passed) && daysBetween(before.at(-1)!.date, date) >= 2
    })
    const items = pathway(date)
    const unitLessonsDone = (unitId: string) => (APPLIED_UNITS.find((u) => u.id === unitId)?.lessonIds ?? []).every((id) => done.lessonBefore(id))
    const priority = date <= INTERVIEW_FIRST_UNTIL ? new Set(INTERVIEW_FIRST) : new Set<string>()
    let lessonSlot = 1
    let repSlot = period.applied.reps > 0 ? 1 : 0
    let caseSlot = MOCK_DAYS.includes(date) ? 0 : 1
    let lessonMinutes = 0
    for (const x of items) {
      if (x.kind === 'lesson') {
        if (done.lessonBefore(x.id) || lessonSlot <= 0) continue
        applied.push(lessonTask(x.id, x.unitId, done.lessonToday(x.id), 'Next in the pathway: why, the model, a worked trace.'))
        lessonMinutes += LESSON_BY_ID[x.id]?.minutes ?? 15
        // A short lesson leaves room for the next one inside the concept budget.
        lessonSlot = lessonMinutes + 10 <= period.applied.concept ? lessonSlot : 0
      } else if (x.kind === 'reps') {
        const open = x.ids.filter((id) => !done.repBefore(id))
        if (!open.length || repSlot <= 0) continue
        repSlot = 0
        applied.push({ key: `reps:${open[0]}`, kind: 'reps', title: `Micro-reps: ${open.length} short reps`, minutes: Math.min(period.applied.reps, open.length * 5), href: `/rep/${open.find((id) => !done.repToday(id)) ?? open[0]}`, ids: open, unitId: x.unitId, why: 'Small productions until the mechanics are automatic.', done: open.every((id) => done.repToday(id)) })
      } else {
        const c = x.c
        if (caseSlot <= 0 || triedBefore(done.caseState(c.id), date) || MOCK_CASE_IDS.has(c.id)) continue
        if (light && c.minutes > period.applied.case + 10) continue
        if (!priority.has(c.code) && !unitLessonsDone(c.unitIds[0])) continue
        caseSlot = 0
        applied.push(caseTask(c, 'case', triedOn(done.caseState(c.id), date), light ? 'One narrow case.' : 'Practice the real format: evidence, decision, update.'))
      }
      if (lessonSlot <= 0 && repSlot <= 0 && caseSlot <= 0) break
    }
    if (retest && caseSlot <= 0 && !applied.some((t) => t.ids.includes(retest.id))) {
      applied.push(caseTask(retest, 'retest', triedOn(done.caseState(retest.id), date), `Retest after the repair: ${retest.repair.lessonIds.map((id) => LESSON_BY_ID[id]?.title ?? id).join(', ')}.`))
    } else if (retest && caseSlot > 0) {
      applied.push(caseTask(retest, 'retest', triedOn(done.caseState(retest.id), date), 'Retest after the repair lesson.'))
    }
    if (MOCK_DAYS.includes(date)) {
      const fits = MOCKS.filter((m) => !light || m.minutes <= 40)
      const mock = fits.find((m) => (done.mockOn(m.id) ?? '9999') >= date) ?? fits[0]
      if (mock) applied.push({ key: `mock:${mock.id}`, kind: 'mock', title: `Timed mock: ${mock.title}`, minutes: mock.minutes, href: `/case-mock/${mock.id}`, ids: [mock.id], why: 'Cold, timed, no hints: the interview conditions.', done: done.mockOn(mock.id) === date })
    }
  }

  // Live debugging on your own laptop (labs/): one session a training day (35 minutes on light days), and the day before
  // an interview as rehearsal. Never on the interview day itself.
  // Bug drills: two quick fixes a day (10 minutes), A and B interleaved so the pair are different patterns. When every
  // drill has been passed they come round again, two a day in order. Not on build days (the build is the day's coding).
  if (date >= LIVE_FROM && !interview?.today && !BUILD_DAYS.includes(date)) {
    const open = DRILL_IDS.filter((id) => !done.repBefore(id))
    const k = (daysBetween(LIVE_FROM, date) * 2) % DRILL_IDS.length
    const ids = [...open, DRILL_IDS[k], DRILL_IDS[(k + 1) % DRILL_IDS.length]].filter((id, i, all) => all.indexOf(id) === i).slice(0, 2)
    applied.push({ key: `drills:${ids[0]}`, kind: 'reps', title: 'Bug drills: two quick fixes', minutes: 10, href: `/rep/${ids.find((id) => !done.repToday(id)) ?? ids[0]}`, ids, why: 'Read the symptom, find the line, fix it, run the tests: the pattern recognition debugging rounds reward.', done: ids.every((id) => done.repToday(id)) })
  }

  // On a light day the live session takes the case's slot, and a light mock day has no live session (the mock is that day's work).
  if (input.state && date >= LIVE_FROM && date <= LIVE_UNTIL && !interview?.today && !(light && MOCK_DAYS.includes(date))) {
    const state = input.state
    const today = LIVE_BUGS.find((b) => liveDoneOn(state, b.id, date))
    const pick = today ? { id: today.id, rerun: false } : nextLiveBug(state, date, { light })
    const bug = pick ? LIVE_BUG_BY_ID[pick.id] : undefined
    if (bug && pick) {
      const level = pick.rerun ? 'interview' : helpLevel(state, date)
      const how = level === 'guided' ? 'guided' : level === 'prompted' ? 'prompted' : 'interview conditions'
      if (light) applied.splice(0, applied.length, ...applied.filter((t) => t.kind !== 'case' || t.done))
      applied.push({ key: `live:${bug.id}`, kind: 'live', title: `${pick.rerun ? 'Cold rerun' : 'Live debugging'} on your laptop: ${bug.title}`, minutes: bug.minutes, href: `/live/${bug.id}`, ids: [bug.id], why: `${bug.lab.name}, bug ${bug.id}, ${how}: reproduce, hypothesis out loud, smallest fix, a regression test, the update.`, done: liveDoneOn(state, bug.id, date) })
    }
  }

  // SWE four-level build (online-assessment format) on build days: it replaces that day's SWE reps.
  const buildDay = BUILD_DAYS.includes(date) && !interview?.today
  if (buildDay && input.state) {
    const state = input.state
    const b = BUILDS.find((x) => buildDoneOn(state, x.id, date)) ?? nextBuild(BUILDS, state, date)
    if (b) applied.push({ key: `build:${b.id}`, kind: 'build', title: `SWE four-level build: ${b.title}`, minutes: b.minutes, href: `/build/${b.id}`, ids: [b.id], why: 'The online-assessment format: four levels in 90 minutes, partial credit, keep earlier levels working.', done: buildDoneOn(state, b.id, date) })
  }

  // Orientation: a short tour of the tools before first using them (the day's flow from the first live day; builds on the first build day).
  if (input.state) {
    const read = (k: string) => (input.state!(guideKey(k)) as { date?: string } | undefined)?.date
    const tours = [
      { id: 'day', on: date >= LIVE_FROM && !interview?.today, title: 'Orientation: how a training day runs, tool by tool', href: '/guide', minutes: 10, why: 'What each task looks like, what to click, the laptop setup for live debugging, and what to do when something breaks.' },
      { id: 'builds', on: buildDay, title: 'Orientation: how a four-level build runs', href: '/guide#builds', minutes: 5, why: 'Levels, unlocking, running tests, partial credit, and when to submit, before the clock starts.' }
    ]
    for (const t of tours) {
      const when = read(t.id)
      if (t.on && (!when || when === date)) applied.unshift({ key: `guide:${t.id}`, kind: 'guide', title: t.title, minutes: t.minutes, href: t.href, ids: [], why: t.why, done: when === date })
    }
  }

  // SWE lane: the next reps at the day's dose; timed problems on their weekdays; an optional OA on OA days.
  const swePlan = sprintPlan(planInputAsOf(date, input), date, { config: SWE_CONFIG })
  const swe = buildDay ? undefined : swePlan.days.find((d) => d.date === date)
  // A light day with a mock or a live session skips the timed problem (either is that day's timed work).
  const timed = isWeekday(date, period.timedDays) && !interview?.today && !(light && (MOCK_DAYS.includes(date) || applied.some((t) => t.kind === 'live'))) ? timedPicks(date, input, readyStatuses(date, input), 1) : []
  const oa = OA_DAYS.includes(date) ? { format: (Math.floor(daysBetween(CAREER_FROM, date) / 14) % 2 ? 'hackerrank' : 'gca') as 'gca' | 'hackerrank' } : undefined
  const story = storyFor(date, input.state)
  // Only production reps (code, output, reorder) are qualifying reps; choice and explain reps are listed but never counted.
  const microReps = applied.filter((t) => t.kind === 'reps').reduce((n, t) => n + t.ids.filter((id) => ['code', 'output', 'reorder'].includes(input.exercises[id]?.kind ?? '')).length, 0)
  const target = (interview?.today ? 0 : swe?.target ?? 0) + timed.length + microReps
  const minutes = applied.reduce((n, t) => n + t.minutes, 0) + (interview?.today ? 0 : sweMinutes(swe)) + timed.length * 30 + period.search + 10
  const day: CareerDay = { date, period, light, interview, applied, swe: interview?.today ? undefined : swe, timed, oa, story, target, minutes }
  byDate.set(date, day)
  return day
}

/** SWE lane minutes: the reps' own estimates, at least five minutes a rep (real reps take longer than their labels). */
export const sweMinutes = (swe?: SprintDay) => (swe ? Math.max(swe.minutes.high, swe.target * 5) : 0)

/** The applied tasks a day requires and which are still open (for the day contract). */
export function careerRemaining(day: CareerDay | undefined): string[] {
  if (!day) return []
  return day.applied.filter((t) => !t.done && t.kind !== 'reps' && t.kind !== 'interview').map((t) => (t.kind === 'live' || t.kind === 'build' || t.kind === 'guide' ? t.title : `${t.kind === 'lesson' ? 'Lesson' : t.kind === 'mock' ? 'Mock' : 'Case'}: ${t.title}`))
}

export { addDays }

/** Forget cached days for an input whose state was changed in place (tests and simulations). */
export function clearCareerCache(input: object) {
  cache.delete(input)
}
