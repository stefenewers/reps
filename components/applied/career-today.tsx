'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import CareerPanel from '@/components/applied/career-panel'
import { Hero, MomentumCard } from '@/components/course/course-today'
import { useReps } from '@/components/reps-provider'
import { useSolveLog } from '@/components/use-solve-log'
import type { useCourseDay } from '@/components/use-course-day'
import { SECTION_BY_ID } from '@/data/course'
import { doubleDaysFrom } from '@/data/course/calendar'
import { LABS } from '@/data/course/lessons'
import { EXERCISE_BY_ID } from '@/data/curriculum'
import { careerDayOn, type CareerInput } from '@/lib/applied/plan'
import { CAREER_PERIODS } from '@/data/applied/schedule'
import { shortDate } from '@/lib/dates'
import { courseDailyPlan } from '@/lib/course/daily-plan'
import { labKey, type LabState } from '@/lib/course/labs'
import { parseLocal } from '@/lib/dates'

type CourseDayState = ReturnType<typeof useCourseDay>
const LONG_DAY = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

/** The overlay input every career read uses (attempts, solves, labs, review queue, study state). */
export function useCareerInput(): CareerInput {
  const { attempts, mastery, reviews, repo, version } = useReps()
  const { entries } = useSolveLog()
  return useMemo(() => {
    void version
    return {
      attempts,
      entries,
      mastery,
      review: reviews,
      labStates: Object.fromEntries(LABS.map((l) => [l.id, repo.state<LabState>(labKey(l.id))])),
      exercises: EXERCISE_BY_ID,
      sections: SECTION_BY_ID,
      doubleDays: doubleDaysFrom(repo.statesWithPrefix<{ date?: string; on?: boolean }>('double:')),
      state: (k: string) => repo.state(k)
    }
  }, [attempts, entries, mastery, reviews, repo, version])
}

/**
 * Today from Dec 3: one clear day. The primary (product/support) work first, the finish line built from the same
 * contract the streak reads (applied tasks, practice reps, SWE checkpoints), and one next action.
 */
