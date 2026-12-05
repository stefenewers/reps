'use client'

import { useEffect, useMemo, useState } from 'react'
import CodeEditor from '@/components/code-editor'
import { changedFiles, type LabFiles, type PytestResult } from '@/lib/live/lab'
import { getLabRunner, type LabResponse, type LabStatus } from '@/lib/live/lab-runner'
import { requestLabel, type LabRequest, type Repro } from '@/lib/live/requests'

type Tab = 'request' | 'code' | 'tests'

export function useLabStatus(): LabStatus {
  const [s, setS] = useState<LabStatus>('idle')
  useEffect(() => getLabRunner().onStatus(setS), [])
  return s
}

export function PythonStatus({ status }: { status: LabStatus }) {
  if (status === 'ready' || status === 'idle') return null
  return (
    <p className="text-[12.5px] text-muted" role="status" data-testid="lab-status">
      {status === 'loading' ? 'Starting Python in your browser (the first time takes up to a minute)…' : status === 'running' ? 'Running…' : 'Python stopped. Press the button again to restart it.'}
    </p>
  )
}

/** A response body as something readable: pretty JSON, and a count when it is a page of items. */
function Body({ text }: { text: string }) {
  let pretty = text
  let summary = ''
  try {
    const v = JSON.parse(text) as unknown
    pretty = JSON.stringify(v, null, 2)
    const list = Array.isArray(v) ? v : v && typeof v === 'object' && Array.isArray((v as { data?: unknown }).data) ? (v as { data: unknown[] }).data : null
    if (list) summary = `${list.length} item${list.length === 1 ? '' : 's'}${v && typeof v === 'object' && 'next_cursor' in v ? `, next_cursor: ${(v as { next_cursor: unknown }).next_cursor === null ? 'none' : 'yes'}` : ''}`
  } catch {
    /* not JSON: show as is */
  }
  return (
    <>
      {summary && (
        <p className="mt-1 text-[13px] font-semibold" data-testid="lab-response-summary">
          {summary}
        </p>
      )}
      <pre className="mono mt-1 max-h-[360px] overflow-auto whitespace-pre rounded-lg bg-bg px-3 py-2 text-[12px] leading-relaxed">{pretty || '(empty body)'}</pre>
    </>
  )
}

