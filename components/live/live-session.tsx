'use client'

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { IconArrowRight, IconCheck } from '@/components/icons'
import Markdown from '@/components/markdown'
import { useReps } from '@/components/reps-provider'
import LabWorkspace from '@/components/live/lab-workspace'
import { HypothesisRows, UpdateParts } from '@/components/live/writeup'
import { Clock, CommandBlock, SessionBar } from '@/components/session-ui'
import { COMMON_QUESTIONS, LIVE_BUG_BY_ID, LIVE_STEPS, nudgesFor, type HelpLevel, type LiveBug, type LiveQuestion } from '@/data/live'
import { checkFix, plant, type CheckResult, type LabBundle, type LabFiles } from '@/lib/live/lab'
import { getLabRunner, loadLab } from '@/lib/live/lab-runner'
import { parseRepro } from '@/lib/live/requests'
import { helpLevel, liveKey, scoreAttempt, SELF_CHECKS, type LiveAttempt, type LiveState } from '@/lib/live/score'
import { NEXT_ON_TODAY } from '@/lib/next-on-today'

const LEVEL: Record<HelpLevel, { label: string; line: string }> = {
  guided: { label: 'Guided', line: 'The steps are listed, the interviewer nudges you, and hints are free.' },
  prompted: { label: 'Prompted', line: 'No step list. The interviewer asks questions; each hint costs 5 points.' },
  interview: { label: 'Interview conditions', line: 'Like the real round: a mostly silent interviewer and no hints. Ask clarifying questions; they are always allowed.' }
}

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

function Panel({ label, children, className = 'bg-surface', testId, id }: { label: ReactNode; children: ReactNode; className?: string; testId?: string; id?: string }) {
  return (
    <section id={id} className={`scroll-mt-32 rounded-2xl px-4 py-3.5 ${className}`} data-testid={testId}>
      <p className="label">{label}</p>
      {children}
    </section>
  )
}

