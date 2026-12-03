'use client'

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { useEffect, useState } from 'react'
import CodeEditor from '@/components/code-editor'
import Markdown from '@/components/markdown'
import { useReps } from '@/components/reps-provider'
import { BUILD_BY_ID } from '@/data/builds'
import { BUILD_HELPER, LEVEL_WEIGHTS, type ProgressiveBuild } from '@/data/builds/types'
import { buildKey, scoreBuild, unlocksNext, type BuildAttempt, type BuildState } from '@/lib/builds/score'
import { getRunner, type TestResult } from '@/lib/python/runner'

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function BuildSession({ id }: { id: string }) {
  const build = BUILD_BY_ID[id]
  if (!build) notFound()
  return <Session key={id} build={build} />
}

function Session({ build }: { build: ProgressiveBuild }) {
  const { repo, today, version } = useReps()
  void version
  const key = buildKey(build.id)
  const saved = repo.state<BuildState>(key) ?? {}
  const attempts = saved.attempts ?? []
  const [draft, setDraft] = useState(saved.draft ?? {})
  const [level, setLevel] = useState(Math.max(0, (saved.draft?.unlocked ?? 1) - 1))
  const [results, setResults] = useState<TestResult[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [final, setFinal] = useState<BuildAttempt | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const unlocked = draft.unlocked ?? 1
  const code = draft.code ?? build.starterCode
  const started = Boolean(draft.startedAt)
  const elapsed = started ? Math.max(0, Math.floor((now - Date.parse(draft.startedAt!)) / 1000)) : 0
  const limit = build.minutes * 60

  useEffect(() => {
    if (!started || final) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [started, final])

  const save = (next: BuildState['draft']) => {
    setDraft(next ?? {})
    void repo.setState(key, { ...(repo.state<BuildState>(key) ?? {}), draft: next }, { flushDelayMs: 1500 })
  }

  const run = async (levels: number[]) => {
    setBusy(true)
    setError('')
    try {
      const out: TestResult[][] = []
      for (const i of levels) {
        const r = await getRunner().run(code + '\n' + BUILD_HELPER, build.levels[i].tests, 10_000)
        if (r.infraError || (r.error && !r.tests.length)) {
          setError(r.infraError ?? r.error ?? 'The code did not run.')
          return null
        }
        out.push(r.tests)
      }
      return out
    } finally {
      setBusy(false)
    }
  }

  const runLevel = async () => {
    const out = await run([level])
    if (!out) return
    setResults(out[0])
    if (level === unlocked - 1 && unlocked < 4 && unlocksNext(out[0])) {
      save({ ...draft, code, unlocked: unlocked + 1 })
      setLevel(unlocked)
      setResults(null)
    }
  }

  const submit = async () => {
    const out = await run(Array.from({ length: unlocked }, (_, i) => i))
    if (!out) return
    const fractions = [0, 1, 2, 3].map((i) => (out[i] ? out[i].filter((t) => t.passed).length / Math.max(1, out[i].length) : 0))
    const { score, levelsPassed } = scoreBuild(fractions)
    const attempt: BuildAttempt = { date: today, minutes: Math.max(1, Math.round(elapsed / 60)), levels: fractions, score, levelsPassed }
    setFinal(attempt)
    void repo.setState(key, { attempts: [...attempts, attempt], draft: undefined })
  }

  if (!started) {
    return (
      <section className="mx-auto flex max-w-[760px] flex-col gap-4" data-testid="build-start">
        <p className="label">SWE · four-level build · {build.minutes} minutes</p>
        <h1 className="font-display text-[30px] font-semibold tracking-tight">{build.title}</h1>
        <Markdown text={build.intro} className="text-[14.5px]" />
        <ul className="ml-4 list-disc text-[14px] text-ink-2">
          <li>Four levels, one at a time. The next level opens when every visible test of the current one passes.</li>
          <li>Partial credit for every test that passes; later levels count more. Most people do not finish level 4: bank the early levels cleanly.</li>
          <li>Keep earlier levels working: later tests re-check them.</li>
        </ul>
        {attempts.length > 0 && <p className="text-[13px] text-muted">Before: {attempts.map((a) => `${a.date} ${a.score}/100 (${a.levelsPassed} levels)`).join(' · ')}</p>}
        <button type="button" className="btn btn-accent self-start" data-testid="build-begin" onClick={() => save({ code: build.starterCode, startedAt: new Date().toISOString(), unlocked: 1 })}>
          Start the clock
        </button>
      </section>
    )
  }

  if (final) {
    return (
      <section className="mx-auto flex max-w-[760px] flex-col gap-4" data-testid="build-result">
        <p className="label">{build.title} · {final.minutes} min</p>
        <p className="font-display text-[28px] font-semibold" data-testid="build-score">
          {final.score} / 100 · {final.levelsPassed} of 4 levels complete
        </p>
        <ul className="flex flex-col gap-1 text-[14px]">
          {final.levels.map((f, i) => (
            <li key={i}>
              Level {i + 1} ({Math.round(LEVEL_WEIGHTS[i] * 100)}%): {i < unlocked ? `${Math.round(f * 100)}% of tests` : 'not reached'}
            </li>
          ))}
        </ul>
        <details className="rounded-2xl bg-surface px-4 py-3">
          <summary className="cursor-pointer text-[14px] font-semibold">A reference solution (compare structure, not style)</summary>
          <pre className="mono mt-2 overflow-x-auto text-[12.5px]">{build.solution}</pre>
        </details>
        <p className="text-[13.5px] text-ink-2">Before the next build: which level cost the most time, and would a different data structure in level 1 have made level 4 easier?</p>
        <Link href="/" className="btn self-start">
          Back to Today
        </Link>
      </section>
    )
  }

  const spec = build.levels[level]
  return (
    <div className="flex flex-col gap-4" data-testid="build-session">
      <div className="sticky top-0 z-10 -mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 bg-canvas/95 px-2 py-2 backdrop-blur-sm">
        <h1 className="min-w-0 text-[18px] font-semibold">{build.title}</h1>
        <span className={`num text-[14px] ${elapsed > limit ? 'text-repair' : ''}`} data-testid="build-clock">
          {fmt(elapsed)} / {build.minutes}:00
        </span>
        <div className="flex gap-1" role="tablist" aria-label="Levels">
          {build.levels.map((l, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === level} disabled={i >= unlocked} className={`chip !h-8 !px-3 ${i === level ? '!bg-ink !text-bg' : ''}`} onClick={() => (setLevel(i), setResults(null))}>
              {i < unlocked ? `Level ${i + 1}` : `🔒 ${i + 1}`}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-accent ml-auto" disabled={busy} onClick={submit} data-testid="build-submit">
          Submit
        </button>
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="min-w-0 rounded-2xl bg-surface px-4 py-3.5" data-testid="build-spec">
          <p className="label">
            Level {level + 1}: {spec.title}
          </p>
          <Markdown text={spec.spec} className="mt-1 text-[14px]" />
        </section>
        <div className="flex min-w-0 flex-col gap-3">
          <CodeEditor value={code} onChange={(v) => save({ ...draft, code: v })} ariaLabel={`${build.className} solution`} minHeight={360} onRun={runLevel} />
          <button type="button" className="btn self-start" disabled={busy} onClick={runLevel} data-testid="build-run">
            {busy ? 'Running…' : `Run level ${level + 1} tests`}
          </button>
          {error && (
            <pre className="mono overflow-x-auto rounded-lg bg-surface px-3 py-2 text-[12.5px] text-repair" role="alert">
              {error}
            </pre>
          )}
          {results && (
            <ul className="flex flex-col gap-1 text-[13px]" data-testid="build-results">
              {results.map((r, i) => (
                <li key={i} className={r.passed ? 'text-pass' : ''}>
                  {r.passed ? '✓' : '✗'} {r.hidden ? `Hidden test ${i + 1}` : <code className="break-all">{r.call ?? r.name}</code>}
                  {!r.passed && !r.hidden && (
                    <span className="block pl-4 text-ink-2">
                      expected <code className="break-all">{r.expected}</code>, got <code className="break-all">{r.error ?? r.actual}</code>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
