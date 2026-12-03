import { RUBRIC, type AppliedCase, type CaseAttempt, type CaseState, type Criterion, type Findings } from '@/data/applied/types'

/**
 * The 100-point case score. Deterministic where the case allows it, self-review where judgment is needed, and every
 * part is labeled so a self-marked point never passes for an objective one.
 * - diagnosis 25: the picked root cause (auto).
 * - evidence 20: share of the key evidence cited (auto); citing nothing scores 0.
 * - resolution 20: 10 for an acceptable decision (auto, 10 for the best one, 6 for another acceptable one) + 10 self-review.
 * - verification 15: the objective checks pass (auto) when the case has checks; else self-review.
 * - communication 15: self-review against the case's look-fors.
 * - time 5: within the case minutes 5, within 1.5× 3, else 0 (auto).
 * Pass: 80+, no critical fail, objective checks passed (when any). Independent credit only when not assisted.
 */

export type SelfMarks = Partial<Record<Criterion, 0 | 0.5 | 1>>

export interface ScoreLine {
  id: Criterion
  label: string
  points: number
  earned: number
  how: 'auto' | 'self' | 'mixed'
  note: string
}

export interface CaseScore {
  lines: ScoreLine[]
  total: number
  critical: string[]
  passed: boolean
}

export function scoreCase(
  c: AppliedCase,
  f: Findings,
  opts: { objectivePassed: boolean | null; elapsedSec: number; self: SelfMarks; criticalSelf: string[]; replyText?: string }
): CaseScore {
  const pts = (id: Criterion) => RUBRIC.find((r) => r.id === id)!.points
  const lines: ScoreLine[] = []
  const diagRight = f.diagnosis === c.diagnosis.answer
  lines.push({ id: 'diagnosis', label: 'Diagnosis', points: pts('diagnosis'), earned: diagRight ? pts('diagnosis') : 0, how: 'auto', note: diagRight ? 'Right root cause.' : `The root cause: ${c.diagnosis.options[c.diagnosis.answer]}` })

  const cited = new Set(f.evidenceIds ?? [])
  const key = c.keyEvidence
  const hit = key.filter((k) => cited.has(k)).length
  const evidence = key.length ? Math.round((pts('evidence') * hit) / key.length) : cited.size ? pts('evidence') : 0
  lines.push({ id: 'evidence', label: 'Investigation and evidence', points: pts('evidence'), earned: evidence, how: 'auto', note: key.length ? `${hit} of ${key.length} key evidence items cited (${key.join(', ')}).` : 'Evidence cited.' })

  const di = f.decision ? c.decisions.indexOf(f.decision) : -1
  const decisionPts = di === 0 ? 10 : di > 0 ? 6 : 0
  const resolutionSelf = Math.round((opts.self.resolution ?? 0) * 10)
  lines.push({ id: 'resolution', label: 'Resolution or escalation', points: pts('resolution'), earned: decisionPts + resolutionSelf, how: 'mixed', note: `${di === 0 ? 'Best decision' : di > 0 ? 'Acceptable decision' : 'Decision does not fit'} (${decisionPts}/10, auto) + self-review ${resolutionSelf}/10.` })

  const verification = opts.objectivePassed === null ? Math.round((opts.self.verification ?? 0) * pts('verification')) : opts.objectivePassed ? pts('verification') : 0
  lines.push({ id: 'verification', label: 'Verification', points: pts('verification'), earned: verification, how: opts.objectivePassed === null ? 'self' : 'auto', note: opts.objectivePassed === null ? 'Self-review: did you verify?' : opts.objectivePassed ? 'Every check passes.' : 'Some checks still fail.' })

  const comm = Math.round((opts.self.communication ?? 0) * pts('communication'))
  lines.push({ id: 'communication', label: 'Communication and product understanding', points: pts('communication'), earned: comm, how: 'self', note: 'Self-review against the look-fors.' })

  const limit = c.minutes * 60
  const time = opts.elapsedSec <= limit ? 5 : opts.elapsedSec <= limit * 1.5 ? 3 : 0
  lines.push({ id: 'time', label: 'Time management', points: pts('time'), earned: time, how: 'auto', note: `${Math.round(opts.elapsedSec / 60)} of ${c.minutes} minutes.` })

  const critical = [...opts.criticalSelf]
  const reply = `${opts.replyText ?? ''}\n${f.customerUpdate ?? ''}\n${f.escalation ?? ''}`
  for (const s of c.secrets ?? []) if (s && reply.includes(s)) critical.push(`Exposed a secret in the reply (${s.slice(0, 4)}…)`)
  const evIds = new Set(c.evidence.map((e) => e.id))
  for (const id of cited) if (!evIds.has(id)) critical.push(`Cited evidence that does not exist (${id})`)

  const total = lines.reduce((n, l) => n + l.earned, 0)
  const passed = total >= 80 && critical.length === 0 && opts.objectivePassed !== false
  return { lines, total, critical, passed }
}

/** The case's attempts and whether it has an independent (cold, unassisted) pass. */
export function caseStatus(state: CaseState | undefined) {
  const attempts = state?.attempts ?? []
  const independent = attempts.filter((a) => a.passed && a.mode === 'independent' && !a.assisted)
  return {
    attempts,
    tried: attempts.length > 0,
    passed: attempts.some((a) => a.passed),
    independentPass: independent.length > 0,
    best: attempts.reduce((n, a) => Math.max(n, a.score), 0),
    lastDate: attempts.at(-1)?.date
  }
}

export const caseKey = (id: string) => `case:${id}`
export const mockKey = (id: string) => `casemock:${id}`

export type { CaseAttempt }
