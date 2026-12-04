'use client'

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import CodeEditor from '@/components/code-editor'
import Markdown from '@/components/markdown'
import { useReps } from '@/components/reps-provider'
import { CASE_BY_ID } from '@/data/applied'
import { CRITICAL_FAILS, DECISION_LABEL, type ApiDraft, type AppliedCase, type CaseState, type Decision, type Findings } from '@/data/applied/types'
import { LESSON_BY_ID } from '@/data/course/lessons'
import { apiCallCode, casePrelude, checksFor, normalizeRequest, sqlCallCode } from '@/lib/applied/run'
import { caseKey, caseStatus, scoreCase, type CaseScore, type SelfMarks } from '@/lib/applied/score'
import { getRunner, type RunResult } from '@/lib/python/runner'

type Tab = 'files' | 'api' | 'sql' | 'stages' | 'findings'

const kv = (text: string, sep: string): Record<string, string> =>
  Object.fromEntries(
    text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const i = l.indexOf(sep)
        return i < 0 ? [l, ''] : [l.slice(0, i).trim(), l.slice(i + 1).trim()]
      })
  )
const unkv = (o: Record<string, string> | undefined, sep: string) =>
  Object.entries(o ?? {})
    .map(([k, v]) => `${k}${sep} ${v}`)
    .join('\n')

/** One reusable workspace for every applied case: ticket and evidence on the left, the work on the right, then the rubric. */
export default function CaseWorkspace({ caseId, forceMode, onSaved }: { caseId: string; forceMode?: 'independent'; onSaved?: (passed: boolean) => void }) {
  const c = CASE_BY_ID[caseId]
  if (!c) notFound()
  if (c.worked) return <WorkedView c={c} />
  return <Workspace key={c.id} c={c} forceMode={forceMode} onSaved={onSaved} />
}

