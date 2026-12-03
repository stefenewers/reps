import type { ApiDraft, AppliedCase } from '@/data/applied/types'
import type { TestCase } from '@/lib/types'

/**
 * Builds the Python a case run starts with: mount the case's files (learner edits over the starters) and datasets,
 * then bind REQUEST / QUERY. The same string runs in the browser worker and in the local verifier
 * (scripts/verify-applied.ts), so a check passes in one exactly when it passes in the other.
 */

/** JSON text is a valid Python string literal once JSON-encoded again. */
const pyStr = (s: string) => JSON.stringify(s)

/** The files a run mounts: every case file, with the learner's (or canonical) text over editable ones. */
export function mountFiles(c: AppliedCase, overrides: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of c.files ?? []) out[f.path] = f.editable && overrides[f.path] !== undefined ? overrides[f.path] : f.text
  for (const [path, text] of Object.entries(overrides)) if (!(path in out)) out[path] = text
  return out
}

export function normalizeRequest(r?: ApiDraft): ApiDraft {
  return { method: (r?.method ?? 'GET').toUpperCase(), path: r?.path ?? '/', query: r?.query ?? {}, headers: r?.headers ?? {}, body: r?.body ?? '' }
}

export function casePrelude(c: AppliedCase, opts: { files?: Record<string, string>; request?: ApiDraft; query?: string } = {}): string {
  const files = mountFiles(c, opts.files)
  const datasets = c.sql?.datasets ?? {}
  return [
    'import json as _j',
    `case_run(_j.loads(${pyStr(JSON.stringify(files))}), _j.loads(${pyStr(JSON.stringify(datasets))}))`,
    `REQUEST = _j.loads(${pyStr(JSON.stringify(normalizeRequest(opts.request ?? c.api?.start)))})`,
    `QUERY = ${pyStr(opts.query ?? c.sql?.starter ?? '')}`,
    ''
  ].join('\n')
}

/** Send one request from the API playground: prints the response as JSON. */
export function apiCallCode(c: AppliedCase, request: ApiDraft, files?: Record<string, string>): string {
  return `${casePrelude(c, { files, request })}print(_j.dumps(api_send(REQUEST)))\n`
}

/** Run the learner's SQL against the case dataset (read-only: only SELECT / WITH). Prints rows as JSON. */
export function sqlCallCode(c: AppliedCase, query: string): string {
  return `${casePrelude(c, { query })}
_q = QUERY.strip().lower()
if not (_q.startswith('select') or _q.startswith('with')):
    raise ValueError('Investigation queries are read-only: start with SELECT or WITH.')
import sqlite3 as _s
_con = _s.connect(':memory:')
_con.executescript(${pyStr(c.sql?.datasets[c.sql.dataset] ?? '')})
_cur = _con.execute(QUERY)
print(_j.dumps({'columns': [d[0] for d in (_cur.description or [])], 'rows': [list(r) for r in _cur.fetchmany(200)]}))
`
}

/** Every check a submission must pass: the case checks, plus each progressive stage's checks up to `stage` (inclusive). */
export function checksFor(c: AppliedCase, stage?: number): TestCase[] {
  if (!c.stages?.length) return c.checks
  const upTo = stage === undefined ? c.stages.length - 1 : stage
  return [...c.checks, ...c.stages.slice(0, upTo + 1).flatMap((s) => s.checks)]
}
