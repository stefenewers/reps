'use client'

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useReps } from '@/components/reps-provider'
import { COMMON_QUESTIONS, LIVE_BUG_BY_ID, LIVE_STEPS, nudgesFor, type HelpLevel, type LiveBug, type LiveQuestion } from '@/data/live'
import { helpLevel, liveKey, parseResultCode, scoreAttempt, SELF_CHECKS, type LiveAttempt, type LiveState } from '@/lib/live/score'

const LEVEL: Record<HelpLevel, { label: string; line: string }> = {
  guided: { label: 'Guided', line: 'The steps are listed, the interviewer nudges you, and hints are free.' },
  prompted: { label: 'Prompted', line: 'No step list. The interviewer asks questions; each hint costs 5 points.' },
  interview: { label: 'Interview conditions', line: 'Like the real round: a mostly silent interviewer and no hints. Ask clarifying questions; they are always allowed.' }
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** The best-matching answer for a typed clarifying question, or a neutral reply. */
function answerFor(q: string, bank: LiveQuestion[]): string {
  const text = q.toLowerCase()
  let best: { n: number; a: string } = { n: 0, a: 'Good question. What could you check yourself to find out?' }
  for (const item of bank) {
    const n = item.keys.filter((k) => text.includes(k)).length
    if (n > best.n) best = { n, a: item.answer }
  }
  return best.a
}

export default function LiveSession({ id }: { id: string }) {
  const bug = LIVE_BUG_BY_ID[id]
  if (!bug) notFound()
  return <Session key={id} bug={bug} />
}

function Session({ bug }: { bug: LiveBug }) {
  const { repo, today, version } = useReps()
  void version
  const key = liveKey(bug.id)
  const saved = repo.state<LiveState>(key) ?? {}
  const attempts = saved.attempts ?? []
  // A bug passed before comes back cold: interview conditions, whatever the overall level.
  const rerun = attempts.some((a) => a.passed && a.date < today)
  const level: HelpLevel = rerun ? 'interview' : helpLevel((k) => repo.state(k), today)
  const limit = bug.minutes * 60
  const [draft, setDraft] = useState(saved.draft ?? {})
  const [now, setNow] = useState(() => Date.now())
  const [question, setQuestion] = useState('')
  const [marks, setMarks] = useState<boolean[]>(SELF_CHECKS.map(() => false))
  const [codeError, setCodeError] = useState('')
  const [result, setResult] = useState<LiveAttempt | null>(null)
  const started = Boolean(draft.startedAt)
  const elapsed = started ? Math.max(0, Math.floor((now - Date.parse(draft.startedAt!)) / 1000)) : 0
  const minutes = Math.floor(elapsed / 60)
  const bank = [...bug.questions, ...COMMON_QUESTIONS]
  const asked = draft.asked ?? []
  const hints = draft.hints ?? 0

  useEffect(() => {
    if (!started || result) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [started, result])

  const save = (next: LiveState['draft']) => {
    setDraft(next ?? {})
    void repo.setState(key, { ...(repo.state<LiveState>(key) ?? {}), draft: next }, { flushDelayMs: 1500 })
  }

  if (!started && !result) {
    return (
      <section className="mx-auto flex max-w-[760px] flex-col gap-4" data-testid="live-start">
        <p className="label">
          {rerun ? 'Cold rerun' : 'Live debugging'} · {bug.lab.name} · Bug {bug.id} · on your laptop
        </p>
        <h1 className="font-display text-[30px] font-semibold tracking-tight">{bug.title}</h1>
        <p className="tag tag-plain self-start" data-testid="live-level">
          {LEVEL[level].label}
        </p>
        <p className="text-[14px] text-ink-2">{LEVEL[level].line}</p>
        <div className="rounded-2xl bg-surface px-5 py-4 text-[14px]">
          <p className="font-semibold">Set up (in a terminal, from the repository)</p>
          <pre className="mono mt-2 overflow-x-auto whitespace-pre text-[12.5px]">{`cd labs/${bug.lab.dir}
source .venv/bin/activate        # first time: see the lab README
python reps.py start ${bug.id}
${bug.lab.serve}    # in a second terminal`}</pre>
          <p className="mt-2 text-[12.5px] text-muted">{bug.minutes} minutes, including the update. Docs and search are fine; AI is off. Talk out loud the whole time, even alone: that is what is graded.</p>
        </div>
        {attempts.length > 0 && (
          <p className="text-[13px] text-muted">
            Done before: {attempts.map((a) => `${a.date} (${a.score}, ${a.passed ? 'passed' : 'not passed'})`).join(' · ')}
          </p>
        )}
        <button type="button" className="btn btn-accent self-start" data-testid="live-begin" onClick={() => save({ startedAt: new Date().toISOString(), hints: 0, asked: [] })}>
          Start the clock
        </button>
      </section>
    )
  }

  const submit = () => {
    const parsed = parseResultCode(draft.code ?? '', bug.id)
    if ('error' in parsed) return setCodeError(parsed.error)
    if ((draft.update ?? '').trim().length < 80) return setCodeError('Write the customer update first (a few sentences).')
    const usedMinutes = Math.max(parsed.minutes, minutes)
    const { score, passed } = scoreAttempt({ ...parsed, minutes: usedMinutes, limit: bug.minutes, self: marks, hints, level })
    const attempt: LiveAttempt = { date: today, level, minutes: usedMinutes, fixed: parsed.fixed, suite: parsed.suite, regression: parsed.regression, hints, self: marks, score, passed }
    setResult(attempt)
    void repo.setState(key, { attempts: [...attempts, attempt], draft: undefined })
  }

  if (result) return <Debrief bug={bug} a={result} update={draft.update ?? ''} />

  const nudges = nudgesFor(level, bug.minutes).filter((n) => n.at <= minutes)
  return (
    <div className="flex flex-col gap-4" data-testid="live-session" data-level={level}>
      <div className="sticky top-0 z-10 -mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 bg-canvas/95 px-2 py-2 backdrop-blur-sm">
        <h1 className="min-w-0 text-[18px] font-semibold">
          Bug {bug.id} · {bug.title}
        </h1>
        <span className="tag tag-plain">{LEVEL[level].label}</span>
        <span className={`num text-[14px] ${elapsed > limit ? 'text-repair' : ''}`} data-testid="live-clock">
          {fmt(elapsed)} / {bug.minutes}:00
        </span>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-2xl bg-surface px-4 py-3.5" aria-label="Ticket">
            <p className="label">The ticket</p>
            <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-[14px] leading-relaxed">{bug.ticket}</pre>
          </section>
          <section className="rounded-2xl bg-surface px-4 py-3.5" aria-label="Logs">
            <p className="label">Server logs</p>
            <pre className="mono mt-1 overflow-x-auto whitespace-pre text-[12px] leading-relaxed">{bug.logs}</pre>
            <p className="mt-2 text-[12.5px] text-muted">
              Reproduce: <code className="break-all">{bug.repro}</code>
            </p>
          </section>
          {level === 'guided' && (
            <section className="rounded-2xl bg-surface px-4 py-3.5" data-testid="live-steps">
              <p className="label">The steps (guided)</p>
              <ol className="ml-4 mt-1 list-decimal text-[13.5px]">
                {LIVE_STEPS.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-2xl bg-shell px-4 py-3.5 text-shell-ink" data-testid="live-interviewer" aria-label="Interviewer">
            <p className="label !text-shell-muted">Interviewer</p>
            <p className="mt-1 text-[14px]">{bug.briefing}</p>
            {nudges.map((n) => (
              <p key={n.at} className="mt-2 text-[14px]">
                <span className="num text-shell-faint">{n.at}:00 </span>
                {n.say}
              </p>
            ))}
            {asked.map((q, i) => (
              <div key={i} className="mt-2 text-[14px]">
                <p className="text-shell-muted">You: {q}</p>
                <p>{answerFor(q, bank)}</p>
              </div>
            ))}
            {level === 'guided' ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {bank
                  .filter((q) => !asked.includes(q.ask))
                  .map((q) => (
                    <button key={q.ask} type="button" className="chip !h-auto !py-1 text-left !text-[12.5px]" onClick={() => save({ ...draft, asked: [...asked, q.ask] })}>
                      {q.ask}
                    </button>
                  ))}
              </div>
            ) : (
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (question.trim()) save({ ...draft, asked: [...asked, question.trim()] })
                  setQuestion('')
                }}
              >
                <input className="input min-w-0 flex-1 !text-ink" placeholder="Ask a clarifying question" value={question} onChange={(e) => setQuestion(e.target.value)} aria-label="Ask the interviewer" />
                <button type="submit" className="btn">
                  Ask
                </button>
              </form>
            )}
          </section>

          {level !== 'interview' && (
            <section className="rounded-2xl bg-surface px-4 py-3.5" data-testid="live-hints">
              <p className="label">Hints {level === 'prompted' ? '(5 points each)' : ''}</p>
              {bug.hints.slice(0, hints).map((h, i) => (
                <p key={i} className="mt-1 text-[13.5px]">
                  {i + 1}. {h}
                </p>
              ))}
              {hints < bug.hints.length && (
                <button type="button" className="btn btn-ghost mt-1" onClick={() => save({ ...draft, hints: hints + 1 })}>
                  Show hint {hints + 1} of {bug.hints.length}
                </button>
              )}
            </section>
          )}

          <section className="rounded-2xl bg-surface px-4 py-3.5">
            <label className="label" htmlFor="live-notes">
              Hypotheses and what you ruled out (say it, then jot it)
            </label>
            <textarea id="live-notes" className="input mt-1 min-h-[90px] w-full" value={draft.notes ?? ''} onChange={(e) => save({ ...draft, notes: e.target.value })} />
          </section>

          <section className="rounded-2xl bg-surface px-4 py-3.5" data-testid="live-finish">
            <p className="label">Finish</p>
            <label className="mt-1 block text-[13px] font-medium" htmlFor="live-update">
              Customer update (what happened, who is affected, what changed, what they do now)
            </label>
            <textarea id="live-update" className="input mt-1 min-h-[110px] w-full" value={draft.update ?? ''} onChange={(e) => save({ ...draft, update: e.target.value })} />
            <label className="mt-3 block text-[13px] font-medium" htmlFor="live-code">
              Result code from <code>python reps.py check</code>
            </label>
            <input id="live-code" className="input mono mt-1 w-full" placeholder="03-111-42-ab12" value={draft.code ?? ''} onChange={(e) => save({ ...draft, code: e.target.value })} />
            <ul className="mt-3 flex flex-col gap-1.5 text-[13.5px]">
              {SELF_CHECKS.map((c, i) => (
                <li key={c.id}>
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-1" checked={marks[i]} onChange={(e) => setMarks((s) => s.map((x, j) => (j === i ? e.target.checked : x)))} />
                    <span>{c.label}</span>
                  </label>
                </li>
              ))}
            </ul>
            {codeError && (
              <p className="mt-2 text-[13px] text-repair" role="alert">
                {codeError}
              </p>
            )}
            <button type="button" className="btn btn-accent mt-3" data-testid="live-submit" onClick={submit}>
              Score the session
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}

function Debrief({ bug, a, update }: { bug: LiveBug; a: LiveAttempt; update: string }) {
  const row = (ok: boolean, text: string) => (
    <li key={text} className="flex gap-2">
      <span className={ok ? 'text-pass' : 'text-faint'}>{ok ? '✓' : '○'}</span>
      {text}
    </li>
  )
  return (
    <section className="mx-auto flex max-w-[860px] flex-col gap-5" data-testid="live-debrief">
      <div className={`rounded-2xl px-5 py-4 ${a.passed ? 'tile-pass' : 'bg-surface'}`}>
        <p className="label">Bug {bug.id} · {a.minutes} min · {a.level}</p>
        <p className="font-display text-[26px] font-semibold" data-testid="live-score">
          {a.score} / 100 · {a.passed ? 'passed' : 'not yet'}
        </p>
        <ul className="mt-2 flex flex-col gap-1 text-[13.5px]">
          {row(a.fixed, 'The ticket is fixed (hidden checks)')}
          {row(a.suite, 'The existing suite still passes')}
          {row(a.regression, 'Your test catches the bug')}
          {SELF_CHECKS.map((c, i) => row(a.self[i], c.label))}
          {row(a.minutes <= bug.minutes, `Inside ${bug.minutes} minutes`)}
        </ul>
      </div>
      <div>
        <h2 className="text-[17px] font-semibold">Root cause</h2>
        <p className="text-[13px] text-muted">{bug.rootCause.file}</p>
        <p className="mt-1 text-[14px]">{bug.rootCause.summary}</p>
        <p className="mt-2 text-[14px]">
          <b>The fix:</b> {bug.fix}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h2 className="text-[17px] font-semibold">Your update</h2>
          <p className="mt-1 whitespace-pre-wrap text-[14px] text-ink-2">{update}</p>
        </div>
        <div>
          <h2 className="text-[17px] font-semibold">A strong update</h2>
          <p className="mt-1 text-[14px] text-ink-2">{bug.update}</p>
        </div>
      </div>
      <div>
        <h2 className="text-[17px] font-semibold">What a strong candidate did</h2>
        <ul className="ml-4 mt-1 list-disc text-[14px]">
          {bug.strong.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl bg-shell px-5 py-4 text-shell-ink" data-testid="live-probes">
        <p className="label !text-shell-muted">The interviewer follows up: answer each out loud</p>
        <ol className="ml-4 mt-1 list-decimal text-[14px]">
          {bug.probes.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
      </div>
      <p className="text-[13px] text-muted">
        Before the next bug: <code>python reps.py reset</code> in <code>labs/{bug.lab.dir}</code>. <Link href="/" className="underline">Back to Today</Link>
      </p>
    </section>
  )
}
