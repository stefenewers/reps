'use client'

import { useState } from 'react'
import type { Exercise } from '@/lib/types'
import type { useReps } from '@/components/reps-provider'

export interface PlanRecord {
  approach: string
  time: string
  space: string
  at: string
}

export const planKey = (exerciseId: string, date: string) => `plan:${exerciseId}:${date}`

/**
 * Thinking aloud, practised: before coding a timed problem, write the approach and its time and space as you would
 * say them to an interviewer. Saved under plan:<id>:<date>; once the rep passes, it sits next to the reference.
 */
export default function PlanFirst({ ex, passed, repo, today }: { ex: Exercise; passed: boolean; repo: ReturnType<typeof useReps>['repo']; today: string }) {
  const key = planKey(ex.id, today)
  const saved = repo.state<PlanRecord>(key)
  const [approach, setApproach] = useState(saved?.approach ?? '')
  const [time, setTime] = useState(saved?.time ?? '')
  const [space, setSpace] = useState(saved?.space ?? '')
  if (saved && !passed)
    return (
      <p className="mb-2 text-[13px] text-ink-2" data-testid="plan-first-saved">
        Your plan: {saved.approach} · time {saved.time} · space {saved.space}. Now code it.
      </p>
    )
  if (saved && passed)
    return (
      <div className="mb-2 rounded-xl bg-surface px-3 py-2 text-[13px]" data-testid="plan-first-compare">
        <p className="font-medium">Your plan vs the reference</p>
        <p className="text-ink-2">You said: time {saved.time} · space {saved.space}. {saved.approach}</p>
        {ex.complexity && <p className="mono text-muted">Reference: time {ex.complexity.time} · space {ex.complexity.space}</p>}
        <p className="text-muted">Did the code follow the plan? If you changed approach midway, that is the part to say out loud sooner next time.</p>
      </div>
    )
  return (
    <div className="mb-2 flex flex-col gap-1.5 rounded-xl bg-surface px-3 py-2" data-testid="plan-first">
      <p className="text-[13px] font-medium">Before you type: your plan, as you would say it to an interviewer</p>
      <textarea className="input min-h-[56px] !text-[13.5px]" placeholder="Approach in two sentences: the idea, the data structure, why it works." value={approach} onChange={(e) => setApproach(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <input className="input mono !w-auto flex-1 !text-[13px]" placeholder="time O(?)" value={time} onChange={(e) => setTime(e.target.value)} />
        <input className="input mono !w-auto flex-1 !text-[13px]" placeholder="space O(?)" value={space} onChange={(e) => setSpace(e.target.value)} />
        <button type="button" className="btn" disabled={approach.trim().length < 10 || !time.trim() || !space.trim()} onClick={() => void repo.setState(key, { approach: approach.trim(), time: time.trim(), space: space.trim(), at: new Date().toISOString() })}>
          Save the plan
        </button>
      </div>
    </div>
  )
}
