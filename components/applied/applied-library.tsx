'use client'

import Link from 'next/link'
import { useReps } from '@/components/reps-provider'
import { APPLIED_UNITS, CASES, MOCKS, WORKED_CASES } from '@/data/applied'
import type { CaseKind, CaseState } from '@/data/applied/types'
import { appliedReadiness, milestoneStatus } from '@/lib/applied/readiness'
import { caseKey, caseStatus, mockKey } from '@/lib/applied/score'
import { shortDate } from '@/lib/dates'

const KIND_LABEL: Record<CaseKind, string> = { api: 'API troubleshooting', sql: 'SQL investigation', codebase: 'Unfamiliar codebase', ticket: 'Support tickets', product: 'Product comprehension', build: 'Progressive builds' }

/** The applied interview library (Interview page): worked interviews, cold cases by format, timed mocks, readiness. */
export default function AppliedLibrary() {
  const { repo, attempts, version } = useReps()
  void version
  const state = (k: string) => repo.state(k)
  const units = appliedReadiness(attempts, state)
  const milestones = milestoneStatus(units)
  const st = (id: string) => caseStatus(repo.state<CaseState>(caseKey(id)))

  return (
    <section className="mx-auto w-full max-w-[1180px] px-5 py-8 sm:px-8" data-testid="applied-library" aria-labelledby="applied-h">
      <h2 id="applied-h" className="section-title">
        Product and support engineering
      </h2>
      <p className="mt-1 max-w-[760px] text-[13.5px] text-muted">
        Synthetic cases in the formats these interviews use: a broken API request, a ticket with logs, a small unfamiliar codebase, a data question, a product walk-through. Work them cold for independent evidence; worked interviews show the
        thinking out loud. Nothing here is a real company&apos;s interview question.
      </p>

      <div className="mt-5 grid gap-3 md:grid-cols-3" data-testid="applied-milestones">
        {milestones.map((m) => (
          <div key={m.date} className="rounded-2xl bg-surface px-4 py-3">
            <p className="label">
              {shortDate(m.date)} · {m.met ? 'evidence in place' : 'not yet'}
            </p>
            <p className="text-[14px] font-semibold">{m.title}</p>
            <ul className="mt-1 text-[12.5px] text-ink-2">
              {m.units.map((u) => (
                <li key={u.unitId}>
                  {u.code} {u.title}: {u.level}
                  {u.missing.length ? <span className="text-muted"> · missing {u.missing.join(', ')}</span> : null}
                  {u.repair.length ? (
                    <>
                      {' '}
                      · repair:{' '}
                      {u.repair.map((r, i) => (
                        <span key={r.id}>
                          {i ? ', ' : ''}
                          <Link className="underline" href={`/learn/${r.id}`}>
                            {r.title}
                          </Link>
                        </span>
                      ))}
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {WORKED_CASES.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[15px] font-semibold">Worked interviews (read aloud first)</h3>
          <ul className="mt-1 flex flex-col gap-1">
            {WORKED_CASES.map((c) => (
              <li key={c.id}>
                <Link className="text-[14px] underline underline-offset-2" href={`/case/${c.id}`}>
                  {c.code} · {c.title}
                </Link>
                {st(c.id).tried ? <span className="text-[12.5px] text-muted"> · read</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {MOCKS.length > 0 && (
        <div className="mt-6" data-testid="applied-mocks">
          <h3 className="text-[15px] font-semibold">Timed mocks (cold, one clock)</h3>
          <ul className="mt-1 flex flex-col gap-1">
            {MOCKS.map((m) => {
              const s = repo.state<{ completedOn?: string; results?: { passed: boolean }[] }>(mockKey(m.id))
              return (
                <li key={m.id}>
                  <Link className="text-[14px] underline underline-offset-2" href={`/case-mock/${m.id}`}>
                    {m.title}
                  </Link>{' '}
                  <span className="num text-[12.5px] text-muted">
                    {m.minutes} min · {m.caseIds.length} cases{s?.completedOn ? ` · done ${shortDate(s.completedOn)}: ${(s.results ?? []).filter((r) => r.passed).length}/${s.results?.length ?? 0} passed` : ''}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {(Object.keys(KIND_LABEL) as CaseKind[]).map((k) => {
          const list = CASES.filter((c) => c.kind === k && !c.worked)
          if (!list.length) return null
          return (
            <div key={k}>
              <h3 className="text-[15px] font-semibold">{KIND_LABEL[k]}</h3>
              <ul className="mt-1 flex flex-col gap-0.5">
                {list.map((c) => {
                  const s = st(c.id)
                  return (
                    <li key={c.id} className="text-[13.5px]">
                      <Link className="underline underline-offset-2" href={`/case/${c.id}`}>
                        {c.code} · {c.title}
                      </Link>{' '}
                      <span className="num text-[12px] text-muted">
                        {c.minutes} min{s.independentPass ? ' · passed cold' : s.passed ? ' · passed (assisted)' : s.tried ? ` · tried, best ${s.best}` : ''}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>

      <div className="mt-6" data-testid="applied-units">
        <h3 className="text-[15px] font-semibold">The pathway</h3>
        <ul className="mt-1 grid gap-1 text-[13px] md:grid-cols-2">
          {units.map((u) => (
            <li key={u.unitId}>
              <b>
                {u.code} {u.title}
              </b>
              : {u.level} · lessons {u.lessons.done}/{u.lessons.total} · reps {u.reps.done}/{u.reps.total} · cases passed cold {u.cases.independent}/{u.cases.total}
              {APPLIED_UNITS.find((x) => x.id === u.unitId)?.lessonIds[0] ? (
                <>
                  {' '}
                  ·{' '}
                  <Link className="underline" href={`/learn/${APPLIED_UNITS.find((x) => x.id === u.unitId)!.lessonIds[0]}`}>
                    start
                  </Link>
                </>
              ) : null}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[12.5px] text-muted">
          A real localhost lab (FastAPI, SQLite, a browser fetch, pytest) lives in the repository at <code>labs/parcel-api/</code>: follow its README on your machine.
        </p>
      </div>
    </section>
  )
}
