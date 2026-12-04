'use client'

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { useEffect, useState } from 'react'
import CaseWorkspace from '@/components/applied/case-workspace'
import { useReps } from '@/components/reps-provider'
import { CASE_BY_ID, MOCK_BY_ID } from '@/data/applied'
import { mockKey } from '@/lib/applied/score'

export interface MockState {
  startedAt?: string
  elapsedSec?: number
  index?: number
  results?: { caseId: string; passed: boolean }[]
  completedOn?: string
}

/** A timed mixed mock: its cases worked cold, in order, under one clock. Saved as `mock:<id>`. */
export default function CaseMock({ mockId }: { mockId: string }) {
  const { repo, today } = useReps()
  const mock = MOCK_BY_ID[mockId]
  const key = mockKey(mockId)
  const saved = repo.state<MockState>(key) ?? {}
  const [started, setStarted] = useState(Boolean(saved.startedAt) && !saved.completedOn)
  const [elapsed, setElapsed] = useState(saved.completedOn ? 0 : (saved.elapsedSec ?? 0))
  const [index, setIndex] = useState(saved.completedOn ? 0 : (saved.index ?? 0))
  const [results, setResults] = useState(saved.completedOn ? [] : (saved.results ?? []))
  useEffect(() => {
    if (!started || !mock || index >= mock.caseIds.length) return
    const t = setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [started, index, mock])
  useEffect(() => {
    if (!started) return
    void repo.setState(key, { ...(repo.state<MockState>(key) ?? {}), startedAt: saved.startedAt ?? new Date().toISOString(), elapsedSec: elapsed, index, results }, { flushDelayMs: 2000 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, index, results, Math.floor(elapsed / 15)])

  const finished = Boolean(mock) && index >= (mock?.caseIds.length ?? 0) && started
  useEffect(() => {
    if (finished) void repo.setState(key, { completedOn: today, elapsedSec: elapsed, results })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished])

  if (!mock) notFound()
  const done = index >= mock.caseIds.length
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

  if (!started)
    return (
      <section className="mx-auto max-w-[760px] rounded-2xl bg-surface px-5 py-5" data-testid="case-mock-start">
        <p className="label">Timed mock · {mock.minutes} min · cold: no hints, no solutions until the end</p>
        <h1 className="mt-1 text-[22px] font-semibold">{mock.title}</h1>
        <p className="mt-2 text-[14px] text-ink-2">{mock.format}</p>
        <ol className="ml-5 mt-2 list-decimal text-[14px]">
          {mock.caseIds.map((id) => (
            <li key={id}>
              {CASE_BY_ID[id]?.code} · {CASE_BY_ID[id]?.kind} · about {CASE_BY_ID[id]?.minutes} min
            </li>
          ))}
        </ol>
        {saved.completedOn && <p className="mt-2 text-[13px] text-muted">Last done {saved.completedOn}: {(saved.results ?? []).filter((r) => r.passed).length} of {saved.results?.length} passed.</p>}
        <button type="button" className="btn btn-accent mt-4" onClick={() => setStarted(true)}>
          Start the mock
        </button>
      </section>
    )

  if (done) {
    return (
      <section className="mx-auto max-w-[760px] rounded-2xl bg-surface px-5 py-5" data-testid="case-mock-done">
        <h1 className="text-[20px] font-semibold">Mock done in {fmt(elapsed)} (limit {mock.minutes}:00)</h1>
        <p className="mt-1 text-[14px]">
          {results.filter((r) => r.passed).length} of {results.length} cases passed.
        </p>
        <ul className="ml-5 list-disc text-[14px]">
          {results.map((r) => (
            <li key={r.caseId}>
              <Link className="underline" href={`/case/${r.caseId}`}>
                {CASE_BY_ID[r.caseId]?.code} · {CASE_BY_ID[r.caseId]?.title}
              </Link>{' '}
              {r.passed ? '· passed' : '· not passed: open it for the reference answer and repair'}
            </li>
          ))}
        </ul>
      </section>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="num sticky top-14 lg:top-0 z-10 -mx-2 bg-canvas/95 px-2 py-2 text-[14px] font-semibold backdrop-blur-sm" data-testid="case-mock-clock">
        {mock.title} · case {index + 1} of {mock.caseIds.length} · {fmt(elapsed)} / {mock.minutes}:00
      </p>
      <CaseWorkspace
        key={mock.caseIds[index]}
        caseId={mock.caseIds[index]}
        forceMode="independent"
        onSaved={(passed) => {
          setResults((rs) => [...rs, { caseId: mock.caseIds[index], passed }])
          setTimeout(() => setIndex((i) => i + 1), 1500)
        }}
      />
    </div>
  )
}
