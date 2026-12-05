import type { LabBundle, LabFiles, PytestResult } from '@/lib/live/lab'
import type { LabRequest } from '@/lib/live/requests'
import { PYODIDE_INDEX_URL } from '@/lib/python/runner'

/**
 * The practice service in the browser: one worker (public/python/lab-worker.js) that holds Pyodide with FastAPI,
 * pytest and the lab harness. Loading takes a while the first time (Python and its packages), so a session starts it
 * as soon as it opens. A run that takes too long restarts the worker.
 */

export type LabStatus = 'idle' | 'loading' | 'ready' | 'running' | 'error'

export interface LabResponse {
  status: number
  headers: Record<string, string>
  body: string
  /** The server's log lines for this request. */
  logs: string[]
  ms: number
}

const LOAD_TIMEOUT_MS = 180_000
const RUN_TIMEOUT_MS = 60_000

class LabRunner {
  private worker: Worker | null = null
  private ready: Promise<void> | null = null
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>()
  private nextId = 1
  private listeners = new Set<(s: LabStatus) => void>()
  status: LabStatus = 'idle'

  onStatus(fn: (s: LabStatus) => void): () => void {
    this.listeners.add(fn)
    fn(this.status)
    return () => this.listeners.delete(fn)
  }

  private set(s: LabStatus) {
    this.status = s
    for (const fn of this.listeners) fn(s)
  }

  private call<T>(msg: Record<string, unknown>, ms: number): Promise<T> {
    const id = this.nextId++
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        this.restart()
        reject(new Error('Python took too long and was restarted. Check for a loop that never ends, then try again.'))
      }, ms)
      this.pending.set(id, {
        resolve: (v) => (clearTimeout(timer), resolve(v as T)),
        reject: (e) => (clearTimeout(timer), reject(e))
      })
      this.worker!.postMessage({ ...msg, id })
    })
  }

  ensure(): Promise<void> {
    if (this.ready) return this.ready
    this.set('loading')
    const w = new Worker('/python/lab-worker.js', { type: 'module' })
    this.worker = w
    w.onmessage = (e: MessageEvent) => {
      const { id, type, result, error } = e.data as { id: number; type: string; result?: unknown; error?: string }
      const p = this.pending.get(id)
      if (!p) return
      this.pending.delete(id)
      if (type === 'error') p.reject(new Error(error))
      else p.resolve(result)
    }
    w.onerror = (e) => {
      for (const p of this.pending.values()) p.reject(new Error(e.message || 'Python crashed'))
      this.pending.clear()
      this.restart()
      this.set('error')
    }
    this.ready = this.call<void>({ type: 'init', indexURL: PYODIDE_INDEX_URL }, LOAD_TIMEOUT_MS)
      .then(() => this.set('ready'))
      .catch((e: Error) => {
        this.restart()
        this.set('error')
        throw e
      })
    return this.ready
  }

  restart() {
    this.worker?.terminate()
    this.worker = null
    this.ready = null
    for (const p of this.pending.values()) p.reject(new Error('Python restarted'))
    this.pending.clear()
    this.set('idle')
  }

  private async run<T>(msg: Record<string, unknown>): Promise<T> {
    await this.ensure()
    this.set('running')
    try {
      return await this.call<T>(msg, RUN_TIMEOUT_MS)
    } finally {
      if (this.worker) this.set('ready')
    }
  }

  pytest(files: LabFiles, args: string[] = []): Promise<PytestResult> {
    return this.run({ type: 'pytest', files, args })
  }

  request(files: LabFiles, request: LabRequest & { env?: Record<string, string>; restart?: boolean }): Promise<{ restarted: boolean; results: LabResponse[] }> {
    return this.run({ type: 'request', files, request })
  }
}

let shared: LabRunner | null = null
export const getLabRunner = () => (shared ??= new LabRunner())

const bundles = new Map<string, Promise<LabBundle>>()
/** The lab's files and hidden checks (public/live/<lab>.json, written by scripts/gen-live.ts). */
export function loadLab(dir: string): Promise<LabBundle> {
  if (!bundles.has(dir)) {
    const p = fetch(`/live/${dir}.json`).then((r) => {
      if (!r.ok) throw new Error(`Could not load the ${dir} files.`)
      return r.json() as Promise<LabBundle>
    })
    p.catch(() => bundles.delete(dir))
    bundles.set(dir, p)
  }
  return bundles.get(dir)!
}