function Workspace({ c, forceMode, onSaved }: { c: AppliedCase; forceMode?: 'independent'; onSaved?: (passed: boolean) => void }) {
  const { repo, today } = useReps()
  const key = caseKey(c.id)
  const saved = repo.state<CaseState>(key) ?? {}
  const d = saved.draft ?? {}
  const status = caseStatus(saved)
  const editable = (c.files ?? []).filter((f) => f.editable)
  const visibleFiles = (c.files ?? []).filter((f) => !f.hidden)
  const [mode, setMode] = useState<'guided' | 'independent'>(forceMode ?? d.mode ?? 'independent')
  // Inside a timed mock the mock's clock is already running: no second start screen.
  const [started, setStarted] = useState(Boolean(d.startedAt) || Boolean(forceMode))
  const [elapsed, setElapsed] = useState(d.elapsedSec ?? 0)
  const [paused, setPaused] = useState(false)
  const [files, setFiles] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(editable.map((f) => [f.path, f.text])), ...(d.files ?? {}) }))
  const [openFile, setOpenFile] = useState(editable[0]?.path ?? visibleFiles[0]?.path ?? '')
  const [request, setRequest] = useState<ApiDraft>(normalizeRequest(d.request ?? c.api?.start))
  const [history, setHistory] = useState<{ request: ApiDraft; status: number; body: string; headers: Record<string, string> }[]>([])
  const [query, setQuery] = useState(d.query ?? c.sql?.starter ?? '')
  const [sqlOut, setSqlOut] = useState<{ columns: string[]; rows: unknown[][] } | string | null>(null)
  const [findings, setFindings] = useState<Findings>(d.findings ?? {})
  const [hintsShown, setHintsShown] = useState(d.hintsShown ?? 0)
  const [stage, setStage] = useState(d.stage ?? 0)
  const [tab, setTab] = useState<Tab>(c.files?.some((f) => f.editable) ? (c.stages ? 'stages' : 'files') : c.api ? 'api' : c.sql ? 'sql' : 'findings')
  const [busy, setBusy] = useState<string | null>(null)
  const [testOut, setTestOut] = useState<RunResult | null>(null)
  const [objective, setObjective] = useState<boolean | null | undefined>(undefined)
  const [self, setSelf] = useState<SelfMarks>({})
  const [criticalSelf, setCriticalSelf] = useState<string[]>([])
  const [result, setResult] = useState<CaseScore | null>(null)
  const [showSolution, setShowSolution] = useState(false)
  const assisted = mode === 'guided' || hintsShown > 0 || Boolean(d.solutionViewed)

  // Drafts persist (debounced), so a refresh restores everything, including the clock.
  const draftRef = useRef<CaseState['draft']>(d)
  useEffect(() => {
    draftRef.current = { files, request, query, findings, startedAt: d.startedAt ?? (started ? new Date().toISOString() : undefined), elapsedSec: elapsed, hintsShown, mode, stage, solutionViewed: d.solutionViewed }
    const t = setTimeout(() => void repo.setState(key, { ...(repo.state<CaseState>(key) ?? {}), draft: draftRef.current }, { flushDelayMs: 1500 }), 600)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, request, query, findings, hintsShown, mode, stage, started, Math.floor(elapsed / 15)])

  useEffect(() => {
    if (!started || paused || result) return
    const t = setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [started, paused, result])

  const run = async (code: string, tests: NonNullable<AppliedCase['checks']> = []) => {
    const r = await getRunner().run(code, tests, 8000)
    return r
  }

  const sendRequest = async () => {
    setBusy('api')
    const r = await run(apiCallCode(c, request, files))
    setBusy(null)
    if (r.infraError || r.error) return setHistory((h) => [{ request, status: 0, headers: {}, body: r.infraError ?? r.error ?? 'Error' }, ...h].slice(0, 10))
    try {
      const out = JSON.parse(r.stdout.trim().split('\n').at(-1) ?? '{}') as { status: number; headers: Record<string, string>; body: string }
      setHistory((h) => [{ request, ...out }, ...h].slice(0, 10))
    } catch {
      setHistory((h) => [{ request, status: 0, headers: {}, body: r.stdout }, ...h].slice(0, 10))
    }
  }

  const runSql = async () => {
    setBusy('sql')
    const r = await run(sqlCallCode(c, query))
    setBusy(null)
    if (r.infraError || r.error) return setSqlOut(r.infraError ?? r.error ?? 'Error')
    try {
      setSqlOut(JSON.parse(r.stdout.trim().split('\n').at(-1) ?? '{}'))
    } catch {
      setSqlOut(r.stdout)
    }
  }

  /** Visible tests: every `test_*` function in a visible test file. */
  const visibleTests = useMemo(
    () =>
      visibleFiles
        .filter((f) => /(^|\/)test_[^/]*\.py$/.test(f.path))
        .flatMap((f) => [...(files[f.path] ?? f.text).matchAll(/^def (test_\w+)\(/gm)].map((m) => ({ name: `${f.path} :: ${m[1]}`, call: `case_test('${f.path.replace(/\.py$/, '').replace(/\//g, '.')}', '${m[1]}')`, expected: "'PASS'" }))),
    [visibleFiles, files]
  )
  const runVisible = async () => {
    setBusy('tests')
    setTestOut(await run(casePrelude(c, { files, request, query }), visibleTests))
    setBusy(null)
  }
  const checkStage = async () => {
    setBusy('stage')
    const r = await run(casePrelude(c, { files, request, query }), checksFor(c, stage))
    setTestOut(r)
    setBusy(null)
    const ok = !r.error && !r.infraError && r.tests.every((t) => t.passed)
    if (ok && c.stages && stage < c.stages.length - 1) setStage(stage + 1)
  }

  const submit = async () => {
    setBusy('submit')
    const checks = checksFor(c)
    let ok: boolean | null = null
    if (checks.length) {
      const r = await run(casePrelude(c, { files, request, query }), checks)
      setTestOut(r)
      ok = !r.error && !r.infraError && r.tests.length > 0 && r.tests.every((t) => t.passed)
    }
    setObjective(ok)
    setBusy(null)
  }

  const finish = () => {
    if (objective === undefined) return
    const score = scoreCase(c, findings, { objectivePassed: objective, elapsedSec: elapsed, self, criticalSelf })
    setResult(score)
    const attempt = { date: today, mode, assisted, elapsedSec: elapsed, score: score.total, critical: score.critical, objectivePassed: objective, passed: score.passed }
    const prev = repo.state<CaseState>(key) ?? {}
    void repo.setState(key, { ...prev, draft: undefined, attempts: [...(prev.attempts ?? []), attempt] })
    onSaved?.(score.passed)
  }

  const setF = (patch: Partial<Findings>) => setFindings((f) => ({ ...f, ...patch }))
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

  if (!started)
    return (
      <section className="mx-auto max-w-[760px] rounded-2xl bg-surface px-5 py-5" data-testid="case-start">
        <p className="label">
          {c.code} · {c.kind} · about {c.minutes} min{status.tried ? ` · tried ${status.attempts.length}×, best ${status.best}/100` : ''}
        </p>
        <h1 className="mt-1 text-[22px] font-semibold">{c.title}</h1>
        <p className="mt-2 text-[14px] text-ink-2">Deliverables: {c.deliverables.join(' · ')}</p>
        {!forceMode && (
          <fieldset className="mt-4 flex flex-col gap-2 text-[14px]">
            <legend className="label">Mode</legend>
            <label className="flex items-start gap-2">
              <input type="radio" checked={mode === 'independent'} onChange={() => setMode('independent')} />
              <span>
                <b>Independent (cold)</b>: the docs and evidence only, no hints, no solution. Counts as independent evidence when you pass.
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input type="radio" checked={mode === 'guided'} onChange={() => setMode('guided')} />
              <span>
                <b>Guided</b>: hints available and the clock can pause. Never counts as independent.
              </span>
            </label>
          </fieldset>
        )}
        <button type="button" className="btn btn-accent mt-4" onClick={() => setStarted(true)} data-testid="case-begin">
          Start the clock
        </button>
      </section>
    )

  const tabs: Tab[] = [...(c.stages ? (['stages'] as Tab[]) : []), ...(visibleFiles.length ? (['files'] as Tab[]) : []), ...(c.api ? (['api'] as Tab[]) : []), ...(c.sql ? (['sql'] as Tab[]) : []), 'findings']
  const TAB_LABEL: Record<Tab, string> = { stages: 'Requirements', files: 'Files', api: 'API', sql: 'SQL', findings: 'Findings' }
  const fileObj = (c.files ?? []).find((f) => f.path === openFile)

  return (
    <div className="flex flex-col gap-4" data-testid="case-workspace" data-case={c.id}>
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${forceMode ? '' : 'sticky top-14 lg:top-0 z-10 -mx-2 bg-canvas/95 px-2 py-2 backdrop-blur-sm'}`}>
        <h1 className="min-w-0 text-[18px] font-semibold">
          {c.code} · {c.title}
        </h1>
        <span className="tag tag-plain">{mode === 'independent' ? 'Independent (cold)' : 'Guided'}</span>
        <span className="num text-[14px]" aria-live="off" data-testid="case-clock">
          {fmt(elapsed)} / {c.minutes}:00
        </span>
        {mode === 'guided' && !result && (
          <button type="button" className="btn btn-ghost" onClick={() => setPaused((p) => !p)}>
            {paused ? 'Resume clock' : 'Pause clock'}
          </button>
        )}
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
        <aside className="flex min-w-0 flex-col gap-3 rounded-2xl bg-surface px-4 py-3.5" aria-label="Ticket and evidence">
          <div>
            <p className="label">Customer report</p>
            <Markdown className="text-[14px]" text={c.customerReport} />
          </div>
          <div>
            <p className="label">Expected</p>
            <Markdown className="text-[13.5px] text-ink-2" text={c.expectedBehavior} />
          </div>
          <div>
            <p className="label">Deliverables</p>
            <ul className="ml-4 list-disc text-[13.5px]">
              {c.deliverables.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
          {c.docs && (
            <details>
              <summary className="cursor-pointer text-[13.5px] font-medium">Product docs</summary>
              <Markdown className="mt-1 text-[13px]" text={c.docs} />
            </details>
          )}
          <div>
            <p className="label">Evidence</p>
            <ul className="flex flex-col gap-1.5">
              {c.evidence.map((e) => (
                <li key={e.id}>
                  <details>
                    <summary className="cursor-pointer text-[13px]">
                      <code className="text-[12px]">{e.id}</code> · {e.label} <span className="text-muted">({e.kind})</span>
                    </summary>
                    <pre className="mt-1 max-h-[260px] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-bg px-2 py-1.5 font-mono text-[12px]">{e.text}</pre>
                  </details>
                </li>
              ))}
            </ul>
          </div>
          {mode === 'guided' ? (
            <div>
              <p className="label">Hints</p>
              {c.hints.slice(0, hintsShown).map((h, i) => (
                <p key={i} className="text-[13px]">
                  {i + 1}. {h}
                </p>
              ))}
              {hintsShown < c.hints.length && (
                <button type="button" className="btn btn-ghost mt-1" onClick={() => setHintsShown((n) => n + 1)}>
                  Show hint {hintsShown + 1} of {c.hints.length}
                </button>
              )}
            </div>
          ) : (
            !result && (
              <button type="button" className="btn btn-ghost self-start" onClick={() => setMode('guided')}>
                Switch to guided (no independent credit)
              </button>
            )
          )}
        </aside>

        <section className="min-w-0 rounded-2xl bg-surface px-4 py-3.5">
          <div role="tablist" aria-label="Work area" className="flex flex-wrap gap-1 border-b border-line pb-2">
            {tabs.map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className={`btn ${tab === t ? '' : 'btn-ghost'}`} onClick={() => setTab(t)}>
                {TAB_LABEL[t]}
              </button>
            ))}
          </div>

          <div role="tabpanel" className="mt-3 min-w-0">
            {tab === 'stages' && c.stages && (
              <div className="flex flex-col gap-2" data-testid="case-stages">
                {c.stages.slice(0, stage + 1).map((s, i) => (
                  <div key={i} className="rounded-xl bg-bg px-3 py-2">
                    <p className="text-[13.5px] font-semibold">
                      Level {i + 1}: {s.title} {i < stage ? '· passed' : ''}
                    </p>
                    <Markdown className="text-[13.5px]" text={s.requirement} />
                  </div>
                ))}
                <p className="text-[12.5px] text-muted">Each level&apos;s checks include every earlier level. Edit the files in the Files tab.</p>
                <button type="button" className="btn self-start" disabled={Boolean(busy)} onClick={checkStage}>
                  {busy === 'stage' ? 'Checking…' : `Check level ${stage + 1}`}
                </button>
              </div>
            )}

            {tab === 'files' && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap gap-1" role="list" aria-label="Files">
                  {visibleFiles.map((f) => (
                    <button key={f.path} type="button" className={`btn ${openFile === f.path ? '' : 'btn-ghost'} !font-mono !text-[12px]`} onClick={() => setOpenFile(f.path)}>
                      {f.path}
                      {f.editable ? '' : ' (read-only)'}
                    </button>
                  ))}
                </div>
                {fileObj &&
                  (fileObj.editable ? (
                    <CodeEditor value={files[fileObj.path] ?? fileObj.text} onChange={(v) => setFiles((fs) => ({ ...fs, [fileObj.path]: v }))} ariaLabel={fileObj.path} minHeight={280} />
                  ) : (
                    <pre className="max-h-[420px] overflow-auto rounded-lg bg-bg px-3 py-2 font-mono text-[12.5px]">{fileObj.text}</pre>
                  ))}
                <div className="flex flex-wrap gap-2">
                  {visibleTests.length > 0 && (
                    <button type="button" className="btn" disabled={Boolean(busy)} onClick={runVisible}>
                      {busy === 'tests' ? 'Running…' : `Run visible tests (${visibleTests.length})`}
                    </button>
                  )}
                  {editable.length > 0 && (
                    <button type="button" className="btn btn-ghost" onClick={() => setFiles(Object.fromEntries(editable.map((f) => [f.path, f.text])))}>
                      Reset files
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === 'api' && c.api && (
              <div className="flex flex-col gap-2" data-testid="case-api">
                <p className="text-[12.5px] text-muted">Requests go to a simulated server inside this page. Nothing leaves your browser.</p>
                <div className="flex flex-wrap gap-2">
                  <label className="sr-only" htmlFor="api-method">
                    Method
                  </label>
                  <select id="api-method" className="input !w-auto" value={request.method} onChange={(e) => setRequest({ ...request, method: e.target.value })}>
                    {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                  <label className="sr-only" htmlFor="api-path">
                    Path
                  </label>
                  <input id="api-path" className="input min-w-0 flex-1 !font-mono" value={request.path} onChange={(e) => setRequest({ ...request, path: e.target.value })} />
                </div>
                <label className="text-[12.5px] font-medium" htmlFor="api-query">
                  Query parameters (key=value per line)
                </label>
                <textarea id="api-query" className="input !font-mono !text-[12.5px]" rows={2} value={unkv(request.query, '=').replace(/= /g, '=')} onChange={(e) => setRequest({ ...request, query: kv(e.target.value, '=') })} />
                <label className="text-[12.5px] font-medium" htmlFor="api-headers">
                  Headers (Name: value per line)
                </label>
                <textarea id="api-headers" className="input !font-mono !text-[12.5px]" rows={3} value={unkv(request.headers, ':')} onChange={(e) => setRequest({ ...request, headers: kv(e.target.value, ':') })} />
                <label className="text-[12.5px] font-medium" htmlFor="api-body">
                  Body
                </label>
                <textarea id="api-body" className="input !font-mono !text-[12.5px]" rows={5} value={request.body ?? ''} onChange={(e) => setRequest({ ...request, body: e.target.value })} />
                <div className="flex gap-2">
                  <button type="button" className="btn btn-accent" disabled={Boolean(busy)} onClick={sendRequest} data-testid="api-send">
                    {busy === 'api' ? 'Sending…' : 'Send'}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setRequest(normalizeRequest(c.api!.start))}>
                    Reset request
                  </button>
                </div>
                {history.map((h, i) => (
                  <div key={i} className="rounded-xl bg-bg px-3 py-2" data-testid={i === 0 ? 'api-response' : undefined}>
                    <p className="num text-[13px] font-semibold">
                      {h.request.method} {h.request.path} → {h.status || 'error'} <span className="font-normal text-muted">(simulated)</span>
                    </p>
                    {Object.keys(h.headers).length > 0 && <p className="font-mono text-[11.5px] text-muted">{unkv(h.headers, ':').replace(/\n/g, ' · ')}</p>}
                    <pre className="max-h-[260px] overflow-auto whitespace-pre-wrap break-words font-mono text-[12px]">{h.body}</pre>
                  </div>
                ))}
              </div>
            )}

            {tab === 'sql' && c.sql && (
              <div className="flex flex-col gap-2" data-testid="case-sql">
                <Markdown className="text-[13px]" text={c.sql.schema} />
                <CodeEditor value={query} onChange={setQuery} ariaLabel="SQL query" minHeight={140} assist={false} />
                <button type="button" className="btn self-start" disabled={Boolean(busy)} onClick={runSql}>
                  {busy === 'sql' ? 'Running…' : 'Run query (read-only)'}
                </button>
                {typeof sqlOut === 'string' && <pre className="whitespace-pre-wrap text-[12.5px] text-repair">{sqlOut}</pre>}
                {sqlOut && typeof sqlOut !== 'string' && (
                  <div className="overflow-auto">
                    <table className="num text-[12.5px]">
                      <thead>
                        <tr>
                          {sqlOut.columns.map((h) => (
                            <th key={h} className="px-2 text-left">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sqlOut.rows.map((r, i) => (
                          <tr key={i}>
                            {r.map((v, j) => (
                              <td key={j} className="px-2">
                                {v === null ? 'NULL' : String(v)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'findings' && (
              <form className="flex flex-col gap-2.5" onSubmit={(e) => e.preventDefault()} data-testid="case-findings">
                <Field label="Expected vs actual" value={findings.expectedActual} onChange={(v) => setF({ expectedActual: v })} />
                <Field label="Reproduction (what you ran or sent)" value={findings.reproduction} onChange={(v) => setF({ reproduction: v })} />
                <Field label="Scope and impact (who, how many, since when)" value={findings.scope} onChange={(v) => setF({ scope: v })} />
                <fieldset>
                  <legend className="text-[12.5px] font-medium">Evidence you rely on (cite by id)</legend>
                  <div className="flex flex-wrap gap-x-3">
                    {c.evidence.map((e) => (
                      <label key={e.id} className="flex items-center gap-1 text-[13px]">
                        <input
                          type="checkbox"
                          checked={findings.evidenceIds?.includes(e.id) ?? false}
                          onChange={(ev) => setF({ evidenceIds: ev.target.checked ? [...(findings.evidenceIds ?? []), e.id] : (findings.evidenceIds ?? []).filter((x) => x !== e.id) })}
                        />
                        <code className="text-[12px]">{e.id}</code>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field label="Hypotheses (and how you tested each)" value={findings.hypotheses} onChange={(v) => setF({ hypotheses: v })} />
                <fieldset>
                  <legend className="text-[12.5px] font-medium">{c.diagnosis.question}</legend>
                  {c.diagnosis.options.map((o, i) => (
                    <label key={i} className="flex items-start gap-2 text-[13.5px]">
                      <input type="radio" name="diagnosis" checked={findings.diagnosis === i} onChange={() => setF({ diagnosis: i })} />
                      {o}
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend className="text-[12.5px] font-medium">Decision</legend>
                  {(Object.keys(DECISION_LABEL) as Decision[]).map((k) => (
                    <label key={k} className="flex items-start gap-2 text-[13.5px]">
                      <input type="radio" name="decision" checked={findings.decision === k} onChange={() => setF({ decision: k })} />
                      {DECISION_LABEL[k]}
                    </label>
                  ))}
                </fieldset>
                <Field label="Verification (how you know it works)" value={findings.verification} onChange={(v) => setF({ verification: v })} />
                <Field label="Customer update" value={findings.customerUpdate} onChange={(v) => setF({ customerUpdate: v })} rows={5} placeholder="Impact, what we know, a safe workaround if any, the next step and when they will hear back." />
                <Field label="Internal escalation and next owner (if any)" value={findings.escalation} onChange={(v) => setF({ escalation: v })} rows={4} placeholder="Impact, environment, timestamps, request ids, reproduction, redacted evidence, suspected layer, what you tried, owner." />
              </form>
            )}

            {testOut && (
              <div className="mt-3 rounded-xl bg-bg px-3 py-2" data-testid="case-test-output">
                {testOut.infraError && <p className="text-[13px] text-repair">{testOut.infraError}</p>}
                {testOut.error && <pre className="whitespace-pre-wrap text-[12.5px] text-repair">{testOut.error}</pre>}
                {testOut.tests.map((t, i) => (
                  <p key={i} className={`text-[12.5px] ${t.passed ? 'text-pass' : 'text-repair'}`}>
                    {t.passed ? 'PASS' : 'FAIL'} · {t.hidden ? 'hidden check' : t.name}
                    {!t.passed && t.error ? ` · ${t.error}` : ''}
                    {!t.passed && !t.error && t.expected ? ` · expected ${t.expected}, got ${t.actual}` : ''}
                  </p>
                ))}
                {testOut.stdout && <pre className="mt-1 whitespace-pre-wrap font-mono text-[12px] text-muted">{testOut.stdout}</pre>}
              </div>
            )}
          </div>
        </section>
      </div>

      {!result && objective === undefined && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-accent" disabled={Boolean(busy) || findings.diagnosis === undefined || !findings.decision} onClick={submit} data-testid="case-submit">
            {busy === 'submit' ? 'Checking…' : 'Submit for review'}
          </button>
          <span className="text-[12.5px] text-muted">Needs a diagnosis and a decision (Findings tab). Objective checks run on submit.</span>
        </div>
      )}

      {!result && objective !== undefined && (
        <section className="rounded-2xl bg-surface px-4 py-3.5" data-testid="case-review">
          <p className="text-[14.5px] font-semibold">
            Review your work {objective === null ? '' : objective ? '· every objective check passes' : '· some objective checks fail'}
          </p>
          <p className="text-[13px] text-muted">Mark yourself honestly against what a strong answer includes. Self-marked points are labeled as such.</p>
          {(['resolution', 'verification', 'communication'] as const)
            .filter((k) => k !== 'verification' || objective === null)
            .map((k) => (
              <div key={k} className="mt-2">
                <p className="text-[13.5px] font-medium">{k === 'resolution' ? 'Resolution or escalation' : k === 'verification' ? 'Verification' : 'Communication'}: a strong answer…</p>
                <ul className="ml-4 list-disc text-[13px] text-ink-2">
                  {(c.lookFors[k] ?? []).map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
                <div className="flex gap-3 text-[13px]" role="radiogroup" aria-label={`Self-review: ${k}`}>
                  {([0, 0.5, 1] as const).map((v) => (
                    <label key={v} className="flex items-center gap-1">
                      <input type="radio" name={`self-${k}`} checked={self[k] === v} onChange={() => setSelf((s) => ({ ...s, [k]: v }))} />
                      {v === 0 ? 'Missing' : v === 0.5 ? 'Partly' : 'Fully'}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          <fieldset className="mt-3">
            <legend className="text-[13.5px] font-medium">Critical fails (any one fails the case)</legend>
            {CRITICAL_FAILS.map((x) => (
              <label key={x} className="flex items-start gap-2 text-[13px]">
                <input type="checkbox" checked={criticalSelf.includes(x)} onChange={(e) => setCriticalSelf((cs) => (e.target.checked ? [...cs, x] : cs.filter((y) => y !== x)))} />
                {x}
              </label>
            ))}
          </fieldset>
          <button type="button" className="btn btn-accent mt-3" onClick={finish} data-testid="case-finish">
            Save the result
          </button>
        </section>
      )}

      {result && (
        <section className="rounded-2xl bg-surface px-4 py-3.5" data-testid="case-result" data-passed={result.passed}>
          <p className="text-[16px] font-semibold">
            {result.total}/100 · {result.passed ? (assisted ? 'Passed (assisted: not independent evidence)' : 'Passed, independently') : 'Not passed yet'}
          </p>
          {result.critical.length > 0 && <p className="text-[13.5px] font-semibold text-repair">Critical: {result.critical.join(' · ')}</p>}
          <ul className="mt-1 text-[13px]">
            {result.lines.map((l) => (
              <li key={l.id}>
                {l.label}: {l.earned}/{l.points} <span className="text-muted">({l.how === 'auto' ? 'automatic' : l.how === 'self' ? 'self-review' : 'automatic + self-review'}) · {l.note}</span>
              </li>
            ))}
          </ul>
          {(c.lookFors.diagnosis?.length || c.lookFors.evidence?.length) && (
            <div className="mt-2">
              <p className="text-[13.5px] font-medium">What a strong answer also shows</p>
              <ul className="ml-4 list-disc text-[13px] text-ink-2">
                {[...(c.lookFors.diagnosis ?? []), ...(c.lookFors.evidence ?? [])].map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          )}
          {!result.passed && (
            <p className="mt-2 text-[13.5px]">
              Repair:{' '}
              {c.repair.lessonIds.map((id, i) => (
                <span key={id}>
                  {i ? ' · ' : ''}
                  <Link className="underline" href={`/learn/${id}`}>
                    {LESSON_BY_ID[id]?.title ?? id}
                  </Link>
                </span>
              ))}
              . This case comes back for a retest in two days.
            </p>
          )}
          <button type="button" className="btn btn-ghost mt-2" onClick={() => setShowSolution((s) => !s)}>
            {showSolution ? 'Hide' : 'Show'} the reference answer
          </button>
          {showSolution && <SolutionView c={c} />}
        </section>
      )}
    </div>
  )
}

function Field({ label, value, onChange, rows = 2, placeholder }: { label: string; value?: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  const id = `f-${label.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <div>
      <label htmlFor={id} className="text-[12.5px] font-medium">
        {label}
      </label>
      <textarea id={id} className="input !text-[13.5px]" rows={rows} value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

function SolutionView({ c }: { c: AppliedCase }) {
  return (
    <div className="mt-2 flex flex-col gap-2 text-[13.5px]" data-testid="case-solution">
      <Markdown text={c.solution.summary} />
      {c.solution.request && (
        <pre className="whitespace-pre-wrap rounded-lg bg-bg px-3 py-2 font-mono text-[12px]">{`${c.solution.request.method} ${c.solution.request.path}\n${Object.entries(c.solution.request.query ?? {})
          .map(([k, v]) => `?${k}=${v}`)
          .join('')}\n${Object.entries(c.solution.request.headers ?? {})
          .map(([k, v]) => `${k}: ${/auth|key|token/i.test(k) ? '<your key>' : v}`)
          .join('\n')}\n\n${c.solution.request.body ?? ''}`}</pre>
      )}
      {c.solution.query && <pre className="whitespace-pre-wrap rounded-lg bg-bg px-3 py-2 font-mono text-[12px]">{c.solution.query}</pre>}
      {Object.entries(c.solution.files ?? {}).map(([p, t]) => (
        <details key={p}>
          <summary className="cursor-pointer font-mono text-[12.5px]">{p}</summary>
          <pre className="max-h-[360px] overflow-auto rounded-lg bg-bg px-3 py-2 font-mono text-[12px]">{t}</pre>
        </details>
      ))}
      {c.solution.customerUpdate && (
        <div>
          <p className="label">Customer update</p>
          <Markdown text={c.solution.customerUpdate} />
        </div>
      )}
      {c.solution.escalation && (
        <div>
          <p className="label">Escalation</p>
          <Markdown text={c.solution.escalation} />
        </div>
      )}
    </div>
  )
}

/** An annotated worked interview: read it aloud, then mark it read (never graded, never independent evidence). */
function WorkedView({ c }: { c: AppliedCase }) {
  const { repo, today } = useReps()
  const key = caseKey(c.id)
  const s = repo.state<CaseState>(key)
  const read = (s?.attempts ?? []).length > 0
  return (
    <article className="mx-auto flex max-w-[820px] flex-col gap-3" data-testid="worked-case">
      <p className="label">
        {c.code} · Worked interview (synthetic example) · about {c.minutes} min
      </p>
      <h1 className="text-[22px] font-semibold">{c.title}</h1>
      <div className="rounded-2xl bg-surface px-4 py-3">
        <p className="label">The prompt</p>
        <Markdown className="text-[14px]" text={c.customerReport} />
      </div>
      {c.worked!.steps.map((st, i) => (
        <section key={i} className="rounded-2xl bg-surface px-4 py-3">
          <h2 className="text-[15px] font-semibold">
            {i + 1}. {st.heading}
          </h2>
          <Markdown className="text-[14px]" text={st.body} />
        </section>
      ))}
      <button
        type="button"
        className="btn btn-accent self-start"
        disabled={read}
        onClick={() => void repo.setState(key, { attempts: [{ date: today, mode: 'guided', assisted: true, elapsedSec: 0, score: 0, critical: [], objectivePassed: null, passed: false }] })}
      >
        {read ? 'Read' : 'I read it aloud'}
      </button>
    </article>
  )
}
