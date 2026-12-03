'use client'

import Link from 'next/link'
import { useReps } from '@/components/reps-provider'
import { COURSE_START } from '@/data/course/calendar'
import { firstTaught } from '@/lib/course/applied-audit'
import { parseLocal } from '@/lib/dates'
import { PREP_START_LABEL, SPRINT_START, CAREER_FROM } from '@/data/course/sprint'
import { planPlace } from '@/lib/course/library'

const DAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

/**
 * Where a lesson sits in the course, so browsing ahead is never confused with today's assigned work.
 * Reading early is allowed: nothing here is counted, and Today still assigns it on its day.
 */
export default function ScheduleNote({ lessonId, week }: { lessonId: string; week?: number }) {
  const { today } = useReps()
  // From the Sprint, say where the lesson sits in the plan now (dates come from progress, not the old schedule).
  if (today >= SPRINT_START) {
    const place = planPlace(lessonId, 'lesson')
    if (!place || place.tone === 'week') return null
    return (
      <p className="mb-8 rounded-xl bg-surface px-4 py-3 text-[13.5px] text-ink-2" data-testid="schedule-note">
        <b className="font-semibold text-ink">{place.tone === 'bigtech' ? 'Optional.' : 'Browsing ahead.'}</b>{' '}
        {place.tone === 'sprint'
          ? `This lesson belongs to ${place.label} of the must-know list; Today brings it in when that unit starts.`
          : today >= CAREER_FROM
            ? 'This lesson is in the SWE lane (secondary to product and support); Today brings it in when its unit comes up. Progress on it counts.'
            : place.tone === 'prep'
              ? `This lesson is taught in Prep, from ${PREP_START_LABEL}.`
              : 'This lesson is in the big-tech level-up: small doses from Dec 18, full days Jan 19–Feb 27. Progress on it before then counts.'}{' '}
        Reading it now is fine. It is not counted, and{' '}
        <Link href="/" className="font-medium underline underline-offset-2">
          Today
        </Link>{' '}
        still decides what to train.
      </p>
    )
  }
  const first = firstTaught(lessonId)
  if (!first || !week) return null
  const now = today < COURSE_START ? COURSE_START : today
  if (first <= now) return null
  return (
    <p className="mb-8 rounded-xl bg-surface px-4 py-3 text-[13.5px] text-ink-2" data-testid="schedule-note">
      <b className="font-semibold text-ink">Browsing ahead.</b> This lesson is taught in Week {week}; it appears on Today from{' '}
      {DAY.format(parseLocal(first))}. Reading it now is fine. It is not counted, and{' '}
      <Link href="/" className="font-medium underline underline-offset-2">
        Today
      </Link>{' '}
      still decides what to train.
    </p>
  )
}
