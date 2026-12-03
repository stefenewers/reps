'use client'

import Link from 'next/link'
import { useReps } from '@/components/reps-provider'
import { appliedReadiness, milestoneStatus } from '@/lib/applied/readiness'
import { shortDate } from '@/lib/dates'

/** Readiness for the primary lane: the three milestones and the evidence behind each (no percentages). */
export default function AppliedReadinessCard({ compact = false }: { compact?: boolean }) {
  const { attempts, repo, version, today } = useReps()
  void version
  const units = appliedReadiness(attempts, (k) => repo.state(k))
  const milestones = milestoneStatus(units)
  const next = milestones.find((m) => !m.met && m.date >= today) ?? milestones.find((m) => !m.met)
  return (
    <section className="rounded-2xl bg-surface px-5 py-4" data-testid="applied-readiness" aria-labelledby="applied-ready-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="applied-ready-h" className="text-[16px] font-semibold">
          Readiness: product and support engineering
        </h2>
        <Link className="text-[13px] font-medium underline underline-offset-2" href="/interview">
          Case library and mocks
        </Link>
      </div>
      {next && (
        <p className="mt-1 text-[13.5px] text-ink-2">
          Next milestone {shortDate(next.date)}: {next.title}.
        </p>
      )}
      <ul className={`mt-2 grid gap-1 text-[13px] ${compact ? '' : 'md:grid-cols-2'}`}>
        {(compact ? units.filter((u) => next?.units.some((x) => x.unitId === u.unitId)) : units).map((u) => (
          <li key={u.unitId}>
            <b>
              {u.code} {u.title}
            </b>
            : {u.level}
            <span className="text-muted">
              {' '}
              · lessons {u.lessons.done}/{u.lessons.total} · reps {u.reps.done}/{u.reps.total}
              {u.cases.total ? ` · cases passed cold ${u.cases.independent}/${u.cases.total}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
