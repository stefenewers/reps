import { LIVE_BUGS, LIVE_BUG_BY_ID, RERUN_AFTER_DAYS, type HelpLevel, type LiveBug } from '@/data/live'
import { daysBetween } from '@/lib/dates'
import type { Hypothesis, UpdatePart } from '@/lib/live/writeups'

/** Study state key for one bug: its attempts and the draft of the session in progress. */
export const liveKey = (id: string) => `live:${id}`

export interface LiveAttempt {
  date: string
  level: HelpLevel
  minutes: number
  /** The checks (run in the browser): hidden checks pass, existing suite passes, the learner's test catches the bug. */
  fixed: boolean
  suite: boolean
  regression: boolean
  hints: number
  /** Self-assessment, one per SELF_CHECKS item. */
  self: boolean[]
  score: number
  passed: boolean
}

export interface LiveState {
  attempts?: LiveAttempt[]
  draft?: {
    startedAt?: string
    notes?: string
    update?: string
    hints?: number
    asked?: string[]
    /** Pasted result code, from when the labs ran on the laptop. */
    code?: string
    steps?: number[]
    /** Files the learner changed, by path (the rest are the lab with the bug planted). */
    edits?: Record<string, string>
    /** The update as four short answers (lib/live/writeups.ts). */
    parts?: Partial<Record<UpdatePart['id'], string>>
    hyps?: Hypothesis[]
  }
}

export const SELF_CHECKS = [
  { id: 'reproduced', label: 'I reproduced the customer\'s symptom before reading code', points: 10 },
  { id: 'hypotheses', label: 'I said each hypothesis out loud and checked it before changing code', points: 10 },
  { id: 'update', label: 'My customer update says what happened, who is affected, what changed and what they do now, with no internal detail', points: 15 }
] as const

/** FNV-1a 32-bit, as in labs/pulse-api/reps.py: catches a mistyped result code (it is not a secret). */
export function fnv(text: string): string {
  let h = 0x811c9dc5
  for (const byte of new TextEncoder().encode(text)) h = Math.imul(h ^ byte, 0x01000193) >>> 0
  return h.toString(16).padStart(8, '0')
}

/** `03-111-42-ab12` -> the lab's verdict, or an error to show. */
export function parseResultCode(code: string, bugId: string): { fixed: boolean; suite: boolean; regression: boolean; minutes: number } | { error: string } {
  const m = code.trim().match(/^([A-Z]?\d{2})-([01]{3})-(\d{1,3})-([0-9a-f]{4})$/i)
  if (!m) return { error: 'That does not look like a result code. It has four parts, like 03-111-42-ab12.' }
  const [, id, flags, minutes, check] = m
  if (id.toUpperCase() !== bugId.toUpperCase()) return { error: `That code is for bug ${id}; this session is bug ${bugId}.` }
  if (fnv(`reps-live|${bugId}-${flags}-${minutes}`).slice(0, 4) !== check.toLowerCase()) return { error: 'The check digits do not match: copy the code again from the terminal.' }
  return { fixed: flags[0] === '1', suite: flags[1] === '1', regression: flags[2] === '1', minutes: Number(minutes) }
}

/**
 * 100 points: the lab's objective checks (fixed 35, suite 10, regression test 15), the self-assessment (35), time (5).
 * Hints cost 5 each at the prompted level. Passing needs the fix, a green suite and 70 points.
 */
export function scoreAttempt(a: { fixed: boolean; suite: boolean; regression: boolean; minutes: number; limit?: number; self: boolean[]; hints: number; level: HelpLevel }): { score: number; passed: boolean } {
  const objective = (a.fixed ? 35 : 0) + (a.suite ? 10 : 0) + (a.regression ? 15 : 0)
  const self = SELF_CHECKS.reduce((n, c, i) => n + (a.self[i] ? c.points : 0), 0)
  const time = a.minutes <= (a.limit ?? 60) ? 5 : 0
  const penalty = a.level === 'prompted' ? a.hints * 5 : 0
  const score = Math.max(0, objective + self + time - penalty)
  return { score, passed: a.fixed && a.suite && score >= 70 }
}

/** The help level for the next session: two guided, three prompted, then interview conditions. Failing drops one level. */
export function helpLevel(state: (key: string) => unknown, before?: string): HelpLevel {
  const attempts = LIVE_BUGS.filter((b) => !b.tutorial).flatMap((b) => ((state(liveKey(b.id)) as LiveState | undefined)?.attempts ?? []).filter((a) => !before || a.date < before))
  const passed = attempts.filter((a) => a.passed).length
  const last = attempts.sort((x, y) => x.date.localeCompare(y.date)).at(-1)
  const base: HelpLevel = passed < 2 ? 'guided' : passed < 5 ? 'prompted' : 'interview'
  if (last && !last.passed) return base === 'interview' ? 'prompted' : 'guided'
  return base
}

/**
 * What to practise on a date: the first bug in order not yet passed before that date that fits the day (light days take
 * 35-minute bugs only; full days take 60-minute bugs first). When nothing new fits, a passed bug comes back cold (interview conditions) once it has rested
 * RERUN_AFTER_DAYS, the longest-rested first: repetition is what makes the real round feel familiar.
 */
export function nextLiveBug(state: (key: string) => unknown, date: string, opts: { light?: boolean } = {}): { id: string; rerun: boolean } | undefined {
  const fits = (b: LiveBug) => !opts.light || b.minutes <= 35
  const tries = (id: string) => ((state(liveKey(id)) as LiveState | undefined)?.attempts ?? []).filter((a) => a.date < date)
  // The walkthrough comes first, until it is passed once; it never comes back as a rerun.
  const tutorial = LIVE_BUGS.find((b) => b.tutorial)
  if (tutorial && !tries(tutorial.id).some((a) => a.passed)) return { id: tutorial.id, rerun: false }
  // Full days take the 60-minute bugs first and leave the 35-minute ones for light days.
  const open = LIVE_BUGS.filter((b) => !b.tutorial && fits(b) && !tries(b.id).some((a) => a.passed))
  const fresh = (opts.light ? undefined : open.find((b) => b.minutes > 35)) ?? open[0]
  if (fresh) return { id: fresh.id, rerun: false }
  const rested = LIVE_BUGS.filter((b) => !b.tutorial && fits(b) && tries(b.id).length)
    .map((b) => ({ id: b.id, last: tries(b.id).map((a) => a.date).sort().at(-1)! }))
    .filter((x) => daysBetween(x.last, date) >= RERUN_AFTER_DAYS)
    .sort((x, y) => x.last.localeCompare(y.last))
  return rested[0] ? { id: rested[0].id, rerun: true } : undefined
}

export const liveDoneOn = (state: (key: string) => unknown, id: string, date: string) => ((state(liveKey(id)) as LiveState | undefined)?.attempts ?? []).some((a) => a.date === date)

export { LIVE_BUG_BY_ID }
