import { SECTION_BY_ID } from '@/data/course'
import { courseWeekOf, dayType } from '@/data/course/calendar'
import { LAB_BY_ID, LESSON_BY_ID } from '@/data/course/lessons'
import { FORMAT_ROTATION, SQL_CHECKLIST, STORY_PROMPTS, type StoryPrompt } from '@/data/course/prep-content'
import type { DayPlan } from '@/data/course/schedule'
import { inLight, isBigTech, LEVELUP_FULL_FROM, MOCK_UNITS, MOCKS_FROM, PREP_START, REVIEW_PER_DAY, SPRINT_START } from '@/data/course/sprint'
import { prepStartFor } from '@/lib/course/phase'
import type { AssessmentFormat } from '@/data/assessments'
import { sqlNext } from '@/lib/course/assessment'
import { labProgress } from '@/lib/course/labs'
import { courseStatus, unitInventory, type UnitStatus } from '@/lib/course/routing'
import { orderedReview, type ReviewPick, type SprintDay } from '@/lib/course/sprint-plan'
import { levelUpDayOn, sprintDayOn, type OverlayInput } from '@/lib/course/sprint-day'
import { addDays, daysBetween, parseLocal } from '@/lib/dates'
import type { Attempt } from '@/lib/types'

/**
 * Prep mode, from PREP_START: a fixed daily template filled from units already
 * ready. It does not depend on weeks 6–13 of the old course.
 *  1. Timed: two problems, 30 minutes each, mixed and unlabeled. A miss comes back three days later.
 *  2. Format practice, rotating Mon–Sat: a CodeSignal-style 4-level build, API integration, debugging, SQL.
 *  3. The AI project ramp: structured output → tools → retrieval → evals → write-up.
 *  4. Behavioral: one STAR or project deep-dive prompt, saved under `story:<id>`.
 *  5. Level-up (Dec 18–Feb 27): the day's big-tech reps, checkpoints and builds (lib/course/sprint-day.ts); from
 *     Jan 19 also the next system-design lesson.
 *  6. Review: up to four pending review-queue items.
 * Sprint work that spilled (Prep’s first week (SPILL_END)) comes first. Light days (Dec 18–Jan 18, travel) keep only
 * one timed problem, three review items, the story and the Level-up's small dose. Derived every time; nothing stored.
 */

export const storyKey = (id: string) => `story:${id}`
export const TIMED_MINUTES = 30
export const TIMED_PER_DAY = 2
/** Light days (travel): one timed problem, three review items. */
export const LIGHT_TIMED = 1
export const LIGHT_REVIEW = 3

export interface PrepFormat {
  kind: 'codesignal' | 'api' | 'debug' | 'sql' | 'assessment'
  /** An online-assessment simulation to run (/assessment/<format>). */
  assessment?: AssessmentFormat
  title: string
  minutes: number
  note: string
  /** Graded SQL queries (sql). */
  exerciseIds?: string[]
  /** A lab (codesignal), a rep (api / debug), or a checklist session done outside the app (sql). */
  labId?: string
  exerciseId?: string
  checklist?: { id: string; title: string; items: string[] }
}

export interface AiStep {
  key: string
  title: string
  lessonId?: string
  labId?: string
  /** Needs a real model call: build it outside the app with the same scaffold. */
  outside?: boolean
}

export const AI_RAMP: AiStep[] = [
  { key: 'discovery', title: 'Discovery: the workflow and what success means', lessonId: 'ae-discovery' },
  { key: 'structured', title: 'Structured output + validation', lessonId: 'ae-model-boundary', labId: 'lab-support-router' },
  { key: 'tools', title: 'Tools: the model proposes, code executes', lessonId: 'ae-tools-workflows' },
  { key: 'retrieval', title: 'Retrieval: grounded answers', lessonId: 'ae-retrieval', labId: 'lab-grounded-answer' },
  { key: 'evals', title: 'Evals: tests for AI behaviour', lessonId: 'ae-evals' },
  { key: 'write-up', title: 'Write-up: the customer workflow, end to end', labId: 'lab-fde-workflow', outside: true }
]

