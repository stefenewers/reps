'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { useReps } from '@/components/reps-provider'
import { useSolveLog } from '@/components/use-solve-log'
import { SECTION_BY_ID } from '@/data/course'
import { doubleDaysFrom } from '@/data/course/calendar'
import { phaseFor } from '@/lib/course/phase'
import { LAB_BY_ID, LABS, LESSON_BY_ID } from '@/data/course/lessons'
import { LEVELUP_LABEL, LIGHT_LABEL, SPILL_LABEL, SPRINT_CAP, SPRINT_END, SPRINT_END_LABEL } from '@/data/course/sprint'
import { jobSearchOn } from '@/data/course/job-search'
import { EXERCISE_BY_ID } from '@/data/curriculum'
import { labKey, type LabState } from '@/lib/course/labs'
import { prepDayOn, storyFor, TIMED_MINUTES } from '@/lib/course/prep-plan'
import StoryCard from '@/components/course/story-card'
import CareerPanel from '@/components/applied/career-panel'
import { careerDayOn } from '@/lib/applied/plan'
import { ASSESSMENTS } from '@/data/assessments'
import { assessmentScores, formatLaneOn } from '@/lib/course/assessment'
import { sprintPlanAsOf } from '@/lib/course/sprint-day'
import { shortDate } from '@/lib/dates'

/**
 * Today from Nov 16: the Sprint's numbers (target, review block, behind-by, when it ends) or Prep's template
 * (Level-up work, timed problems, format practice, the AI ramp, a story prompt, light system design, review, the job
 * search). Everything derived.
 */