/** A checklist row: the box, then the title and anything under it. */
function Step({ n, done, onToggle, title, children }: { n: number; done: boolean; onToggle: () => void; title: string; children?: ReactNode }) {
  return (
    <li className={`flex gap-3 rounded-xl px-2 py-2 transition-colors ${done ? 'opacity-60' : ''}`}>
      <button type="button" role="checkbox" aria-checked={done} aria-label={`Step ${n} done`} onClick={onToggle} className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${done ? 'bg-pass text-white' : 'bg-bg text-ink-2 shadow-[0_0_0_1px_var(--line-strong)] hover:bg-surface-2'}`}>
        {done ? <IconCheck size={13} /> : n}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`text-[14px] font-semibold ${done ? 'line-through decoration-1' : ''}`}>{title}</p>
        {children}
      </div>
    </li>
  )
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
  const tutorial = Boolean(bug.tutorial && bug.walkthrough?.length)
  // A bug passed before comes back cold: interview conditions, whatever the overall level. The walkthrough is always guided.
  const rerun = !tutorial && attempts.some((a) => a.passed && a.date < today)
  const level: HelpLevel = tutorial ? 'guided' : rerun ? 'interview' : helpLevel((k) => repo.state(k), today)
  const [draft, setDraft] = useState(saved.draft ?? {})
  const [now, setNow] = useState(() => Date.now())
  const [question, setQuestion] = useState('')
  const [marks, setMarks] = useState<boolean[]>(SELF_CHECKS.map(() => false))
  const [codeError, setCodeError] = useState('')
  const [result, setResult] = useState<LiveAttempt | null>(null)
  const [checks, setChecks] = useState<CheckResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [lab, setLab] = useState<LabBundle | null>(null)
  const [labError, setLabError] = useState('')
  const repro = useMemo(() => parseRepro(bug.repro), [bug.repro])
  // The lab with the bug planted: where every session starts. The learner's edits are kept on top of it.
  const start = useMemo<LabFiles | null>(() => (lab ? plant(lab.files, bug.patch) : null), [lab, bug.patch])
  const files = useMemo<LabFiles | null>(() => (start ? { ...start, ...(draft.edits ?? {}) } : null), [start, draft.edits])
  const started = Boolean(draft.startedAt)
  const elapsed = started ? Math.max(0, Math.floor((now - Date.parse(draft.startedAt!)) / 1000)) : 0
  const minutes = Math.floor(elapsed / 60)
  const bank = [...bug.questions, ...COMMON_QUESTIONS]
  const asked = draft.asked ?? []
  const hints = draft.hints ?? 0
  const steps = draft.steps ?? []

  useEffect(() => {
    if (!started || result) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [started, result])

  // Load the lab and start Python as soon as the page opens: the first load takes a while.
  useEffect(() => {
    let live = true
    loadLab(bug.lab.dir).then(
      (b) => live && setLab(b),
      (e: Error) => live && setLabError(e.message)
    )
    getLabRunner()
      .ensure()
      .catch(() => {})
    return () => {
      live = false
    }
  }, [bug.lab.dir])

  const save = (next: LiveState['draft']) => {
    setDraft(next ?? {})
    void repo.setState(key, { ...(repo.state<LiveState>(key) ?? {}), draft: next }, { flushDelayMs: 1500 })
  }
  const toggleStep = (i: number) => save({ ...draft, steps: steps.includes(i) ? steps.filter((s) => s !== i) : [...steps, i] })

  if (!started && !result) {
    return (
      <section className="mx-auto flex max-w-[760px] flex-col gap-5" data-testid="live-start">
        <div className="flex flex-col gap-3">
          <p className="label">
            {tutorial ? 'Walkthrough' : rerun ? 'Cold rerun' : 'Live debugging'} · {bug.lab.name} · Bug {bug.id}
          </p>
          <h1 className="font-display text-[30px] font-semibold leading-tight tracking-tight">{bug.title}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="tag tag-plain" data-testid="live-level">
              {LEVEL[level].label}
            </span>
            <span className="tag tag-plain">{bug.minutes} min</span>
          </div>
          <p className="text-[14.5px] text-ink-2">
            {tutorial
              ? 'Your first session is a walkthrough. The bug is easy on purpose: the point is the flow you will repeat every training day. Every step is spelled out on the next screen. It does not count toward your help level.'
              : LEVEL[level].line}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ['The ticket', 'A customer reports a problem with the ' + bug.lab.name + '. The interviewer is on the page too.'],
            ['The service', 'It runs right here. Send the customer\'s request, read and change the code, run the tests.'],
            ['To finish', 'Answer a few short questions for the customer. Reps checks your fix for you.']
          ].map(([t, d]) => (
            <div key={t} className="rounded-xl bg-surface px-3.5 py-3">
              <p className="text-[13px] font-semibold">{t}</p>
              <p className="mt-0.5 text-[12.5px] text-ink-2">{d.replace(/`/g, '')}</p>
            </div>
          ))}
        </div>

        <p className="text-[12.5px] text-muted">
          {bug.minutes} minutes, including the update. Docs and search are fine; AI is off. Talk out loud the whole time, even alone: that is what is graded.
        </p>

        {attempts.length > 0 && (
          <p className="text-[13px] text-muted">
            Done before: {attempts.map((a) => `${a.date} (${a.score}, ${a.passed ? 'passed' : 'not passed'})`).join(' · ')}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-accent btn-lg" data-testid="live-begin" onClick={() => save({ startedAt: new Date().toISOString(), hints: 0, asked: [], steps: [] })}>
            Start the clock
          </button>
          <Link href="/guide#live" className="btn btn-ghost">
            How live sessions work
          </Link>
        </div>
      </section>
    )
  }

  const submit = async () => {
    setCodeError('')
    if ((draft.update ?? '').trim().length < 80) return setCodeError('Write the customer update first (a few sentences).')
    if (!lab || !files) return setCodeError('The service is still loading. Try again in a moment.')
    setChecking(true)
    try {
      const runner = getLabRunner()
      const c = await checkFix((f, args) => runner.pytest(f, args), { original: lab.files, current: files, patch: bug.patch, hidden: lab.hidden[bug.id] ?? '' })
      setChecks(c)
      const { score, passed } = scoreAttempt({ ...c, minutes, limit: bug.minutes, self: marks, hints, level })
      const attempt: LiveAttempt = { date: today, level, minutes, fixed: c.fixed, suite: c.suite, regression: c.regression, hints, self: marks, score, passed }
      setResult(attempt)
      void repo.setState(key, { attempts: [...attempts, attempt], draft: undefined })
    } catch (e) {
      setCodeError(`Could not check the fix: ${(e as Error).message}`)
    } finally {
      setChecking(false)
    }
  }

  const edit = (path: string, text: string) => {
    const edits = { ...(draft.edits ?? {}) }
    if (start && start[path] === text) delete edits[path]
    else edits[path] = text
    save({ ...draft, edits })
  }

  if (result) return <Debrief bug={bug} a={result} update={draft.update ?? ''} checks={checks} />

  const nudges = nudgesFor(level, bug.minutes).filter((n) => n.at <= minutes)
  const walk = bug.walkthrough ?? []

  const ticket = (
    <>
      <Panel label="The ticket">
        <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-[14px] leading-relaxed">{bug.ticket}</pre>
      </Panel>
      <Panel label="Server logs">
        <pre className="mono mt-1 overflow-x-auto whitespace-pre text-[12px] leading-relaxed">{bug.logs}</pre>
        <div className="mt-2 text-[12.5px] text-muted">
          <span className="font-medium text-ink-2">How to see it: </span>
          <Markdown text={repro.text} className="inline [&>p]:inline" />
        </div>
      </Panel>
    </>
  )

  return (
    <div className="flex flex-col gap-4" data-testid="live-session" data-level={level}>
      <SessionBar>
        <h1 className="min-w-0 text-[16px] font-semibold sm:text-[18px]">
          <span className="text-muted">Bug {bug.id} · </span>
          {bug.title}
        </h1>
        <span className="tag tag-plain">{tutorial ? 'Walkthrough' : LEVEL[level].label}</span>
        <Clock elapsed={elapsed} minutes={bug.minutes} testId="live-clock" />
        {tutorial && (
          <span className="num text-[12.5px] text-muted">
            {steps.length}/{walk.length} steps
          </span>
        )}
        <a href="#live-finish" className="btn btn-sm ml-auto">
          Finish <IconArrowRight size={13} />
        </a>
      </SessionBar>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {tutorial ? (
            <Panel label={`Walkthrough · tick each step as you do it`} testId="live-steps">
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-pass transition-all" style={{ width: `${(100 * steps.length) / Math.max(1, walk.length)}%` }} />
              </div>
              <ol className="mt-2 flex flex-col gap-1">
                {walk.map((s, i) => (
                  <Step key={s.title} n={i + 1} done={steps.includes(i)} onToggle={() => toggleStep(i)} title={s.title}>
                    <Markdown text={s.body} className="mt-0.5 text-[13.5px] text-ink-2" />
                    {s.cmd && (
                      <div className="mt-2">
                        <CommandBlock lines={s.cmd} />
                      </div>
                    )}
                  </Step>
                ))}
              </ol>
            </Panel>
          ) : (
            <>
              {ticket}
              {level === 'guided' && (
                <Panel label="The steps (guided) · tick as you go" testId="live-steps">
                  <ol className="mt-1 flex flex-col">
                    {LIVE_STEPS.map((s, i) => (
                      <Step key={s} n={i + 1} done={steps.includes(i)} onToggle={() => toggleStep(i)} title={s} />
                    ))}
                  </ol>
                </Panel>
              )}
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {tutorial && ticket}
          {files && start ? (
            <LabWorkspace repro={repro} files={files} start={start} onChange={edit} />
          ) : (
            <Panel label="The service">
              <p className="mt-1 text-[13px] text-muted">{labError || 'Loading the code…'}</p>
            </Panel>
          )}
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
              <div key={i} className="mt-3 border-l-2 border-white/15 pl-3 text-[14px]">
                <p className="text-shell-muted">You: {q}</p>
                <p className="mt-0.5">{answerFor(q, bank)}</p>
              </div>
            ))}
            {level === 'guided' ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {bank
                  .filter((q) => !asked.includes(q.ask))
                  .map((q) => (
                    <button key={q.ask} type="button" className="inline-flex min-h-7 items-center rounded-full bg-white/10 px-3 py-1 text-left text-[12.5px] text-shell-ink transition-colors hover:bg-white/20" onClick={() => save({ ...draft, asked: [...asked, q.ask] })}>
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
                <button type="submit" className="btn" disabled={!question.trim()}>
                  Ask
                </button>
              </form>
            )}
          </section>

          {level !== 'interview' && (
            <Panel label={`Hints${level === 'prompted' ? ' · 5 points each' : ' · free while guided'}`} testId="live-hints">
              {hints > 0 && (
                <ol className="mt-1 flex flex-col gap-1.5">
                  {bug.hints.slice(0, hints).map((h, i) => (
                    <li key={i} className="rounded-lg bg-bg px-3 py-2 text-[13.5px]">
                      <span className="font-semibold">{i + 1}.</span> {h}
                    </li>
                  ))}
                </ol>
              )}
              {hints < bug.hints.length ? (
                <button type="button" className="btn btn-sm mt-2" onClick={() => save({ ...draft, hints: hints + 1 })}>
                  Show hint {hints + 1} of {bug.hints.length}
                </button>
              ) : (
                <p className="mt-2 text-[12.5px] text-muted">That is every hint.</p>
              )}
            </Panel>
          )}

          {level === 'interview' ? (
            <Panel label={<label htmlFor="live-notes">Hypotheses and what you ruled out (say it, then jot it)</label>}>
              <textarea id="live-notes" className="input mt-1 min-h-[90px] w-full" placeholder="I think … because … ; if so, … should be true." value={draft.notes ?? ''} onChange={(e) => save({ ...draft, notes: e.target.value })} />
            </Panel>
          ) : (
            <Panel label="Your ideas (say each one out loud, then jot it)">
              <HypothesisRows rows={draft.hyps ?? []} onChange={(hyps, notes) => save({ ...draft, hyps, notes })} />
            </Panel>
          )}

          <Panel label="Finish" testId="live-finish" id="live-finish">
            {level === 'interview' ? (
              <>
                <label className="mt-1 block text-[13px] font-medium" htmlFor="live-update">
                  Customer update (what happened, who is affected, what changed, what they do now)
                </label>
                <textarea id="live-update" className="input mt-1 min-h-[110px] w-full" value={draft.update ?? ''} onChange={(e) => save({ ...draft, update: e.target.value })} />
              </>
            ) : (
              <>
                <p className="mt-1 text-[13px] text-ink-2">Your update to the customer, one short answer at a time. Plain words, no code.</p>
                <UpdateParts parts={draft.parts ?? {}} onChange={(parts, update) => save({ ...draft, parts, update })} example={level === 'guided' ? (bug.tutorial ? bug.update : LIVE_BUG_BY_ID['00']?.update) : undefined} />
              </>
            )}
            <p className="mt-1 text-right text-[11.5px] text-muted">{(draft.update ?? '').trim().length < 80 ? 'A little more: a few full sentences' : 'Long enough'}</p>
            <p className="mt-3 text-[13px] font-medium">Be honest: tick only what you did</p>
            <ul className="mt-1 flex flex-col gap-1.5 text-[13.5px]">
              {SELF_CHECKS.map((c, i) => (
                <li key={c.id}>
                  <label className="flex cursor-pointer items-start gap-2">
                    <input type="checkbox" className="mt-1" checked={marks[i]} onChange={(e) => setMarks((s) => s.map((x, j) => (j === i ? e.target.checked : x)))} />
                    <span>{c.label}</span>
                  </label>
                </li>
              ))}
            </ul>
            {codeError && (
              <p className="mt-3 rounded-lg bg-repair-soft px-3 py-2 text-[13px] text-repair" role="alert">
                {codeError}
              </p>
            )}
            <button type="button" className="btn btn-accent mt-3" data-testid="live-submit" onClick={() => void submit()} disabled={checking}>
              {checking ? 'Checking your fix…' : 'Check my fix and score'}
            </button>
            <p className="mt-1.5 text-[12px] text-muted">Reps runs three checks: the customer&apos;s problem is fixed, the existing tests still pass, and your new test catches the bug.</p>
          </Panel>
        </div>
      </div>
    </div>
  )
}