/** Light system design for entry-level loops, one lesson at a time from LEVELUP_FULL_FROM. */
export const DESIGN_RAMP: AiStep[] = [
  { key: 'apis', title: 'APIs: contracts, status codes, versioning', lessonId: 'sd-apis' },
  { key: 'persistence', title: 'Persistence: what to store and how to query it', lessonId: 'sd-persistence' },
  { key: 'auth', title: 'Auth and permissions', lessonId: 'sd-auth-permissions' },
  { key: 'production', title: 'Production awareness: failure, retries, monitoring', lessonId: 'sd-production-awareness' },
  { key: 'cases', title: 'Design cases: talk one through in 20 minutes', lessonId: 'sd-design-cases' }
]

export interface PrepDay {
  date: string
  plan: DayPlan
  /** Reps the day asks for: timed problems, review, Level-up work, and any sprint carry-over. */
  target: number
  timed: string[]
  format?: PrepFormat
  ai?: AiStep
  story?: StoryPrompt
  /** The next system-design lesson (from Jan 19). */
  design?: AiStep
  review: ReviewPick[]
  /** Sprint work spilled into Prep’s first week (SPILL_END) (required, first). */
  carry?: SprintDay
  /** Level-up work for the day (required, from LEVELUP_START). */
  learn?: SprintDay
  /** A light (travel) day. */
  light: boolean
}

const passedOk = (a: Attempt) => a.passed && a.completedAt && !a.solutionViewed

/** Ready units only (state ready or maintenance), as of the start of the date. */
export function readyStatuses(date: string, input: OverlayInput): UnitStatus[] {
  const before = input.attempts.filter((a) => a.date < date)
  return courseStatus({ attempts: before, mastery: input.mastery, exercises: input.exercises, sections: input.sections, today: date }).filter(
    (s) => s.state === 'ready' || s.state === 'maintenance'
  )
}

/**
 * Two timed problems from ready units, unlabeled: first any timed miss now three or more days old and not passed
 * since, then problems never passed, then those passed longest ago; at most one per unit.
 */
export function timedPicks(date: string, input: OverlayInput, ready: UnitStatus[], perDay: number = TIMED_PER_DAY): string[] {
  const before = input.attempts.filter((a) => a.date < date)
  const lastPass = new Map<string, string>()
  const lastMiss = new Map<string, string>()
  for (const a of before) {
    if (passedOk(a)) lastPass.set(a.exerciseId, a.date > (lastPass.get(a.exerciseId) ?? '') ? a.date : lastPass.get(a.exerciseId)!)
    else if (!a.passed) lastMiss.set(a.exerciseId, a.date > (lastMiss.get(a.exerciseId) ?? '') ? a.date : lastMiss.get(a.exerciseId)!)
  }
  const candidates = ready.flatMap((s) =>
    [...s.path, ...unitInventory(s.unit, input)]
      .filter((e) => e.kind === 'code' && !e.lab && !e.gate && (e.repType === 'capstone' || e.stage === 'pattern' || e.stage === 'interview' || e.minutes >= 10))
      .map((e) => ({ id: e.id, unitId: s.unit.id }))
  )
  const rank = (id: string) => {
    const miss = lastMiss.get(id)
    if (miss && (!lastPass.has(id) || lastPass.get(id)! < miss)) return daysBetween(miss, date) >= 3 ? 0 : 9
    return lastPass.has(id) ? 2 : 1
  }
  // Mostly Mediums: target companies ask Mediums, so a difficulty-3+ problem goes before an easier one at the same rank.
  const medium = (id: string) => ((input.exercises[id]?.difficulty ?? 2) >= 3 ? 1 : 0)
  const ordered = [...new Map(candidates.map((c) => [c.id, c])).values()]
    .filter((c) => rank(c.id) < 9)
    .sort((a, b) => rank(a.id) - rank(b.id) || medium(b.id) - medium(a.id) || (lastPass.get(a.id) ?? '').localeCompare(lastPass.get(b.id) ?? '') || a.id.localeCompare(b.id))
  const out: string[] = []
  const units = new Set<string>()
  for (const c of ordered) {
    if (out.length >= perDay) break
    if (units.has(c.unitId)) continue
    out.push(c.id)
    units.add(c.unitId)
  }
  return out
}

