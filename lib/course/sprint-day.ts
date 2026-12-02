import { LABS } from '@/data/course/lessons'
import { BIG_TECH_PACK, inSprint, LEVELUP_END, LEVELUP_FULL_FROM, LEVELUP_START, SPRINT_START, SPRINT_UNITS } from '@/data/course/sprint'
import type { ContractInput } from '@/lib/course/contract'
import { labProgress } from '@/lib/course/labs'
import { courseStatus, unitsOn } from '@/lib/course/routing'
import { LEVELUP_CONFIG, nextTrainingDay, requiredWork, sprintPlan, type SprintDay, type SprintPlan, type SprintPlanInput } from '@/lib/course/sprint-plan'
import type { ReviewItem } from '@/lib/types'
import { addDays } from '@/lib/dates'

/** ContractInput plus the review queue (optional: without it the review block is empty, the targets are the same). */
export type OverlayInput = ContractInput & { review?: ReviewItem[] }

const cache = new WeakMap<object, Map<string, SprintPlan>>()

/** The sprint plan as of the START of `date`: statuses and labs from attempts before it, so a day's target never moves during the day. */
export function sprintPlanAsOf(date: string, input: OverlayInput): SprintPlan {
  let byDate = cache.get(input)
  if (!byDate) cache.set(input, (byDate = new Map()))
  const hit = byDate.get(date)
  if (hit) return hit
  const plan = sprintPlan(planInputAsOf(date, input), date, { double: input.doubleDays?.includes(date) })
  byDate.set(date, plan)
  return plan
}

const levelUpCache = new WeakMap<object, Map<string, SprintPlan>>()

/** The Level-up plan (big-tech units) as of the START of `date`. */
export function levelUpPlanAsOf(date: string, input: OverlayInput): SprintPlan {
  let byDate = levelUpCache.get(input)
  if (!byDate) levelUpCache.set(input, (byDate = new Map()))
  const hit = byDate.get(date)
  if (hit) return hit
  const plan = sprintPlan(planInputAsOf(date, input), date, { config: LEVELUP_CONFIG })
  byDate.set(date, plan)
  return plan
}

/** The Level-up day for a date from LEVELUP_START (after LEVELUP_END only while required work is left, first in line). */
export function levelUpDayOn(date: string, input: OverlayInput): SprintDay | undefined {
  if (date < LEVELUP_START) return undefined
  const plan = levelUpPlanAsOf(date, input)
  if (date > LEVELUP_END && !plan.behindBy) return undefined
  return plan.days.find((d) => d.date === date)
}

const inputCache = new WeakMap<object, Map<string, SprintPlanInput>>()

/** The sprint planner's input as of the START of `date` (attempts, labs and solves before it). */
export function planInputAsOf(date: string, input: OverlayInput): SprintPlanInput {
  let byDate = inputCache.get(input)
  if (!byDate) inputCache.set(input, (byDate = new Map()))
  const hit = byDate.get(date)
  if (hit) return hit
  const before = input.attempts.filter((a) => a.date < date)
  const statuses = courseStatus({ attempts: before, mastery: input.mastery, exercises: input.exercises, sections: input.sections, today: date })
  const labsDone = new Set(LABS.filter((l) => { const p = labProgress(l, input.labStates[l.id], before); return p.done && (p.doneOn ?? '') < date }).map((l) => l.id))
  const out: SprintPlanInput = { statuses, review: input.review ?? [], attempts: before, entries: input.entries.filter((e) => e.date < date), exercises: input.exercises, mastery: input.mastery, labsDone }
  byDate.set(date, out)
  return out
}

/** Every required Sprint item (reps, repairs, checkpoints, labs) was finished before `date`. */
export function sprintDoneBy(date: string, input: OverlayInput): boolean {
  return requiredWork(planInputAsOf(date, input)).length === 0
}

/** The sprint day for a date in [SPRINT_START, SPRINT_END] (or a spill day), as planned at its start. */
export function sprintDayOn(date: string, input: OverlayInput): SprintDay | undefined {
  if (date < SPRINT_START) return undefined
  return sprintPlanAsOf(date, input).days.find((d) => d.date === date)
}

/**
 * When each sprint unit's checkpoints and labs are due: the training day after its path is first fully passed.
 * First-pass dates never move, so a due date never moves once it exists. Nothing is due before SPRINT_START
 * (LEVELUP_START for the big-tech units).
 */
export function sprintDueDates(input: Pick<ContractInput, 'attempts'>): { gates: Map<string, string>; labs: Map<string, string> } {
  const first = new Map<string, string>()
  for (const a of input.attempts) if (a.passed && a.completedAt && !a.solutionViewed && (!first.has(a.exerciseId) || a.date < first.get(a.exerciseId)!)) first.set(a.exerciseId, a.date)
  const gates = new Map<string, string>()
  const labs = new Map<string, string>()
  for (const unit of unitsOn(SPRINT_START)) {
    const sprint = (SPRINT_UNITS as readonly string[]).includes(unit.id)
    const levelUp = (BIG_TECH_PACK as readonly string[]).includes(unit.id)
    if ((!sprint && !levelUp) || !unit.path?.length) continue
    const dates = unit.path.map((id) => first.get(id))
    if (dates.some((d) => !d)) continue
    const done = (dates as string[]).sort().at(-1)!
    // Level-up units are due from LEVELUP_START: one finished early is practice until then.
    const from = sprint ? SPRINT_START : LEVELUP_START
    const due = nextTrainingDay(done >= from ? done : sprint ? from : addDays(from, -1))
    // Level-up builds wait for full days (LEVELUP_FULL_FROM); a build two units share is due on the earlier date.
    const labDue = levelUp && !sprint && due < LEVELUP_FULL_FROM ? LEVELUP_FULL_FROM : due
    for (const g of unit.gateIds) if (!gates.has(g) || due < gates.get(g)!) gates.set(g, due)
    for (const l of unit.labIds) if (!LABS.find((x) => x.id === l)?.optional && (!labs.has(l) || labDue < labs.get(l)!)) labs.set(l, labDue)
  }
  return { gates, labs }
}

export { inSprint }