function Debrief({ bug, a, update, checks }: { bug: LiveBug; a: LiveAttempt; update: string; checks: CheckResult | null }) {
  const row = (ok: boolean, text: string) => (
    <li key={text} className="flex items-start gap-2">
      <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${ok ? 'bg-pass text-white' : 'shadow-[0_0_0_1px_var(--line-strong)]'}`}>{ok && <IconCheck size={11} />}</span>
      {text}
    </li>
  )
  return (
    <section className="mx-auto flex max-w-[860px] flex-col gap-6" data-testid="live-debrief">
      <div className={`rounded-2xl px-5 py-4 ${a.passed ? 'tile-pass' : 'bg-surface'}`}>
        <p className="label">
          Bug {bug.id} · {a.minutes} min · {bug.tutorial ? 'Walkthrough' : LEVEL[a.level].label}
        </p>
        <p className="font-display text-[26px] font-semibold" data-testid="live-score">
          {a.score} / 100 · {a.passed ? 'passed' : 'not yet'}
        </p>
        <ul className="mt-2 flex flex-col gap-1.5 text-[13.5px]">
          {row(a.fixed, 'The ticket is fixed (hidden checks)')}
          {row(a.suite, 'The existing suite still passes')}
          {row(a.regression, 'Your test catches the bug')}
          {checks && !a.fixed && checks.hiddenFailed.length > 0 && <li className="ml-6 text-[12.5px] text-muted">Checks still failing: {checks.hiddenFailed.join(', ')}</li>}
          {checks && !a.suite && checks.suiteFailed.length > 0 && <li className="ml-6 text-[12.5px] text-muted">Tests failing: {checks.suiteFailed.map((t) => t.id.split('::').pop()).join(', ')}</li>}
          {SELF_CHECKS.map((c, i) => row(a.self[i], c.label))}
          {row(a.minutes <= bug.minutes, `Inside ${bug.minutes} minutes`)}
        </ul>
      </div>
      <div>
        <h2 className="text-[17px] font-semibold">Root cause</h2>
        <p className="mono text-[12.5px] text-muted">{bug.rootCause.file}</p>
        <Markdown text={bug.rootCause.summary} className="mt-1 text-[14px]" />
        <Markdown text={`**The fix:** ${bug.fix}`} className="mt-2 text-[14px]" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-surface px-4 py-3.5">
          <p className="label">Your update</p>
          <p className="mt-1 whitespace-pre-wrap text-[14px] text-ink-2">{update}</p>
        </div>
        <div className="rounded-2xl bg-pass-soft/60 px-4 py-3.5">
          <p className="label">A strong update</p>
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
      {bug.tutorial && <p className="text-[13px] text-ink-2">That is the whole loop. From the next session on, the steps are yours: the page gives the ticket and the interviewer, not the steps.</p>}
      <div className="flex flex-wrap gap-2">
        <Link href={NEXT_ON_TODAY} className="btn btn-primary">
          Next on today&apos;s list
        </Link>
        <Link href="/interview#live" className="btn">
          All live bugs
        </Link>
      </div>
    </section>
  )
}
