'use client'

import Link from 'next/link'
import { useState } from 'react'
import StoryCard from '@/components/course/story-card'
import { useReps } from '@/components/reps-provider'
import { ASSESSMENTS } from '@/data/assessments'
import { JOB_TARGETS, jobSearchOn } from '@/data/course/job-search'
import { EXERCISE_BY_ID } from '@/data/curriculum'
import { INTERVIEW_KEY, sweMinutes, type CareerDay, type InterviewSetting } from '@/lib/applied/plan'
import { shortDate } from '@/lib/dates'

const KIND: Record<string, string> = { lesson: 'Learn', reps: 'Practice', case: 'Case', retest: 'Retest', worked: 'Worked interview', mock: 'Timed mock', interview: 'Interview prep' }

/** Today from Dec 3: the applied (primary) block first, the SWE lane compact, then the story and the job search. */
export default function CareerPanel({ day }: { day: CareerDay }) {
  const { repo, today } = useReps()
  const setting = repo.state<InterviewSetting>(INTERVIEW_KEY) ?? {}
  const [editing, setEditing] = useState(!setting.date && today <= '2026-12-12')
  const [date, setDate] = useState(setting.date ?? '')
  const [company, setCompany] = useState(setting.company ?? 'Junction')
  const job = jobSearchOn(today)
  const left = day.applied.filter((t) => !t.done)
  const title = (id: string) => EXERCISE_BY_ID[id]?.title ?? id
  const hours = Math.round(day.minutes / 6) / 10

  return (
    <section className="mt-5 flex flex-col gap-4 rounded-2xl bg-surface px-4 py-3.5" data-testid="career-panel" data-light={day.light || undefined}>
      <div>
        <p className="text-[14.5px] font-semibold">
          {day.interview ? (day.interview.today ? `Interview day${day.interview.company ? `: ${day.interview.company}` : ''}` : `Interview tomorrow${day.interview.company ? `: ${day.interview.company}` : ''}`) : day.period.label}
        </p>
        <p className="num text-[12.5px] text-muted">
          About {hours} h today{day.light ? ' (a light day)' : ''}. Goal: a signed offer by Feb 28. Primary: product and support engineering; secondary: SWE.
        </p>
      </div>

      {editing ? (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl bg-bg px-3 py-2"
          onSubmit={(e) => {
            e.preventDefault()
            void repo.setState(INTERVIEW_KEY, { date: date || undefined, company: company || undefined })
            setEditing(false)
          }}
          data-testid="interview-date-form"
        >
          <label className="flex flex-col text-[12.5px] font-medium">
            Next interview date
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="flex flex-col text-[12.5px] font-medium">
            Company
            <input className="input" value={company} onChange={(e) => setCompany(e.target.value)} />
          </label>
          <button type="submit" className="btn">
            Save
          </button>
          <p className="w-full text-[12px] text-muted">The day before and the day itself switch to rehearsal: no new material.</p>
        </form>
      ) : (
        <p className="text-[12.5px] text-muted">
          {setting.date ? `Next interview: ${setting.company ?? ''} ${shortDate(setting.date)}. ` : 'No interview date set. '}
          <button type="button" className="underline" onClick={() => setEditing(true)}>
            {setting.date ? 'Change' : 'Set it'}
          </button>
        </p>
      )}

      <div data-testid="career-applied">
        <p className="label">1 · Primary: product and support engineering{left.length ? '' : ' · done for today'}</p>
        <ol className="mt-1 flex flex-col gap-1.5">
          {day.applied.map((t) => (
            <li key={t.key} className="flex flex-col">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className={`text-[12px] font-semibold uppercase tracking-wide ${t.done ? 'text-pass' : 'text-muted'}`}>{t.done ? 'Done' : KIND[t.kind]}</span>
                <Link className={`text-[14px] font-medium underline underline-offset-2 ${t.done ? 'opacity-60' : ''}`} href={t.href}>
                  {t.title}
                </Link>
                <span className="num text-[12px] text-muted">~{t.minutes} min</span>
              </span>
              <span className="text-[12.5px] text-ink-2">{t.why}</span>
            </li>
          ))}
          {!day.applied.length && <li className="text-[13px] text-muted">Nothing new in the pathway today: review a past case cold from the interview library.</li>}
        </ol>
        <p className="mt-1 text-[12px] text-muted">Optional: work today&apos;s case aloud with a mentor; it is not required.</p>
      </div>

      {(day.swe || day.timed.length > 0 || day.oa) && (
        <details className="border-t border-line pt-2.5" data-testid="career-swe">
          <summary className="cursor-pointer text-[13.5px] font-semibold">
            2 · Secondary: SWE lane · {(day.swe?.target ?? 0) + day.timed.length} reps{day.timed.length ? `, incl. ${day.timed.length} timed` : ''} (~{Math.round((sweMinutes(day.swe) + day.timed.length * 30) / 5) * 5} min)
          </summary>
          <div className="mt-1 flex flex-col gap-1 text-[13px]">
            {day.swe && day.swe.review.length > 0 && <p>Review: {day.swe.review.map((r) => title(r.exerciseId)).join(' · ')}</p>}
            {day.swe && day.swe.newReps.length > 0 && (
              <p>
                Next: {day.swe.newReps.map((r) => title(r.exerciseId)).join(' · ')}
                {day.swe.theme ? <span className="text-muted"> ({day.swe.theme.replace(/^SWE lane: /, '')})</span> : null}
              </p>
            )}
            {day.swe && day.swe.gates.length > 0 && <p>Checkpoint today (cold): {day.swe.gates.map((g) => g.gateId).join(' · ')}</p>}
            {day.timed.map((id, i) => (
              <Link key={id} className="underline" href={`/rep/${id}?plan=1&mode=interview`}>
                Timed problem {i + 1} (30 min, unlabeled)
              </Link>
            ))}
            {day.oa && (
              <Link className="underline" href={`/assessment/${day.oa.format}`}>
                Optional: {ASSESSMENTS[day.oa.format].title} online assessment
              </Link>
            )}
            <p className="text-muted">The Start button runs these after today&apos;s applied practice reps.</p>
          </div>
        </details>
      )}

      <div className="border-t border-line pt-2.5">
        <StoryCard key={day.story.id} prompt={day.story} label="3 · Story of the day" />
      </div>

      {job && (
        <details className="border-t border-line pt-2.5" data-testid="job-search" data-stage={job.key} open={today <= '2026-12-06'}>
          <summary className="cursor-pointer text-[13.5px] font-semibold">4 · {job.title} · ~{day.period.search} min, outside the app</summary>
          <ul className="ml-4 mt-1 list-disc text-[13px] text-ink-2">
            {job.items.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          <p className="mt-1 text-[12.5px] text-muted">
            Search: {JOB_TARGETS.primary.slice(0, 5).join(', ')}; SWE: {JOB_TARGETS.secondary.join(', ')}. Split {JOB_TARGETS.split}
          </p>
          <p className="text-[12.5px] text-muted">Filters: {JOB_TARGETS.filters}</p>
        </details>
      )}
    </section>
  )
}