/** Today's format practice (Mon–Sat rotation), pointing at the next unfinished piece of it. */
export function formatFor(date: string, input: OverlayInput): PrepFormat | undefined {
  const dow = parseLocal(date).getDay()
  const f = FORMAT_ROTATION.find((x) => x.dow === dow)
  if (!f) return undefined
  const passed = new Set(input.attempts.filter((a) => a.date < date && passedOk(a)).map((a) => a.exerciseId))
  const base: PrepFormat = { kind: f.kind, title: f.title, minutes: f.minutes, note: f.note }
  if (f.kind === 'codesignal') {
    const labId = ['lab-bank-system', 'lab-inmemory-db'].find((id) => LAB_BY_ID[id] && !labProgress(LAB_BY_ID[id], input.labStates[id], input.attempts).done) ?? 'lab-inmemory-db'
    return { ...base, labId }
  }
  if (f.kind === 'assessment') {
    const assessment: AssessmentFormat = dow === 5 ? 'gca' : Math.floor(daysBetween(SPRINT_START, date) / 7) % 2 === 0 ? 'hackerrank' : 'amazon-oa'
    return { ...base, assessment }
  }
  if (f.kind === 'sql') {
    // Graded SQL first (data/exercises/course/sql.ts); the outside checklist only if there is none.
    const exerciseIds = sqlNext(date, input)
    if (exerciseIds.length) return { ...base, title: 'Graded SQL', note: 'Four queries, checked against hidden data with NULLs, ties and duplicates.', exerciseIds }
    const n = Math.floor(daysBetween(SPRINT_START, date) / 7)
    return { ...base, checklist: SQL_CHECKLIST[n % SQL_CHECKLIST.length] }
  }
  const reps = SECTION_BY_ID[f.kind === 'api' ? 'prep-api' : 'prep-debug']?.exercises ?? []
  const next = reps.find((e) => !passed.has(e.id)) ?? reps[Math.floor(daysBetween(SPRINT_START, date) / 7) % Math.max(1, reps.length)]
  return { ...base, exerciseId: next?.id }
}

/** The next AI-ramp step not done yet (its lesson read and, where it has one, its lab done). */
export function aiStepFor(input: OverlayInput & { state?: (key: string) => unknown }): AiStep | undefined {
  const read = (id: string) => Boolean(input.state?.(`lesson:${id}`))
  return AI_RAMP.find((s) => (s.lessonId && LESSON_BY_ID[s.lessonId] && !read(s.lessonId)) || (s.labId && LAB_BY_ID[s.labId] && !labProgress(LAB_BY_ID[s.labId], input.labStates[s.labId], input.attempts).done))
}

export interface StoryState {
  answer?: string
  savedOn?: string
  /** Dates it was retold aloud against a 2-minute timer. */
  retold?: string[]
  status?: string
}

/** Days between spoken re-tells of a written story. */
export const RETELL_DAYS = 3

/**
 * One story prompt a day: the first not written yet (in bank order: the 90-second intro first); once all are written,
 * the one retold longest ago, if that was RETELL_DAYS or more ago; else rotate.
 */
export function storyFor(date: string, state?: (key: string) => unknown): StoryPrompt {
  const get = (p: StoryPrompt) => state?.(storyKey(p.id)) as StoryState | undefined
  const open = STORY_PROMPTS.filter((p) => !get(p)?.answer?.trim())
  if (open.length) return open[0]
  const last = (p: StoryPrompt) => [get(p)?.savedOn ?? '', ...(get(p)?.retold ?? [])].sort().at(-1) ?? ''
  const due = [...STORY_PROMPTS].sort((a, b) => last(a).localeCompare(last(b))).find((p) => !last(p) || daysBetween(last(p), date) >= RETELL_DAYS)
  return due ?? STORY_PROMPTS[Math.max(0, daysBetween(SPRINT_START, date)) % STORY_PROMPTS.length]
}

