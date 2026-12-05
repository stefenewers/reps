/**
 * Every live-debugging bug, run the way the browser runs it (Pyodide + public/python/lab_harness.py), not local CPython:
 *   - the lab's own suite passes, with and without the bug planted (the bug hides from the existing tests);
 *   - the hidden checks fail with the bug planted and pass on the original code;
 *   - each request in the bug's reproduction gets an answer from the planted service (no crash in the harness).
 *   npm run verify:live            # every bug
 *   npm run verify:live -- 03 L01  # some bugs
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { loadPyodide } from 'pyodide'
import { LIVE_BUGS } from '@/data/live'
import { HIDDEN_PATH, plant, type LabBundle, type LabFiles, type PytestResult } from '@/lib/live/lab'
import { parseRepro } from '@/lib/live/requests'

async function main() {
  const only = process.argv.slice(2)
  const bugs = LIVE_BUGS.filter((b) => !only.length || only.includes(b.id))
  const py = await loadPyodide({ indexURL: path.join(process.cwd(), 'node_modules/pyodide') })
  await py.loadPackage(['micropip', 'pytest'], { messageCallback: () => {} })
  await py.pyimport('micropip').install(['fastapi', 'httpx', 'tzdata'])
  py.runPython(readFileSync('public/python/lab_harness.py', 'utf8'))
  const call = <T,>(name: string, ...args: string[]): T => {
    const fn = py.globals.get(name)
    try {
      return JSON.parse(fn(...args)) as T
    } finally {
      fn.destroy()
    }
  }
  const pytest = (files: LabFiles, args: string[] = []) => call<PytestResult>('__lab_pytest', JSON.stringify(files), JSON.stringify(args))
  const bundles = new Map<string, LabBundle>()
  const bundle = (lab: string) => {
    if (!bundles.has(lab)) bundles.set(lab, JSON.parse(readFileSync(`public/live/${lab}.json`, 'utf8')))
    return bundles.get(lab)!
  }

  const problems: string[] = []
  for (const lab of [...new Set(bugs.map((b) => b.lab.dir))]) {
    const r = pytest(bundle(lab).files)
    if (r.code !== 0) problems.push(`${lab}: the original suite fails in Pyodide\n${r.out.slice(-1500)}`)
  }
  for (const b of bugs) {
    const t = performance.now()
    const { files, hidden } = bundle(b.lab.dir)
    let planted: LabFiles
    try {
      planted = plant(files, b.patch)
    } catch (e) {
      problems.push(`${b.id}: ${(e as Error).message}`)
      continue
    }
    const suite = pytest(planted)
    const caught = pytest({ ...planted, [HIDDEN_PATH]: hidden[b.id] }, [HIDDEN_PATH])
    const clean = pytest({ ...files, [HIDDEN_PATH]: hidden[b.id] }, [HIDDEN_PATH])
    if (suite.code !== 0) problems.push(`${b.id}: the visible suite fails with the bug planted\n${suite.out.slice(-800)}`)
    if (caught.code === 0) problems.push(`${b.id}: the hidden checks pass with the bug planted`)
    if (clean.code !== 0) problems.push(`${b.id}: the hidden checks fail on the original code\n${clean.out.slice(-800)}`)
    const repro = parseRepro(b.repro)
    if (!repro.requests.length) problems.push(`${b.id}: no request found in the reproduction`)
    let restart = true
    for (const req of repro.requests) {
      try {
        const out = call<{ results: { status: number }[] }>('__lab_request', JSON.stringify(planted), JSON.stringify({ ...req, env: repro.env, restart }))
        restart = false
        const bad = out.results.find((x) => x.status >= 500)
        if (bad && !/500|error/i.test(b.ticket)) problems.push(`${b.id}: ${req.method} ${req.path} answered ${bad.status}`)
      } catch (e) {
        problems.push(`${b.id}: ${req.method} ${req.path} crashed the harness: ${(e as Error).message.slice(-400)}`)
      }
    }
    console.log(`${b.id.padEnd(4)} ok  (${Math.round(performance.now() - t)} ms, ${repro.requests.length} request(s))`)
  }
  if (problems.length) {
    console.error(`\n${problems.length} problem(s):\n\n${problems.join('\n\n')}`)
    process.exit(1)
  }
  console.log(`\nAll ${bugs.length} bugs run in Pyodide.`)
}

void main()
