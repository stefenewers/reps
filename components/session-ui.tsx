'use client'

import { useState, type ReactNode } from 'react'
import { IconCheck, IconX } from '@/components/icons'

/**
 * Shared pieces for the timed sessions (live debugging, four-level builds): the sticky bar with the clock, a command
 * block with a copy button, a two-step confirm for actions that end an attempt, and a readable test-results panel.
 */

/** Sticky under the mobile header (h-14), at the top on desktop. */
export function SessionBar({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <div className="sticky top-14 z-20 -mx-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-bg/95 px-3 py-2.5 backdrop-blur-md lg:top-0" data-testid={testId}>
      {children}
    </div>
  )
}

export function Clock({ elapsed, minutes, testId }: { elapsed: number; minutes: number; testId?: string }) {
  const over = elapsed > minutes * 60
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  return (
    <span className={`num inline-flex h-7 items-center rounded-md px-2 text-[13.5px] font-semibold ${over ? 'bg-repair-soft text-repair' : 'bg-surface-2 text-ink'}`} data-testid={testId} title={over ? 'Over time: keep going, it is scored' : undefined}>
      {fmt(elapsed)} <span className="ml-1 font-normal text-muted">/ {minutes}:00</span>
    </span>
  )
}

/** Commands to run in a terminal, with a copy button. Lines after `#` are comments and are not copied. */
export function CommandBlock({ lines, title }: { lines: string[]; title?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lines.map((l) => l.replace(/\s+#.*$/, '')).join('\n'))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard blocked: the text is still selectable */
    }
  }
  return (
    <div className="overflow-hidden rounded-xl bg-shell text-shell-ink">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
        <span className="text-[11.5px] font-medium uppercase tracking-wide text-shell-muted">{title ?? 'Terminal'}</span>
        <button type="button" className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[12px] text-shell-muted hover:bg-white/10 hover:text-shell-ink" onClick={copy}>
          {copied ? (
            <>
              <IconCheck size={13} /> Copied
            </>
          ) : (
            'Copy'
          )}
        </button>
      </div>
      <pre className="mono overflow-x-auto px-3 py-2.5 text-[12.5px] leading-relaxed">
        {lines.map((l, i) => {
          const at = l.search(/\s+#/)
          return (
            <span key={i} className="block">
              {at < 0 ? l : l.slice(0, at)}
              {at >= 0 && <span className="text-shell-faint">{l.slice(at)}</span>}
            </span>
          )
        })}
      </pre>
    </div>
  )
}

/** A button that asks once before an action that ends the attempt. */
export function ConfirmButton({ label, confirm, question, onConfirm, disabled, className = 'btn btn-accent', testId }: { label: ReactNode; confirm: string; question: string; onConfirm: () => void; disabled?: boolean; className?: string; testId?: string }) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button type="button" className={className} disabled={disabled} onClick={() => setAsking(true)} data-testid={testId}>
        {label}
      </button>
    )
  return (
    <span className="inline-flex flex-wrap items-center gap-2" role="group" aria-label={question}>
      <span className="text-[13px] text-ink-2">{question}</span>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAsking(false)}>
        Keep going
      </button>
      <button type="button" className="btn btn-sm btn-accent" disabled={disabled} autoFocus onClick={() => (setAsking(false), onConfirm())} data-testid={testId ? `${testId}-confirm` : undefined}>
        {confirm}
      </button>
    </span>
  )
}

/** Split a Python list or tuple repr at its top-level commas: "[1, 'a,b', (2, 3)]" -> ["1", "'a,b'", "(2, 3)"]. */
export function splitTopLevel(repr: string): string[] | null {
  const s = repr.trim()
  if (!/^[[(]/.test(s) || !/[\])]$/.test(s)) return null
  const body = s.slice(1, -1)
  const out: string[] = []
  let depth = 0
  let quote = ''
  let start = 0
  for (let i = 0; i < body.length; i++) {
    const c = body[i]
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = ''
    } else if (c === "'" || c === '"') quote = c
    else if ('([{'.includes(c)) depth++
    else if (')]}'.includes(c)) depth--
    else if (c === ',' && depth === 0) {
      out.push(body.slice(start, i).trim())
      start = i + 1
    }
  }
  const last = body.slice(start).trim()
  if (last) out.push(last)
  return out
}

export interface ShownTest {
  passed: boolean
  hidden: boolean
  call: string | null
  name: string
  expected: string | null
  actual: string | null
  error: string | null
}