/** The next system-design lesson not read yet, from LEVELUP_FULL_FROM. */
export function designStepFor(date: string, state?: (key: string) => unknown): AiStep | undefined {
  if (date < LEVELUP_FULL_FROM) return undefined
  return DESIGN_RAMP.find((s) => s.lessonId && LESSON_BY_ID[s.lessonId] && !state?.(`lesson:${s.lessonId}`))
}

const cache = new WeakMap<object, Map<string, PrepDay | null>>()

/** The Prep day for a date from Prep's start (prepStartFor: the day after the Sprint list is done, PREP_START at the latest); undefined before it or on rest. */
export function prepDayOn(date: string, input: OverlayInput & { state?: (key: string) => unknown }): PrepDay | undefined {
  if (date < prepStartFor(input) || dayType(date) !== 'training') return undefined
  let byDate = cache.get(input)
  if (!byDate) cache.set(input, (byDate = new Map()))
  if (byDate.has(date)) return byDate.get(date) ?? undefined
  const light = inLight(date)
  const ready = readyStatuses(date, input)
  const carry = sprintDayOn(date, input)
  const learn = levelUpDayOn(date, input)
  const timed = timedPicks(date, input, ready, light ? LIGHT_TIMED : TIMED_PER_DAY)
  const before = input.attempts.filter((a) => a.date < date)
  const taken = new Set([...timed, ...(carry?.newReps.map((r) => r.exerciseId) ?? []), ...(learn?.newReps.map((r) => r.exerciseId) ?? [])])
  const review = orderedReview({ review: input.review ?? [], exercises: input.exercises, mastery: input.mastery, attempts: before })
    .filter((r) => !taken.has(r.exerciseId))
    .slice(0, light ? LIGHT_REVIEW : REVIEW_PER_DAY)
  const format = light ? undefined : formatFor(date, input)
  const ai = light ? undefined : aiStepFor(input)
  const design = light ? undefined : designStepFor(date, input.state)
  const story = storyFor(date, input.state)
  const carryReps = carry ? carry.target : 0
  const learnReps = learn ? learn.target : 0
  const plan: DayPlan = {
    date,
    week: courseWeekOf(date),
    focusUnits: [...(carry?.focusUnits ?? []), ...(learn?.focusUnits ?? [])],
    gatesDue: [...(carry?.gatesDue ?? []), ...(learn?.gatesDue ?? [])],
    labsDue: [...(carry?.labsDue ?? []), ...(learn?.labsDue ?? [])],
    targetsDue: [],
    theme: light
      ? `Light day: ${learn?.newReps.length ? `${learn.theme} (small dose), ` : ''}one timed problem, review, a story`
      : `Prep: ${learn?.newReps.length || learn?.gates.length ? `${learn.theme}, ` : ''}${timed.length} timed problems, ${format?.title ?? 'review'}${ai ? `, AI: ${ai.title}` : ''}`
  }
  const day: PrepDay = { date, plan, target: timed.length + review.length + carryReps + learnReps, timed, format, ai, story, design, review, carry, learn, light }
  byDate.set(date, day)
  return day
}

/** Prep mocks: from `from` (mocksFromFor: MOCK_LEAD_DAYS after Prep starts, MOCKS_FROM at the latest), only when every unit the mock draws on is ready (big-tech units only once their checkpoint is cleared). */
export function prepMockAllowed(date: string, mockId: string, statuses: UnitStatus[], from: string = MOCKS_FROM): boolean {
  if (date < from) return false
  const units = MOCK_UNITS[mockId]
  if (!units) return false
  return units.every((id) => {
    const s = statuses.find((x) => x.unit.id === id)
    if (!s || (s.state !== 'ready' && s.state !== 'maintenance')) return false
    return !isBigTech(id) || (s.gates.length > 0 && s.gates.every((g) => g.cleared))
  })
}

/** Prep is open on a date (interview mode, regardless of w13-transfer). Pass `start` (prepStartFor) once known. */
export const prepOpen = (date: string, start: string = PREP_START) => date >= start

export { SPRINT_START, addDays }