export default function CareerToday({ cd }: { cd: CourseDayState }) {
  const { today } = useReps()
  const input = useCareerInput()
  // Before the first career day (Dec 3, a reset day): nothing is due, but the first day's plan is open as an optional head start.
  const firstDay = CAREER_PERIODS[0].from
  const early = today < firstDay
  const planned = useMemo(() => careerDayOn(today, input), [today, input])
  const preview = useMemo(() => (!planned && early ? careerDayOn(firstDay, input) : undefined), [planned, early, firstDay, input])
  const day = planned ?? preview
  const optional = Boolean(preview)
  const queue = useMemo(() => (day ? courseDailyPlan(today, input) : []), [day, today, input])
  const c = cd.dayContract
  const router = useRouter()
  const handedOff = useRef(false)
  const eyebrow = LONG_DAY.format(parseLocal(today))

  const tasks = (day?.applied ?? []).filter((t) => t.kind !== 'reps')
  const repsTask = (day?.applied ?? []).find((t) => t.kind === 'reps')
  const openGates = c.gates.filter((g) => g.state === 'open' || g.state === 'repair')
  const firstTask = tasks.find((t) => !t.done && t.kind !== 'interview')
  const firstRep = queue.find((q) => q.required && q.exerciseId)
  const next = firstTask
    ? { href: firstTask.href, label: `Start: ${firstTask.title}` }
    : !c.reps.met && firstRep
      ? { href: `/rep/${firstRep.exerciseId}`, label: `Practice reps (${Math.max(0, c.reps.target - c.reps.done)} to go)` }
      : openGates[0]?.next[0]
        ? { href: `/rep/${openGates[0].next[0]}`, label: `Checkpoint: ${openGates[0].title}` }
        : undefined
  // ?go=next: a finished item (NEXT_ON_TODAY) lands here and the next open item opens straight away, so the day runs
  // as one list. A finished day, or nothing left to open, stays on Today.
  useEffect(() => {
    if (handedOff.current || typeof window === 'undefined') return
    if (new URLSearchParams(window.location.search).get('go') !== 'next') return
    handedOff.current = true
    window.history.replaceState(null, '', '/')
    if (!(!optional && c.complete) && next?.href.startsWith('/')) router.replace(next.href)
  })
  if (!day) {
    return (
      <section data-testid="course-today" data-day="rest" aria-labelledby="today-h">
        <Hero
          mood="dusk"
          eyebrow={cd.day.holiday ? `${cd.day.holiday} · ${eyebrow}` : eyebrow}
          title="Rest day"
          titleId="today-h"
          titleTestId="rest-title"
          sub={<p data-testid="motivation">Nothing is due. Your plan is intact.</p>}
          aside={<MomentumCard cd={cd} today={today} preview={false} />}
        />
      </section>
    )
  }

  const complete = !optional && c.complete
  const doneTasks = tasks.filter((t) => t.done).length
  const title = optional ? 'Nothing due today.' : complete ? 'Done for today.' : day.interview?.today ? 'Interview day.' : day.interview ? 'Rehearse for tomorrow.' : day.light ? 'A light day.' : 'Product and support first.'

  return (
    <section data-testid="course-today" data-day={optional ? 'rest' : 'training'} data-optional={optional || undefined} data-complete={complete ? 'true' : 'false'} data-phase="career" aria-labelledby="today-h">
      <Hero
        mood={complete ? 'golden' : day.light || optional ? 'dusk' : 'dawn'}
        eyebrow={optional && cd.day.holiday ? `${cd.day.holiday} · ${eyebrow}` : eyebrow}
        title={title}
        titleId="today-h"
        titleTestId={optional ? 'rest-title' : undefined}
        sub={
          <>
            {optional ? (
              <p className="text-[15px]" data-testid="motivation">
                Nothing is due and your streak is safe. Product and support engineering starts {shortDate(firstDay)}. Want a head start? Tomorrow&apos;s plan is below, and anything you finish today counts toward it.
              </p>
            ) : (
              <p className="text-[12.5px] font-semibold uppercase tracking-[0.1em] opacity-75" data-testid="day-heading">
                {day.period.label} · {day.light ? 'light day' : 'full day'} · about {Math.round(day.minutes / 6) / 10} h
              </p>
            )}
            <p className={`mt-2 text-[18px] font-semibold tracking-tight ${optional ? '' : 'text-ink'}`} data-testid="today-next-line">
              {optional ? (next ? `Optional: ${next.label.replace(/^Start: /, '')}` : 'Optional head start.') : complete ? 'Everything required is done. Anything more is a head start.' : next ? next.label.replace(/^Start: (.*)$/, 'First: $1.') : 'Finish the open items below.'}
            </p>
          </>
        }
        aside={<MomentumCard cd={cd} today={today} preview={false} />}
      />

      <div className="relative mx-auto -mt-20 w-full max-w-[1180px] px-5 sm:px-8 lg:-mt-24">
        <div className="deck relative p-4 sm:p-6" data-testid="today-deck">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 [&>section]:mt-0">
              <CareerPanel day={day} />
            </div>
            <aside className={`self-start rounded-2xl p-5 ${complete ? 'tile-pass' : 'bg-surface'}`} data-testid="finish-line" aria-labelledby="finish-h">
              <h2 id="finish-h" className="text-[15px] font-semibold">
                {optional ? `Optional head start (the plan for ${shortDate(firstDay)})` : 'Done for today when'}
              </h2>
              <ul className="mt-2 flex flex-col gap-1.5 text-[13.5px]" data-testid="today-contract">
                {tasks
                  .filter((t) => t.kind !== 'interview')
                  .map((t) => (
                    <li key={t.key} className="flex items-start gap-2">
                      <span aria-hidden="true" className={t.done ? 'text-pass' : 'text-faint'}>
                        {t.done ? '✓' : '○'}
                      </span>
                      <span className={t.done ? 'text-muted line-through' : ''}>{t.title}</span>
                    </li>
                  ))}
                {!optional && (
                <li className="flex items-start gap-2" data-testid="finish-reps">
                  <span aria-hidden="true" className={c.reps.met ? 'text-pass' : 'text-faint'}>
                    {c.reps.met ? '✓' : '○'}
                  </span>
                  <span>
                    <span className="num font-semibold">
                      {c.reps.done} / {c.reps.target}
                    </span>{' '}
                    practice reps{repsTask ? ' (applied first, then the SWE lane)' : ' (SWE lane)'}
                  </span>
                </li>
                )}
                {!optional && openGates.map((g) => (
                  <li key={g.id} className="flex items-start gap-2">
                    <span aria-hidden="true" className="text-faint">
                      ○
                    </span>
                    <span>SWE checkpoint: {g.title}</span>
                  </li>
                ))}
                {!optional && c.repair.map((r) => (
                  <li key={r.gateId} className="flex items-start gap-2 text-repair">
                    <span aria-hidden="true">○</span>
                    <span>Repair: {r.title}</span>
                  </li>
                ))}
              </ul>
              <span className="bar mt-3 block h-1.5" aria-hidden="true">
                <span style={{ width: `${(100 * (doneTasks + (!optional && c.reps.met ? 1 : 0))) / Math.max(1, tasks.filter((t) => t.kind !== 'interview').length + (optional ? 0 : 1))}%`, background: 'var(--pass)' }} />
              </span>
              {next && !complete && (
                <Link href={next.href} className="btn btn-accent mt-4 !h-auto min-h-10 w-full justify-center !whitespace-normal !py-2 text-center leading-snug" data-testid="training-start">
                  {optional ? next.label.replace(/^Start: /, 'Start early: ') : next.label}
                </Link>
              )}
              {complete && (
                <p className="mt-3 text-[13.5px] font-semibold text-green-ink" data-testid="day-complete">
                  Good work. Rest, or get a head start: the next reps are in the queue.
                </p>
              )}
              <p className="mt-3 text-[12px] text-muted">{optional ? 'Nothing here is owed today. Whatever you do now is one less thing tomorrow.' : 'The story and the job search are on the list but never block the day.'}</p>
            </aside>
          </div>
        </div>
      </div>

      {next && !complete && (
        <div className="fixed inset-x-0 bottom-[60px] z-20 border-t border-line bg-bg/95 px-4 py-2.5 backdrop-blur-md lg:hidden" data-testid="mobile-next">
          <Link href={next.href} className="btn btn-accent w-full justify-center overflow-hidden">
            <span className="truncate">
            {optional ? next.label.replace(/^Start: /, 'Start early: ') : next.label}</span>
          </Link>
        </div>
      )}
    </section>
  )
}
