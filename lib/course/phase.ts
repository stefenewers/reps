import { LABS } from '@/data/course/lessons'
import { CAREER_FROM, inSprint, LIGHT_FROM, MOCK_LEAD_DAYS, MOCKS_FROM, PREP_START, SPRINT_START } from '@/data/course/sprint'
import { labProgress } from '@/lib/course/labs'
import { sprintDoneBy, type OverlayInput } from '@/lib/course/sprint-day'
import { addDays } from '@/lib/dates'

/**
 * Phase dates follow progress. Prep starts the day after every required Sprint item is done, and mocks open
 * MOCK_LEAD_DAYS after that. PREP_START and MOCKS_FROM are the latest those can be: until the Sprint list is done
 * (from attempts, so nothing here is stored or projected), they are the dates.
 */

const cache = new WeakMap<object, string>()

export function prepStartFor(input: OverlayInput): string {
  const hit = cache.get(input)
  if (hit) return hit
  // Completion can only change on a day with work: the day after each attempt or finished lab is a candidate.
  const days = new Set<string>()
  for (const a of input.attempts) if (a.date >= SPRINT_START && a.date < PREP_START) days.add(addDays(a.date, 1))
  for (const l of LABS) {
    const on = labProgress(l, input.labStates[l.id], input.attempts).doneOn
    if (on && on >= SPRINT_START && on < PREP_START) days.add(addDays(on, 1))
  }
  const candidates = [...days].filter((d) => d < PREP_START).sort()
  let start = PREP_START
  // Cheap common case: not done as of the latest candidate means not done at all yet.
  if (candidates.length && sprintDoneBy(candidates.at(-1)!, input)) start = candidates.find((d) => sprintDoneBy(d, input)) ?? PREP_START
  cache.set(input, start)
  return start
}

/** Mocks: MOCK_LEAD_DAYS after Prep starts when that is before the light (travel) weeks, else MOCKS_FROM (after them). */
export const mocksFromFor = (input: OverlayInput): string => {
  const early = addDays(prepStartFor(input), MOCK_LEAD_DAYS)
  return early < LIGHT_FROM && early < MOCKS_FROM ? early : MOCKS_FROM
}

export type Phase = 'course' | 'sprint' | 'prep' | 'career'

export function phaseFor(date: string, input: OverlayInput): Phase {
  if (date < SPRINT_START) return 'course'
  // From Dec 3 the career plan, whatever the Sprint's state: no DSA gate blocks the applied lane.
  if (date >= CAREER_FROM) return 'career'
  if (date >= prepStartFor(input)) return 'prep'
  return inSprint(date) ? 'sprint' : 'prep'
}
