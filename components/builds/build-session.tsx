'use client'

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { useEffect, useState } from 'react'
import CodeEditor from '@/components/code-editor'
import { IconCheck, IconLock, IconPlay } from '@/components/icons'
import Markdown from '@/components/markdown'
import { useReps } from '@/components/reps-provider'
import { Clock, ConfirmButton, SessionBar, TestResults } from '@/components/session-ui'
import { BUILD_BY_ID } from '@/data/builds'
import { BUILD_HELPER, LEVEL_WEIGHTS, type ProgressiveBuild } from '@/data/builds/types'
import { buildKey, scoreBuild, unlocksNext, type BuildAttempt, type BuildState } from '@/lib/builds/score'
import { NEXT_ON_TODAY } from '@/lib/next-on-today'
import { getRunner, type TestResult } from '@/lib/python/runner'

/** "Level 2: withdrawals and top spenders" -> "Withdrawals and top spenders" */
const levelName = (title: string) => title.replace(/^Level \d+:\s*/i, '').replace(/^./, (c) => c.toUpperCase())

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
  const [opened, setOpened] = useState<number | null>(null)
  const [final, setFinal] = useState<BuildAttempt | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const unlocked = draft.unlocked ?? 1
  const code = draft.code ?? build.starterCode
  const started = Boolean(draft.startedAt)
  const elapsed = started ? Math.max(0, Math.floor((now - Date.parse(draft.startedAt!)) / 1000)) : 0

  useEffect(() => {
    if (!started || final) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [started, final])

  const save = (next: BuildState['draft']) => {
    setDraft(next ?? {})
    void repo.setState(key, { ...(repo.state<BuildState>(key) ?? {}), draft: next }, { flushDelayMs: 1500 })
  }
  const begin = () => {
    setFinal(null)
    setResults(null)
    setLevel(0)
    save({ code: build.starterCode, startedAt: new Date().toISOString(), unlocked: 1 })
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
    if (busy) return
    const out = await run([level])
    if (!out) return
    setResults(out[0])
    setOpened(null)
    if (level === unlocked - 1 && unlocked < 4 && unlocksNext(out[0])) {
      save({ ...draft, code, unlocked: unlocked + 1 })
      setLevel(unlocked)
      setResults(null)
      setOpened(unlocked)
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

  if (!started && !final) {
    const best = attempts.reduce((n, a) => Math.max(n, a.score), -1)
    return (
      <section className="mx-auto flex max-w-[760px] flex-col gap-5" data-testid="build-start">
        <div className="flex flex-col gap-3">
          <p className="label">SWE · four-level build · {build.minutes} minutes</p>
          <h1 className="font-display text-[30px] font-semibold leading-tight tracking-tight">{build.title}</h1>
          <Markdown text={build.intro} className="text-[14.5px]" />
        </div>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {LEVEL_WEIGHTS.map((w, i) => (
            <li key={i} className="rounded-xl bg-surface px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold">
                {i > 0 && <IconLock size={12} className="text-faint" />}Level {i + 1}
              </p>
              <p className="num text-[12.5px] text-muted">{Math.round(w * 100)}% of the score</p>
            </li>
          ))}
        </ol>
        <ul className="flex flex-col gap-1.5 text-[14px] text-ink-2">
          {[
            'One level at a time. Run its tests (⌘/Ctrl+Enter); when every visible test passes, the next level opens.',
            'Partial credit for every test that passes, later levels weigh more. Most people do not finish level 4: bank the early levels cleanly.',
            'Keep earlier levels working: Submit re-runs every level you opened. Submit ends the attempt.'
          ].map((t) => (
            <li key={t} className="flex gap-2">
              <IconCheck size={14} className="mt-1 shrink-0 text-pass" />
              {t}
            </li>
          ))}
        </ul>
        {attempts.length > 0 && (
          <p className="text-[13px] text-muted">
            Best {best}/100 · before: {attempts.map((a) => `${a.date} ${a.score} (${a.levelsPassed} levels)`).join(' · ')}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-accent btn-lg" data-testid="build-begin" onClick={begin}>
            Start the clock
          </button>
          <Link href="/guide#builds" className="btn btn-ghost">
            How builds work
          </Link>
        </div>
      </section>
    )
  }

  if (final) {
    return (
      <section className="mx-auto flex max-w-[760px] flex-col gap-5" data-testid="build-result">
        <div className={`rounded-2xl px-5 py-4 ${final.levelsPassed >= 2 ? 'tile-pass' : 'bg-surface'}`}>
          <p className="label">
            {build.title} · {final.minutes} min
          </p>
          <p className="font-display text-[28px] font-semibold" data-testid="build-score">
            {final.score} / 100 · {final.levelsPassed} of 4 levels complete
          </p>
          <ul className="mt-3 flex flex-col gap-2 text-[13.5px]">
            {final.levels.map((f, i) => (
              <li key={i} className="grid grid-cols-[88px_1fr_auto] items-center gap-3">
                <span className="font-medium">Level {i + 1}</span>
                <span className="h-2 overflow-hidden rounded-full bg-bg">
                  <span className={`block h-full rounded-full ${f === 1 ? 'bg-pass' : 'bg-accent'}`} style={{ width: `${Math.round(f * 100)}%` }} />
                </span>
                <span className="num w-[150px] text-right text-muted">
                  {i < unlocked || f > 0 ? `${Math.round(f * 100)}% of tests` : 'not reached'} · {Math.round(LEVEL_WEIGHTS[i] * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
        <details className="group rounded-2xl bg-surface px-4 py-3">
          <summary className="cursor-pointer list-none text-[14px] font-semibold">
            <span className="inline-block transition-transform group-open:rotate-90">›</span> A reference solution (compare structure, not style)
          </summary>
          <pre className="mono mt-3 overflow-x-auto rounded-xl bg-shell px-3 py-2.5 text-[12.5px] text-shell-ink">{build.solution}</pre>
        </details>
        <p className="rounded-xl bg-surface px-4 py-3 text-[13.5px] text-ink-2">
          <b className="text-ink">Before the next build:</b> which level cost the most time, and would a different data structure in level 1 have made level 4 easier?
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href={NEXT_ON_TODAY} className="btn btn-primary">
            Next on today&apos;s list
          </Link>
          <button type="button" className="btn" onClick={begin}>
            Try it again
          </button>
          <Link href="/interview#builds" className="btn btn-ghost">
            All builds
          </Link>
        </div>
      </section>
    )
  }

  const spec = build.levels[level]
  return (
    <div className="flex flex-col gap-4" data-testid="build-session">
      <SessionBar>
        <h1 className="min-w-0 text-[16px] font-semibold sm:text-[18px]">{build.title}</h1>
        <Clock elapsed={elapsed} minutes={build.minutes} testId="build-clock" />
        <div className="flex rounded-lg bg-surface-2 p-0.5" role="tablist" aria-label="Levels">
          {build.levels.map((_, i) => {
            const locked = i >= unlocked
            const passed = i < unlocked - 1
            return (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={i === level}
                disabled={locked}
                title={locked ? 'Opens when every visible test of the level before passes' : undefined}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[12.5px] font-medium transition-colors ${i === level ? 'bg-bg text-ink shadow-sm' : locked ? 'cursor-not-allowed text-faint' : 'text-ink-2 hover:text-ink'}`}
                onClick={() => (setLevel(i), setResults(null), setOpened(null))}
              >
                {locked ? <IconLock size={11} /> : passed ? <IconCheck size={12} className="text-pass" /> : null}
                {locked ? `${i + 1}` : `Level ${i + 1}`}
              </button>
            )
          })}
        </div>
        <span className="ml-auto">
          <ConfirmButton label="Submit" confirm="Submit and score" question="This ends the attempt." onConfirm={submit} disabled={busy} testId="build-submit" />
        </span>
      </SessionBar>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="min-w-0 self-start rounded-2xl bg-surface px-4 py-3.5" data-testid="build-spec">
          {opened !== null && opened === level && (
            <p className="mb-3 flex items-center gap-2 rounded-lg bg-pass-soft px-3 py-2 text-[13px] font-medium text-green-ink" role="status">
              <IconCheck size={14} /> Level {level} passes. Level {level + 1} is open: keep the earlier levels working.
            </p>
          )}
          <p className="label">
            Level {level + 1} of 4 · {Math.round(LEVEL_WEIGHTS[level] * 100)}% of the score
          </p>
          <h2 className="mt-0.5 text-[17px] font-semibold">{levelName(spec.title)}</h2>
          <Markdown text={spec.spec} className="mt-1 text-[14px]" />
        </section>
        <div className="flex min-w-0 flex-col gap-3">
          <CodeEditor value={code} onChange={(v) => save({ ...draft, code: v })} ariaLabel={`${build.className} solution`} minHeight={380} onRun={runLevel} />
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={runLevel} data-testid="build-run">
              <IconPlay size={12} />
              {busy ? 'Running…' : `Run level ${level + 1} tests`}
              <span className="kbd">⌘↵</span>
            </button>
            <span className="text-[12.5px] text-muted">{level === unlocked - 1 && unlocked < 4 ? `All visible tests passing opens level ${level + 2}.` : level < unlocked - 1 ? 'A level you passed: re-run it to check nothing broke.' : 'The last level.'}</span>
          </div>
          {error && (
            <pre className="mono overflow-x-auto rounded-xl bg-repair-soft px-3 py-2 text-[12.5px] text-repair" role="alert">
              {error}
            </pre>
          )}
          {results && <TestResults results={results} testId="build-results" />}
        </div>
      </div>
    </div>
  )
}