export default function OverlayPanel() {
  const { attempts, mastery, reviews, repo, today, version } = useReps()
  const { entries } = useSolveLog()
  const input = useMemo(() => {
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
  const phase = useMemo(() => phaseFor(today, input), [today, input])
  const sprint = useMemo(() => (phase === 'sprint' ? sprintPlanAsOf(today, input) : undefined), [phase, today, input])
  const prep = useMemo(() => (phase === 'prep' ? prepDayOn(today, input) : undefined), [phase, today, input])
  // The Format lane runs alongside the Sprint from Dec 1 (data/assessments.ts): outside the rep target.
  const lane = useMemo(() => (phase === 'sprint' ? formatLaneOn(today, input) : undefined), [phase, today, input])
  const scores = useMemo(() => {
    void version
    return assessmentScores(repo.engine.all('study_state'))
  }, [repo, version])
  const sprintStory = useMemo(() => (phase === 'sprint' ? storyFor(today, input.state) : undefined), [phase, today, input])
  const career = useMemo(() => (phase === 'career' ? careerDayOn(today, input) : undefined), [phase, today, input])
  if (phase === 'course') return null
  if (phase === 'career') return career ? <CareerPanel day={career} /> : null
  const title = (id: string) => EXERCISE_BY_ID[id]?.title ?? id

  if (sprint) {
    const day = sprint.days.find((d) => d.date === today)
    return (
      <section className="mt-5 rounded-2xl bg-surface px-4 py-3.5" data-testid="sprint-panel" data-behind={sprint.behindBy}>
        <p className="text-[14.5px] font-semibold">
          Sprint to {SPRINT_END_LABEL}: <span className="num">{sprint.remaining}</span> must-know reps left
          {sprint.endsOn ? <> · on plan to finish {shortDate(sprint.endsOn)}</> : null}
        </p>
        {sprint.behindBy > 0 && (
          <p className="mt-1 text-[13.5px] font-semibold text-repair" data-testid="sprint-behind">
            Behind by {sprint.behindBy}: even {SPRINT_CAP} a day cannot hold it all, so the lowest-priority work (linked lists, then binary search) moves to {SPILL_LABEL}.
          </p>
        )}
        {day && day.review.length > 0 && (
          <p className="mt-1 text-[13px] text-ink-2" data-testid="sprint-review">
            Review first ({day.review.length}): {day.review.map((r) => `${title(r.exerciseId)}${r.why === 'shaky' ? ' (shaky)' : ''}`).join(' · ')}
            {day.redo ? ` · Saturday redo: LC ${day.redo.lc} ${day.redo.title}, unaided` : ''}
          </p>
        )}
        {day && (
          <p className="num mt-1 text-[12.5px] text-muted">
            About {Math.round(day.minutes.low / 6) / 10}–{Math.round(day.minutes.high / 6) / 10} h today. Through {shortDate(SPRINT_END)}. Then the big-tech level-up {LEVELUP_LABEL}: small doses on light days {LIGHT_LABEL}, full days from Jan 19.
          </p>
        )}
        {lane && (
          <div className="mt-2.5 border-t border-line pt-2.5" data-testid="format-lane" data-kind={lane.kind}>
            <p className="text-[13.5px] font-semibold">
              Format practice: {lane.title} ({lane.minutes} min)
            </p>
            <p className="text-[13px] text-ink-2">{lane.note} Real assessments can arrive any day; this is outside today&apos;s rep count.</p>
            {lane.kind === 'assessment' ? (
              <Link className="text-[14px] font-medium underline underline-offset-2" href={`/assessment/${lane.format}`}>
                Start the {lane.title} assessment
              </Link>
            ) : lane.kind === 'sql' ? (
              <span className="flex flex-wrap gap-x-3">
                {lane.exerciseIds.map((id) => (
                  <Link key={id} className="text-[14px] font-medium underline underline-offset-2" href={`/rep/${id}`}>
                    {title(id)}
                  </Link>
                ))}
              </span>
            ) : (
              <Link className="text-[14px] font-medium underline underline-offset-2" href={`/lab/${lane.labId}`}>
                {LAB_BY_ID[lane.labId]?.title}
              </Link>
            )}
            {scores.length > 0 && (
              <p className="num mt-1 text-[12.5px] text-muted" data-testid="assessment-scores">
                Recent: {scores.slice(0, 3).map((s) => `${ASSESSMENTS[s.format as keyof typeof ASSESSMENTS]?.title ?? s.format} ${s.passed}/${s.total} (${shortDate(s.date)})`).join(' · ')}
              </p>
            )}
          </div>
        )}
        {sprintStory && (
          <div className="mt-2.5 border-t border-line pt-2.5">
            <StoryCard key={sprintStory.id} prompt={sprintStory} label="Story of the day" />
          </div>
        )}
      </section>
    )
  }

  if (!prep) return null
  const job = jobSearchOn(today)
  const learn = prep.learn
  return (
    <section className="mt-5 flex flex-col gap-3 rounded-2xl bg-surface px-4 py-3.5" data-testid="prep-panel" data-light={prep.light || undefined}>
      <p className="text-[14.5px] font-semibold">
        {prep.light ? `Light day (${LIGHT_LABEL}): keep it warm, a small dose of new` : learn ? `Level-up and Prep (${LEVELUP_LABEL})` : 'Prep: interview practice from ready units'}
      </p>
      {prep.carry && (
        <p className="text-[13.5px] font-semibold text-repair" data-testid="prep-carry">
          Sprint carry-over first: {prep.carry.newReps.length + prep.carry.gates.length} items ({prep.carry.theme.replace('Sprint carry-over: ', '')}).
        </p>
      )}
      {learn && (learn.newReps.length > 0 || learn.gates.length > 0 || learn.repairs.length > 0 || learn.labsDue.length > 0) && (
        <div data-testid="prep-learn">
          <p className="label">{prep.light ? 'Level-up, small dose' : 'Level-up first'}: {learn.theme.replace(/^Level-up( carry-over)?: /, '')}</p>
          {learn.behindBy > 0 && <p className="text-[13px] font-semibold text-repair">Behind by {learn.behindBy}: it stays first in line until it is done.</p>}
          <span className="flex flex-wrap gap-x-3">
            {[...learn.repairs, ...learn.newReps.map((r) => r.exerciseId)].map((id) => (
              <Link key={id} className="text-[14px] font-medium underline underline-offset-2" href={`/rep/${id}`}>
                {title(id)}
              </Link>
            ))}
          </span>
          {learn.gates.length > 0 && <p className="text-[13px] text-ink-2">Checkpoints today: {learn.gates.map((g) => g.gateId).join(' · ')} (from the checkpoint card).</p>}
          {learn.labsDue.map((id) => (
            <Link key={id} className="text-[14px] font-medium underline underline-offset-2" href={`/lab/${id}`}>
              Build: {LAB_BY_ID[id]?.title ?? id}
            </Link>
          ))}
        </div>
      )}
      <div data-testid="prep-timed">
        <p className="label">1 · Timed, {TIMED_MINUTES} min each, unlabeled</p>
        <p className="text-[13px] text-muted">Each opens with a plan box: write the approach and its time and space first, say it out loud, then code. It is compared with the reference after you pass.</p>
        <ul className="mt-1 flex flex-col gap-1">
          {prep.timed.map((id, i) => (
            <li key={id}>
              <Link className="text-[14px] font-medium underline underline-offset-2" href={`/rep/${id}?plan=1&mode=interview`}>
                Problem {i + 1}
              </Link>
            </li>
          ))}
          {!prep.timed.length && <li className="text-[13px] text-muted">No ready unit has a problem left to time today.</li>}
        </ul>
      </div>
      {prep.format && (
        <div data-testid="prep-format" data-kind={prep.format.kind}>
          <p className="label">
            2 · {prep.format.title} ({prep.format.minutes} min)
          </p>
          <p className="text-[13px] text-ink-2">{prep.format.note}</p>
          {prep.format.assessment && (
            <Link className="text-[14px] font-medium underline underline-offset-2" href={`/assessment/${prep.format.assessment}`} data-testid="prep-assessment">
              Start the {ASSESSMENTS[prep.format.assessment].title} assessment
            </Link>
          )}
          {prep.format.exerciseIds && (
            <span className="flex flex-wrap gap-x-3">
              {prep.format.exerciseIds.map((id) => (
                <Link key={id} className="text-[14px] font-medium underline underline-offset-2" href={`/rep/${id}`}>
                  {title(id)}
                </Link>
              ))}
            </span>
          )}
          {prep.format.labId && (
            <Link className="text-[14px] font-medium underline underline-offset-2" href={`/lab/${prep.format.labId}`}>
              {LAB_BY_ID[prep.format.labId]?.title}
            </Link>
          )}
          {prep.format.exerciseId && (
            <Link className="text-[14px] font-medium underline underline-offset-2" href={`/rep/${prep.format.exerciseId}`}>
              {title(prep.format.exerciseId)}
            </Link>
          )}
          {prep.format.checklist && (
            <div className="mt-1">
              <p className="text-[13px] font-medium">{prep.format.checklist.title} · outside the app</p>
              <ul className="ml-4 list-disc text-[13px] text-ink-2">
                {prep.format.checklist.items.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {prep.ai && (
        <div data-testid="prep-ai">
          <p className="label">3 · AI project ramp: {prep.ai.title}</p>
          <p className="text-[13px] text-ink-2">
            {prep.ai.lessonId && LESSON_BY_ID[prep.ai.lessonId] && (
              <Link className="underline underline-offset-2" href={`/learn/${prep.ai.lessonId}`}>
                {LESSON_BY_ID[prep.ai.lessonId].title}
              </Link>
            )}
            {prep.ai.labId && LAB_BY_ID[prep.ai.labId] && (
              <>
                {' · '}
                <Link className="underline underline-offset-2" href={`/lab/${prep.ai.labId}`}>
                  {LAB_BY_ID[prep.ai.labId].title}
                </Link>
              </>
            )}
            {prep.ai.outside && ' · needs a real model call: build it outside the app with the same scaffold.'}
          </p>
        </div>
      )}
      {prep.story && <StoryCard key={prep.story.id} prompt={prep.story} label="4" />}
      {prep.design && prep.design.lessonId && LESSON_BY_ID[prep.design.lessonId] && (
        <p className="text-[13px] text-ink-2" data-testid="prep-design">
          5 · System design, light:{' '}
          <Link className="underline underline-offset-2" href={`/learn/${prep.design.lessonId}`}>
            {LESSON_BY_ID[prep.design.lessonId].title}
          </Link>
        </p>
      )}
      {prep.review.length > 0 && (
        <p className="text-[13px] text-ink-2" data-testid="prep-review">
          6 · Review: {prep.review.map((r) => title(r.exerciseId)).join(' · ')}
        </p>
      )}
      {job && (
        <div className="border-t border-line pt-2.5" data-testid="job-search" data-stage={job.key}>
          <p className="text-[13.5px] font-semibold">{job.title} · outside the app</p>
          <ul className="ml-4 list-disc text-[13px] text-ink-2">
            {job.items.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
