'use client'

import Link from 'next/link'
import { IconArrowRight, IconCheck, IconLock } from '@/components/icons'
import { weekState, WEEK_STATE_LABEL } from '@/components/course/road-state'
import type { useCourseDay } from '@/components/use-course-day'
import { useReps } from '@/components/reps-provider'
import { COURSE_TARGET, courseWeekOf, PHASE_LABEL, phaseOf } from '@/data/course/calendar'
import { isSprintUnit, SPRINT_UNITS } from '@/data/course/sprint'
import { sprintWeek } from '@/components/course/road-state'
import { sprintRoad, SprintTrail } from '@/components/course/sprint-road'
import { WEEKS } from '@/data/course/weeks'

type CourseDayState = ReturnType<typeof useCourseDay>

/** The Road to Ready at a glance, under Today: fourteen milestones, where you are, what is next. */
export default function RoadMini({ cd }: { cd: CourseDayState }) {
  const { today } = useReps()
  // From the Sprint the marker sits on the week of the first unfinished sprint unit, not the calendar week.
  const current = sprintWeek(cd.course.statuses, today) ?? Math.max(1, courseWeekOf(today))
  const total = Object.values(cd.credits).reduce((a, b) => a + b, 0)
  const weeks = WEEKS.map((w) => {
    const units = cd.course.statuses.filter((s) => s.unit.week === w.number)
    return { w, state: weekState(units, w.number, current, cd.contracts.weekContract(w.number, today).complete) }
  })
  const next = weeks.find((x) => x.w.number > current)
  // From the Sprint the order is the sprint list, not the weeks: name the next unit in it.
  const phase = phaseOf(today)
  const sprintNext = cd.course.statuses.filter((s) => isSprintUnit(s.unit.id) && s.state !== 'ready' && s.state !== 'maintenance')
  if (phase !== 'course') {
    const road = sprintRoad(cd.course.statuses, today)
    return (
      <section aria-labelledby="road-mini-h" className="rounded-2xl bg-shell p-5 text-shell-ink sm:p-6" data-testid="road-mini" data-phase={phase}>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="road-mini-h" className="font-display text-[20px] font-semibold tracking-tight">
            Road to Ready
          </h2>
          <p className="num text-[12.5px] text-shell-muted" data-testid="road-left">
            {road.left ? `${road.left} must-know reps and checkpoint passes left · ${road.done} of ${SPRINT_UNITS.length} units ready` : 'The must-know list is done'} · {PHASE_LABEL[phase]}
          </p>
        </div>
        <SprintTrail nodes={road.nodes} />
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-shell-3 pt-4">
          <p className="text-[13px] text-shell-muted" data-testid="road-next">
            {sprintNext.length ? (
              <>
                {phase === 'sprint' ? 'Sprint, now' : phase === 'career' ? 'SWE lane, next' : 'Still from the Sprint'}: <span className="text-shell-ink">{sprintNext[0].unit.title}</span>
                {sprintNext[1] ? <>, then {sprintNext[1].unit.title}</> : null}. {phase === 'career' ? 'At a steady daily dose after the applied work; the big-tech units follow.' : 'Then the big-tech level-up: small doses over the holidays, full days from Jan 19.'}
              </>
            ) : (
              phase === 'career' ? 'The must-know list is done. The SWE lane continues with the big-tech units at a steady dose.' : 'The must-know list is done. Prep: interview practice from ready units; the big-tech level-up (small doses to Jan 18, full days from Jan 19).'
            )}
          </p>
          <Link href="/plan" className="inline-flex items-center gap-1.5 rounded-lg bg-shell-2 px-3 py-1.5 text-[13px] font-medium text-shell-ink hover:bg-shell-3">
            Open the road <IconArrowRight size={12} />
          </Link>
        </div>
      </section>
    )
  }
  return (
    <section aria-labelledby="road-mini-h" className="rounded-2xl bg-shell p-5 text-shell-ink sm:p-6" data-testid="road-mini">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="road-mini-h" className="font-display text-[20px] font-semibold tracking-tight">
          Road to Ready
        </h2>
        <p className="num text-[12.5px] text-shell-muted">
          {total} of {COURSE_TARGET} qualifying reps · {phase === 'course' ? `Week ${current} of 14` : PHASE_LABEL[phase]}
        </p>
      </div>
      <ol className="mt-5 grid grid-cols-7 gap-y-4 sm:grid-cols-14" aria-label="Fourteen weeks">
        {weeks.map(({ w, state }) => (
          <li key={w.number} className="relative flex flex-col items-center" data-week={w.number} data-state={state}>
            {w.number > 1 && (
              <span
                aria-hidden="true"
                className={`absolute top-[15px] right-1/2 h-[2px] w-full ${w.number === 8 ? 'max-sm:hidden ' : ''}${state === 'complete' || state === 'active' || state === 'repair' ? 'bg-flame-2' : 'border-t-2 border-dashed border-shell-3'}`}
              />
            )}
            <span
              className={`num relative z-10 grid size-8 place-items-center rounded-full text-[12px] font-bold ${
                state === 'complete'
                  ? 'bg-pass text-white'
                  : state === 'active'
                    ? 'bg-white text-[#b9500b] shadow-[0_0_0_3px_var(--flame),0_0_0_7px_rgba(234,106,16,0.25)]'
                    : state === 'repair'
                      ? 'bg-repair-soft text-repair shadow-[0_0_0_3px_var(--repair)]'
                      : state === 'ready'
                        ? 'bg-shell-3 text-shell-ink'
                        : 'bg-shell-2 text-shell-faint'
              }`}
              title={`Week ${w.number} · ${w.title} · ${WEEK_STATE_LABEL[state]}`}
            >
              {state === 'complete' ? <IconCheck size={13} strokeWidth={3} /> : state === 'locked' ? <IconLock size={12} /> : w.number}
            </span>
            <span className={`mt-1.5 hidden max-w-[72px] text-center text-[10.5px] leading-tight sm:block ${state === 'active' ? 'text-shell-ink' : 'text-shell-faint'}`}>
              {w.short}
            </span>
            <span className="sr-only">
              Week {w.number}, {w.title}: {WEEK_STATE_LABEL[state]}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-shell-3 pt-4">
        <p className="text-[13px] text-shell-muted">
          {phase !== 'course' ? (
            sprintNext.length ? (
              <span data-testid="road-next">
                Sprint, now: <span className="text-shell-ink">{sprintNext[0].unit.title}</span>
                {sprintNext[1] ? <>, then {sprintNext[1].unit.title}</> : null}. {phase === 'career' ? 'At a steady daily dose after the applied work; the big-tech units follow.' : 'Then the big-tech level-up: small doses over the holidays, full days from Jan 19.'}
              </span>
            ) : (
              <span data-testid="road-next">{phase === 'career' ? 'The must-know list is done. The SWE lane continues with the big-tech units at a steady dose.' : 'The must-know list is done. Prep: interview practice from ready units; the big-tech level-up (small doses to Jan 18, full days from Jan 19).'}</span>
            )
          ) : next ? (
            <>
              Next: <span className="text-shell-ink">Week {next.w.number} · {next.w.title}</span>. It opens when this week&apos;s checkpoints are cleared.
            </>
          ) : (
            'The last week: interview execution.'
          )}
        </p>
        <Link href="/plan" className="inline-flex items-center gap-1.5 rounded-lg bg-shell-2 px-3 py-1.5 text-[13px] font-medium text-shell-ink hover:bg-shell-3">
          Open the road <IconArrowRight size={12} />
        </Link>
      </div>
    </section>
  )
}
