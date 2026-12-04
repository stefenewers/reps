'use client'

import Link from 'next/link'
import { IconCheck } from '@/components/icons'
import { useReps } from '@/components/reps-provider'
import { CASES, MOCKS, WORKED_CASES } from '@/data/applied'
import type { CaseKind, CaseState } from '@/data/applied/types'
import { appliedReadiness, milestoneStatus } from '@/lib/applied/readiness'
import { caseKey, caseStatus, mockKey } from '@/lib/applied/score'
import { shortDate } from '@/lib/dates'
import { LIVE_BUGS } from '@/data/live'
import { liveKey, type LiveState } from '@/lib/live/score'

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
    <section className="deck mb-10 p-5 sm:p-7" data-testid="applied-library" aria-labelledby="applied-h">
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

      <div id="live" className="mt-6 scroll-mt-20 rounded-2xl bg-surface px-5 py-4 lg:scroll-mt-6" data-testid="live-library">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[15px] font-semibold">Live debugging on your laptop</h3>
          <Link href="/guide#live" className="text-[12.5px] text-muted underline underline-offset-2 hover:text-ink">
            How a session works
          </Link>
        </div>
        <p className="mt-1 max-w-[720px] text-[13px] text-muted">
          The most common technical round: a running service in <code>labs/</code>, your editor and terminal, a ticket and 35 to 60 minutes. Today schedules them in order; open any one here.
        </p>
        {[...new Set(LIVE_BUGS.map((b) => b.lab.dir))].map((dir, k) => {
          const bugs = LIVE_BUGS.filter((b) => b.lab.dir === dir)
          const passed = bugs.filter((b) => (repo.state<LiveState>(liveKey(b.id))?.attempts ?? []).some((a) => a.passed)).length
          return (
            <details key={dir} className="group mt-3 rounded-xl bg-bg shadow-[0_0_0_1px_var(--line)]" open={k === 0}>
              <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5">
                <span className="text-muted transition-transform group-open:rotate-90">›</span>
                <span className="text-[14px] font-semibold">{bugs[0].lab.name}</span>
                <code className="text-[12px] text-muted">labs/{dir}</code>
                <span className="num ml-auto text-[12px] text-muted">
                  {passed}/{bugs.length} passed
                </span>
              </summary>
              <ul className="grid grid-cols-1 gap-x-4 border-t border-line px-1.5 py-1.5 md:grid-cols-2">
                {bugs.map((b) => {
                  const done = repo.state<LiveState>(liveKey(b.id))?.attempts ?? []
                  const best = done.reduce((n, a) => Math.max(n, a.score), 0)
                  const ok = done.some((a) => a.passed)
                  return (
                    <li key={b.id} className="min-w-0">
                      <Link href={`/live/${b.id}`} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13.5px] hover:bg-surface">
                        <span className={`num flex h-6 min-w-8 items-center justify-center rounded-md px-1 text-[11.5px] font-semibold ${ok ? 'bg-pass-soft text-green-ink' : 'bg-surface-2 text-ink-2'}`}>{ok ? <IconCheck size={12} /> : b.id}</span>
                        <span className="min-w-0 flex-1 truncate">{b.title}</span>
                        <span className="num shrink-0 text-[11.5px] text-muted">{done.length ? `best ${best}` : b.tutorial ? 'start here' : `${b.minutes}m`}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </details>
          )
        })}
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

      <p className="mt-6 text-[12.5px] text-muted" data-testid="applied-units">
        The lessons and practice for each unit are in{' '}
        <Link className="underline" href="/learn#applied-pathway">
          Learn
        </Link>
        . A real localhost lab (FastAPI, SQLite, a browser fetch, pytest) lives in the repository at <code>labs/parcel-api/</code>: follow its README on your machine.
      </p>
    </section>
  )
}