function RequestPanel({ repro, files }: { repro: Repro; files: LabFiles }) {
  const [req, setReq] = useState<LabRequest>(repro.requests[0] ?? { method: 'GET', path: '/', headers: {} })
  const [headersText, setHeadersText] = useState(() => Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\n'))
  const [envText, setEnvText] = useState(() => Object.entries(repro.env).map(([k, v]) => `${k}=${v}`).join('\n'))
  const [out, setOut] = useState<{ results: LabResponse[]; restarted: boolean } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const pick = (r: LabRequest) => {
    setReq(r)
    setHeadersText(Object.entries(r.headers).map(([k, v]) => `${k}: ${v}`).join('\n'))
    setOut(null)
  }
  const send = async (restart = false) => {
    setBusy(true)
    setError('')
    try {
      const headers = Object.fromEntries(
        headersText
          .split('\n')
          .map((l) => l.split(/:([\s\S]*)/).map((x) => x.trim()))
          .filter(([k]) => k)
          .map(([k, v]) => [k, v ?? ''])
      )
      const env = Object.fromEntries(
        envText
          .split('\n')
          .map((l) => l.split(/=([\s\S]*)/).map((x) => x.trim()))
          .filter(([k]) => k)
      )
      setOut(await getLabRunner().request(files, { ...req, headers, env, restart }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const last = out?.results.at(-1)
  const counts = out && out.results.length > 1 ? Object.entries(out.results.reduce<Record<number, number>>((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {})) : null

  return (
    <div className="flex flex-col gap-3" data-testid="lab-request">
      <p className="text-[13px] text-ink-2">The service is running here with its demo data. Send the customer&apos;s request and look at what comes back. After you change the code, send it again: the server restarts with your change.</p>
      {repro.requests.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {repro.requests.map((r, i) => (
            <button key={i} type="button" className={`rounded-full px-3 py-1 text-left text-[12px] font-medium mono ${JSON.stringify(r) === JSON.stringify(req) ? 'bg-ink text-bg' : 'bg-surface-2 hover:bg-line'}`} onClick={() => pick(r)}>
              {i + 1}. {requestLabel(r)}
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <select className="input !w-auto" value={req.method} aria-label="Method" onChange={(e) => setReq({ ...req, method: e.target.value })}>
          {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <input className="input mono min-w-0 flex-1 text-[13px]" value={req.path} aria-label="Path" spellCheck={false} onChange={(e) => setReq({ ...req, path: e.target.value })} />
        <button type="button" className="btn btn-accent" disabled={busy || !req.path.startsWith('/')} onClick={() => void send()} data-testid="lab-send">
          {busy ? 'Sending…' : req.repeat && req.repeat > 1 ? `Send ×${req.repeat}` : 'Send'}
        </button>
      </div>
      <details className="text-[13px]">
        <summary className="cursor-pointer text-muted">
          Headers{req.body !== undefined ? ' and body' : ''}
          {Object.keys(repro.env).length ? ' · server setting' : ''}
        </summary>
        <label className="mt-2 block text-[12px] text-muted" htmlFor="lab-headers">
          Headers, one per line
        </label>
        <textarea id="lab-headers" className="input mono mt-1 min-h-[60px] w-full text-[12.5px]" spellCheck={false} value={headersText} onChange={(e) => setHeadersText(e.target.value)} />
        <label className="mt-2 block text-[12px] text-muted" htmlFor="lab-body">
          Body
        </label>
        <textarea id="lab-body" className="input mono mt-1 min-h-[60px] w-full text-[12.5px]" spellCheck={false} value={req.body ?? ''} onChange={(e) => setReq({ ...req, body: e.target.value || undefined })} />
        <label className="mt-2 block text-[12px] text-muted" htmlFor="lab-env">
          Server settings, one per line (NAME=value)
        </label>
        <textarea id="lab-env" className="input mono mt-1 min-h-[40px] w-full text-[12.5px]" spellCheck={false} value={envText} onChange={(e) => setEnvText(e.target.value)} />
        <label className="mt-2 flex items-center gap-2 text-[12.5px]">
          Send it
          <input type="number" min={1} max={500} className="input !w-20" value={req.repeat ?? 1} onChange={(e) => setReq({ ...req, repeat: Math.max(1, Number(e.target.value) || 1) })} />
          times
        </label>
        <button type="button" className="btn btn-sm mt-2" disabled={busy} onClick={() => void send(true)}>
          Restart the server and send (fresh demo data)
        </button>
      </details>
      {error && (
        <p className="rounded-lg bg-repair-soft px-3 py-2 text-[13px] text-repair" role="alert">
          {error}
        </p>
      )}
      {last && (
        <div className="rounded-xl bg-surface px-3.5 py-3" data-testid="lab-response">
          <p className="text-[13px]">
            <span className={`font-semibold ${last.status >= 400 ? 'text-repair' : 'text-pass'}`} data-testid="lab-response-status">
              {last.status}
            </span>
            <span className="text-muted"> · {last.ms} ms{out?.restarted ? ' · server (re)started with demo data' : ''}</span>
          </p>
          {counts && <p className="mt-1 text-[13px]">Answers: {counts.map(([s, n]) => `${n} × ${s}`).join(', ')} (the last one is shown)</p>}
          <details className="mt-1 text-[12.5px]">
            <summary className="cursor-pointer text-muted">Response headers</summary>
            <pre className="mono mt-1 whitespace-pre-wrap text-[12px]">{Object.entries(last.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}</pre>
          </details>
          <Body text={last.body} />
          {last.logs.length > 0 && (
            <>
              <p className="label mt-2">Server log</p>
              <pre className="mono mt-1 max-h-[160px] overflow-auto whitespace-pre text-[11.5px] text-ink-2">{last.logs.join('\n')}</pre>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function CodePanel({ files, start, onChange }: { files: LabFiles; start: LabFiles; onChange: (path: string, text: string) => void }) {
  const paths = useMemo(() => Object.keys(files).sort((a, b) => (a.startsWith('app/') === b.startsWith('app/') ? a.localeCompare(b) : a.startsWith('app/') ? -1 : 1)), [files])
  const [open, setOpen] = useState(() => paths.find((p) => p === 'app/main.py') ?? paths[0])
  const [newName, setNewName] = useState('')
  const changed = new Set(changedFiles(start, files))
  return (
    <div className="grid min-w-0 gap-3 md:grid-cols-[190px_minmax(0,1fr)]" data-testid="lab-code">
      <nav aria-label="Files" className="flex max-h-[520px] flex-col overflow-auto text-[12.5px]">
        {paths.map((p) => (
          <button key={p} type="button" className={`mono truncate rounded-md px-2 py-1 text-left ${p === open ? 'bg-ink text-bg' : 'hover:bg-surface-2'}`} onClick={() => setOpen(p)} title={p}>
            {p}
            {changed.has(p) && <span className={p === open ? 'text-bg' : 'text-accent'}> ●</span>}
          </button>
        ))}
        <form
          className="mt-2 flex gap-1"
          onSubmit={(e) => {
            e.preventDefault()
            const name = newName.trim().replace(/^\/+/, '')
            if (!/^tests\/test_\w+\.py$/.test(name) || files[name] !== undefined) return
            onChange(name, '# Your tests. The fixtures in tests/conftest.py (client and the rest) work here too.\n\n')
            setOpen(name)
            setNewName('')
          }}
        >
          <input className="input mono min-w-0 flex-1 !py-1 text-[11.5px]" placeholder="tests/test_mine.py" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="New test file" />
        </form>
      </nav>
      <div className="min-w-0">
        <div className="mb-1 flex items-center gap-2">
          <p className="mono min-w-0 flex-1 truncate text-[12.5px] text-muted">{open}</p>
          {changed.has(open) && start[open] !== undefined && (
            <button type="button" className="btn btn-sm" onClick={() => onChange(open, start[open])}>
              Undo my changes to this file
            </button>
          )}
        </div>
        <CodeEditor key={open} value={files[open] ?? ''} onChange={(v) => onChange(open, v)} ariaLabel={open} minHeight={420} assist={false} />
      </div>
    </div>
  )
}

function TestsPanel({ files }: { files: LabFiles }) {
  const [res, setRes] = useState<PytestResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async () => {
    setBusy(true)
    setError('')
    try {
      setRes(await getLabRunner().pytest(files))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const failed = res?.tests.filter((t) => t.outcome === 'failed' || t.outcome === 'error') ?? []
  const passed = res?.tests.filter((t) => t.outcome === 'passed').length ?? 0
  return (
    <div className="flex flex-col gap-3" data-testid="lab-tests">
      <p className="text-[13px] text-ink-2">Runs every test in tests/, including any you add. Add your regression test in the Code tab (for example at the bottom of a file in tests/), then run them here.</p>
      <button type="button" className="btn btn-accent self-start" onClick={() => void run()} disabled={busy} data-testid="lab-run-tests">
        {busy ? 'Running…' : 'Run all tests'}
      </button>
      {error && (
        <p className="rounded-lg bg-repair-soft px-3 py-2 text-[13px] text-repair" role="alert">
          {error}
        </p>
      )}
      {res && (
        <div data-testid="lab-test-results">
          <p className={`text-[14px] font-semibold ${failed.length ? 'text-repair' : 'text-pass'}`}>
            {passed} passed{failed.length ? `, ${failed.length} failed` : ''}
          </p>
          {failed.map((t) => (
            <details key={t.id} className="mt-2 rounded-lg bg-surface px-3 py-2" open={failed.length === 1}>
              <summary className="mono cursor-pointer text-[12.5px]">{t.id}</summary>
              <pre className="mono mt-1 max-h-[300px] overflow-auto whitespace-pre text-[11.5px]">{t.message}</pre>
            </details>
          ))}
          {!res.tests.length && <pre className="mono mt-1 max-h-[300px] overflow-auto whitespace-pre text-[11.5px]">{res.out}</pre>}
        </div>
      )}
    </div>
  )
}

/** The service, its code and its tests, all in the browser. */
export default function LabWorkspace({ repro, files, start, onChange }: { repro: Repro; files: LabFiles; start: LabFiles; onChange: (path: string, text: string) => void }) {
  const [tab, setTab] = useState<Tab>('request')
  const status = useLabStatus()
  const n = changedFiles(start, files).length
  const TABS: [Tab, string][] = [
    ['request', 'Try the request'],
    ['code', `Code${n ? ` · ${n} changed` : ''}`],
    ['tests', 'Run tests']
  ]
  return (
    <section className="rounded-2xl bg-surface px-4 py-3.5" data-testid="lab-workspace" aria-label="The service">
      <div role="tablist" className="flex flex-wrap gap-1">
        {TABS.map(([t, label]) => (
          <button key={t} role="tab" type="button" aria-selected={tab === t} className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${tab === t ? 'bg-ink text-bg' : 'hover:bg-surface-2'}`} onClick={() => setTab(t)} data-testid={`lab-tab-${t}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3">
        <PythonStatus status={status} />
        <div className={tab === 'request' ? '' : 'hidden'}>
          <RequestPanel repro={repro} files={files} />
        </div>
        {tab === 'code' && <CodePanel files={files} start={start} onChange={onChange} />}
        <div className={tab === 'tests' ? '' : 'hidden'}>
          <TestsPanel files={files} />
        </div>
      </div>
    </section>
  )
}
