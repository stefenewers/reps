/**
 * Live debugging in the browser: the practice service's files, the planted bug, and the three checks `reps.py check`
 * used to run on the laptop, now run in Pyodide (public/python/lab-worker.js).
 */

export type LabFiles = Record<string, string>

export interface LabBundle {
  /** The lab as committed: app/, tests/, pytest.ini. */
  files: LabFiles
  /** Each bug's hidden checks, by bug id. */
  hidden: Record<string, string>
}

export interface Patch {
  file: string
  find: string
  replace: string
}

export const HIDDEN_PATH = 'tests/test_zz_reps_hidden.py'

/** The lab with the bug planted. Throws if the code to replace is missing or ambiguous (a broken bug definition). */
export function plant(files: LabFiles, patch: Patch[]): LabFiles {
  const out = { ...files }
  for (const p of patch) {
    const text = out[p.file]
    if (text === undefined) throw new Error(`The bug edits ${p.file}, which the lab does not have.`)
    if (text.split(p.find).length !== 2) throw new Error(`Could not plant the bug in ${p.file}.`)
    out[p.file] = text.replace(p.find, () => p.replace)
  }
  return out
}

/** Files the learner changed, compared with the session's starting point (the lab with the bug planted). */
export function changedFiles(start: LabFiles, current: LabFiles): string[] {
  return Object.keys({ ...start, ...current })
    .filter((f) => start[f] !== current[f])
    .sort()
}

export interface PytestResult {
  code: number
  out: string
  tests: { id: string; outcome: 'passed' | 'failed' | 'error' | 'skipped'; message: string }[]
}

export interface CheckResult {
  /** The hidden checks pass on the learner's code. */
  fixed: boolean
  /** The learner's whole suite passes. */
  suite: boolean
  /** The learner's tests fail on the original code with the bug planted: a test that would have caught it. */
  regression: boolean
  /** Names of the hidden checks that failed (names only). */
  hiddenFailed: string[]
  /** The learner's failing tests, with their messages. */
  suiteFailed: { id: string; message: string }[]
}

type RunPytest = (files: LabFiles, args?: string[]) => Promise<PytestResult>

const isTest = (f: string) => f.startsWith('tests/')

/** The three checks, in the same order and with the same meaning as `python reps.py check`. */
export async function checkFix(run: RunPytest, opts: { original: LabFiles; current: LabFiles; patch: Patch[]; hidden: string }): Promise<CheckResult> {
  const { original, current, patch, hidden } = opts
  const h = await run({ ...current, [HIDDEN_PATH]: hidden }, [HIDDEN_PATH])
  const s = await run(current)
  // The learner's tests against the original app with the bug planted: at least one must fail.
  const tests = Object.fromEntries(Object.entries(current).filter(([f]) => isTest(f) && f !== HIDDEN_PATH))
  const base = Object.fromEntries(Object.entries(original).filter(([f]) => !isTest(f)))
  const r = await run({ ...plant(base, patch.filter((p) => !isTest(p.file))), ...tests })
  return {
    fixed: h.code === 0,
    suite: s.code === 0,
    regression: r.code !== 0,
    hiddenFailed: h.tests.filter((t) => t.outcome !== 'passed' && t.outcome !== 'skipped').map((t) => t.id.split('::').pop() ?? t.id),
    suiteFailed: s.tests.filter((t) => t.outcome === 'failed' || t.outcome === 'error').map((t) => ({ id: t.id, message: t.message }))
  }
}
