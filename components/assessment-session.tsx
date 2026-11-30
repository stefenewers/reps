'use client'

import { useMemo } from 'react'
import { MockRunner } from '@/components/mock-session'
import { useReps } from '@/components/reps-provider'
import { useSolveLog } from '@/components/use-solve-log'
import { ASSESSMENTS, type AssessmentFormat } from '@/data/assessments'
import { SECTION_BY_ID } from '@/data/course'
import { LABS } from '@/data/course/lessons'
import { EXERCISE_BY_ID } from '@/data/curriculum'
import { assessmentFor, assessmentScores, sqlForAssessment } from '@/lib/course/assessment'
import { labKey, type LabState } from '@/lib/course/labs'

/** An online-assessment simulation: today's set from ready units, in the mock room, logged under `assessment:`. Never gated. */
export default function AssessmentSession({ format }: { format: string }) {
  const { attempts, mastery, repo, today, version } = useReps()
  const { entries } = useSolveLog()
  const spec = ASSESSMENTS[format as AssessmentFormat]
  const run = useMemo(() => {
    void version
    if (!spec) return undefined
    const input = { attempts, entries, mastery, labStates: Object.fromEntries(LABS.map((l) => [l.id, repo.state<LabState>(labKey(l.id))])), exercises: EXERCISE_BY_ID, sections: SECTION_BY_ID }
    const a = assessmentFor(spec.format, today, input, sqlForAssessment(today, input))
    const last = assessmentScores(repo.engine.all('study_state')).find((s) => s.format === spec.format)
    const note = [spec.note, spec.outside, last ? `Last ${spec.title}: ${last.passed}/${last.total} problems, ${last.tests}/${last.testsTotal} tests (${last.date}).` : ''].filter(Boolean).join(' ')
    return { id: a.id, title: spec.title, minutes: spec.minutes, exerciseIds: a.exerciseIds, note }
  }, [spec, attempts, entries, mastery, repo, today, version])
  if (!spec || !run) return <main className="mx-auto max-w-[720px] flex-1 px-5 py-16 text-muted">Unknown assessment.</main>
  if (!run.exerciseIds.length) return <main className="mx-auto max-w-[720px] flex-1 px-5 py-16 text-muted">No ready unit has an assessment problem yet.</main>
  return <MockRunner key={run.exerciseIds.join(',')} mock={run} options={{ prefix: 'assessment', label: 'Online assessment', back: { href: '/', text: '← Today' } }} />
}
