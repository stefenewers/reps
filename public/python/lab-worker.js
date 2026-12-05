/* Reps live-debugging worker (module worker): runs a practice service, its tests and requests to it in Pyodide.
 *
 *   { id, type: 'init', indexURL }            → { id, type: 'ready' }
 *   { id, type: 'pytest', files, args }       → { id, type: 'result', result: { code, out, tests } }
 *   { id, type: 'request', files, request }   → { id, type: 'result', result: { restarted, results } }
 * Any failure → { id, type: 'error', error }.
 */

let pyodide = null
let loading = null

function load(indexURL) {
  if (!loading) {
    loading = (async () => {
      const { loadPyodide } = await import(indexURL + 'pyodide.mjs')
      pyodide = await loadPyodide({ indexURL })
      await pyodide.loadPackage(['micropip', 'pytest'])
      await pyodide.pyimport('micropip').install(['fastapi', 'httpx', 'tzdata'])
      const res = await fetch('/python/lab_harness.py')
      if (!res.ok) throw new Error('could not load the lab harness')
      pyodide.runPython(await res.text())
    })()
    loading.catch(() => (loading = null))
  }
  return loading
}

function call(name, ...args) {
  const fn = pyodide.globals.get(name)
  try {
    return JSON.parse(fn(...args))
  } finally {
    fn.destroy()
  }
}

self.onmessage = async (event) => {
  const { id, type } = event.data
  try {
    if (type === 'init') {
      await load(event.data.indexURL)
      self.postMessage({ id, type: 'ready' })
      return
    }
    if (!pyodide) throw new Error('Python is not loaded yet')
    if (type === 'pytest') {
      self.postMessage({ id, type: 'result', result: call('__lab_pytest', JSON.stringify(event.data.files), JSON.stringify(event.data.args || [])) })
    } else if (type === 'request') {
      self.postMessage({ id, type: 'result', result: call('__lab_request', JSON.stringify(event.data.files), JSON.stringify(event.data.request)) })
    } else throw new Error(`unknown message ${type}`)
  } catch (err) {
    self.postMessage({ id, type: 'error', error: String((err && err.message) || err) })
  }
}
