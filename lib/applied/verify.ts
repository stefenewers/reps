import { CRITICAL_FAILS, type AppliedCase } from '@/data/applied/types'
import { casePrelude, checksFor } from '@/lib/applied/run'
import type { Lesson } from '@/data/course/types'
import type { Exercise } from '@/lib/types'

/**
 * Structural checks for applied content (pure; scripts/verify-applied.ts adds the Python runs).
 * Returns human-readable problems; empty means OK.
 */
export function caseProblems(
  cases: AppliedCase[],
  ctx: { unitIds: Set<string>; lessonIds: Set<string>; repIds: Set<string> }
): string[] {
  const out: string[] = []
  const ids = new Set<string>()
  const codes = new Set<string>()
  for (const c of cases) {
    const p = (m: string) => out.push(`${c.code} ${c.id}: ${m}`)
    if (ids.has(c.id)) p('duplicate id')
    if (codes.has(c.code)) p('duplicate code')
    ids.add(c.id)
    codes.add(c.code)
    if (!/^[a-z0-9-]+$/.test(c.id)) p('id must be kebab-case')
    for (const u of c.unitIds) if (!ctx.unitIds.has(u)) p(`unknown unit ${u}`)
    if (!c.unitIds.length) p('no unit')
    for (const l of c.repair.lessonIds) if (!ctx.lessonIds.has(l)) p(`repair lesson ${l} does not exist`)
    for (const r of c.repair.repIds ?? []) if (!ctx.repIds.has(r)) p(`repair rep ${r} does not exist`)
    if (!c.repair.lessonIds.length) p('repair needs at least one lesson')
    const ev = new Set(c.evidence.map((e) => e.id))
    if (ev.size !== c.evidence.length) p('duplicate evidence id')
    for (const k of c.keyEvidence) if (!ev.has(k)) p(`key evidence ${k} is not in the case`)
    if (!c.worked && c.kind !== 'build' && !c.keyEvidence.length) p('no key evidence')
    if (c.diagnosis.answer < 0 || c.diagnosis.answer >= c.diagnosis.options.length) p('diagnosis answer out of range')
    if (c.diagnosis.options.length < 3) p('diagnosis needs at least 3 options')
    if (!c.decisions.length) p('no acceptable decision')
    if (!c.deliverables.length) p('no deliverables')
    if (c.minutes < 5 || c.minutes > 120) p(`minutes ${c.minutes} out of range`)
    for (const s of c.secrets ?? []) {
      for (const t of [c.solution.customerUpdate, c.solution.escalation, c.solution.summary]) if (t?.includes(s)) p(`the solution leaks the secret ${s}`)
    }
    if (c.api && !c.files?.some((f) => f.path === '_server.py' && f.hidden)) p('API case needs a hidden _server.py')
    if (c.sql && !c.sql.datasets[c.sql.dataset]) p('sql dataset missing')
    if (c.sql && !c.solution.query) p('sql case needs solution.query')
    if (c.api && !c.solution.request && !c.files?.some((f) => f.editable)) p('API case needs solution.request or editable client files')
    for (const f of c.files ?? []) if (f.editable && f.hidden) p(`${f.path} cannot be both editable and hidden`)
    for (const path of Object.keys(c.solution.files ?? {})) if (!c.files?.some((f) => f.path === path && f.editable)) p(`solution file ${path} is not an editable case file`)
    const objective = checksFor(c).length > 0
    if ((c.kind === 'codebase' || c.kind === 'build' || c.kind === 'sql') && !objective) p(`${c.kind} case needs objective checks`)
    if (c.stages && c.kind !== 'build') p('stages only on builds')
    if (c.kind === 'build' && (c.stages?.length ?? 0) < 3) p('a progressive build needs at least 3 stages')
    for (const crit of Object.keys(c.lookFors)) if (!['diagnosis', 'evidence', 'resolution', 'verification', 'communication', 'time'].includes(crit)) p(`unknown criterion ${crit}`)
    if (!c.lookFors.communication?.length && !c.worked) p('lookFors.communication is empty')
  }
  void CRITICAL_FAILS
  return out
}

/** Python jobs: the canonical answer must pass every check; the starter must fail at least one (so the case tests something). */
export function caseJobs(cases: AppliedCase[]): { id: string; code: string; tests: Exercise['tests']; expect: 'pass' | 'fail' }[] {
  const jobs: { id: string; code: string; tests: Exercise['tests']; expect: 'pass' | 'fail' }[] = []
  for (const c of cases) {
    const checks = checksFor(c)
    if (!checks.length) continue
    jobs.push({
      id: `${c.id}#solution`,
      code: casePrelude(c, { files: c.solution.files, request: c.solution.request, query: c.solution.query }),
      tests: checks,
      expect: 'pass'
    })
    jobs.push({ id: `${c.id}#starter`, code: casePrelude(c, {}), tests: checks, expect: 'fail' })
    // Progressive builds: the canonical solution passes every stage cumulatively; each stage adds at least one failing check for the starter.
    for (let i = 0; i < (c.stages?.length ?? 0); i++) {
      jobs.push({ id: `${c.id}#stage${i + 1}`, code: casePrelude(c, { files: c.solution.files }), tests: checksFor(c, i), expect: 'pass' })
    }
  }
  return jobs
}

export function lessonProblems(lessons: Lesson[]): string[] {
  const out: string[] = []
  for (const l of lessons) {
    const p = (m: string) => out.push(`${l.id}: ${m}`)
    if (!l.sections.length) p('no sections')
    if (!l.mistakes.length) p('no common mistakes')
    if (!l.checks?.length) p('no checks')
    if (!l.minutes) p('no reading estimate')
    for (const r of l.resources ?? []) if (!/^https:\/\//.test(r.url)) p(`resource url ${r.url} is not https`)
  }
  return out
}