/** One failing visible test. A `play(Cls, [ops])` call is shown as a table: each operation, what it should return, what it returned. */
function FailedTest({ t, n }: { t: ShownTest; n: number }) {
  const m = t.call?.match(/^play\(\s*(\w+)\s*,\s*([\s\S]*)\)$/)
  const ops = m ? splitTopLevel(m[2]) : null
  const want = t.expected ? splitTopLevel(t.expected) : null
  const got = !t.error && t.actual ? splitTopLevel(t.actual) : null
  const table = ops && want && ops.length === want.length
  return (
    <li className="overflow-hidden rounded-xl bg-bg shadow-[0_0_0_1px_var(--line)]">
      <p className="flex items-center gap-2 border-b border-line bg-repair-soft/60 px-3 py-1.5 text-[12.5px] font-semibold text-repair">
        <IconX size={13} /> Test {n} failed
        {t.error && <span className="mono min-w-0 truncate font-normal">{t.error}</span>}
      </p>
      {table ? (
        <div className="overflow-x-auto">
          <table className="mono w-full text-[12px]">
            <thead>
              <tr className="text-left text-muted">
                <th className="px-3 py-1 font-medium">{m![1]} call</th>
                <th className="px-3 py-1 font-medium">expected</th>
                <th className="px-3 py-1 font-medium">got</th>
              </tr>
            </thead>
            <tbody>
              {ops!.map((op, i) => {
                const bad = !got || got[i] !== want![i]
                return (
                  <tr key={i} className={bad ? 'bg-repair-soft/40' : ''}>
                    <td className="whitespace-nowrap px-3 py-0.5">{op.replace(/^\(\s*'(\w+)',\s*/, '$1(').replace(/,?\s*\)$/, ')')}</td>
                    <td className="whitespace-nowrap px-3 py-0.5">{want![i]}</td>
                    <td className={`whitespace-nowrap px-3 py-0.5 ${bad ? 'font-semibold text-repair' : 'text-muted'}`}>{got ? (got[i] ?? '—') : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mono flex flex-col gap-1 px-3 py-2 text-[12px]">
          <code className="break-all">{t.call ?? t.name}</code>
          <span>
            <span className="text-muted">expected </span>
            <code className="break-all">{t.expected}</code>
          </span>
          <span>
            <span className="text-muted">got </span>
            <code className="break-all text-repair">{t.error ?? t.actual}</code>
          </span>
        </div>
      )}
    </li>
  )
}

/** Summary line, then failing visible tests in full; passing ones and hidden ones as counts. */
export function TestResults({ results, testId }: { results: ShownTest[]; testId?: string }) {
  const [all, setAll] = useState(false)
  const visible = results.map((t, i) => ({ t, n: i + 1 })).filter(({ t }) => !t.hidden)
  const hidden = results.filter((t) => t.hidden)
  const passed = results.filter((t) => t.passed).length
  const green = passed === results.length
  const failed = visible.filter(({ t }) => !t.passed)
  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-[13px] ${green ? 'bg-pass-soft text-green-ink' : 'bg-surface'}`}>
        <span className="font-semibold">
          {passed} of {results.length} tests pass
        </span>
        <span className="flex flex-wrap gap-1" aria-hidden="true">
          {results.map((t, i) => (
            <span key={i} className={`h-2 w-2 rounded-full ${t.passed ? 'bg-pass' : 'bg-repair'}`} />
          ))}
        </span>
        {hidden.length > 0 && (
          <span className="text-muted">
            hidden: {hidden.filter((t) => t.passed).length}/{hidden.length}
          </span>
        )}
      </div>
      {failed.length > 0 && (
        <ul className="flex flex-col gap-2">
          {(all ? failed : failed.slice(0, 3)).map(({ t, n }) => (
            <FailedTest key={n} t={t} n={n} />
          ))}
        </ul>
      )}
      {failed.length > 3 && (
        <button type="button" className="btn btn-sm btn-ghost self-start" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show ${failed.length - 3} more failing tests`}
        </button>
      )}
      {visible.some(({ t }) => t.passed) && (
        <p className="flex flex-wrap items-center gap-x-2 text-[12.5px] text-muted">
          <IconCheck size={13} className="text-pass" />
          Passing: {visible.filter(({ t }) => t.passed).map(({ n }) => `test ${n}`).join(', ')}
        </p>
      )}
      {/* plain-text summary of failures for screen readers and the old ✓/✗ assertions */}
      <p className="sr-only">{results.map((t) => (t.passed ? '✓' : '✗')).join(' ')}</p>
    </div>
  )
}
