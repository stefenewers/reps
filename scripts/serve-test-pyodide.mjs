// Serve the installed, real Pyodide runtime for browser tests without a CDN.
// Packages that are not installed (the wheels live sessions load: fastapi, pytest, ...) are fetched once from the
// Pyodide CDN and cached in node_modules/pyodide, as loadPyodide does in Node.
import { createServer } from 'node:http'
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, basename } from 'node:path'
const root = resolve('node_modules/pyodide')
const version = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version
const CDN = `https://cdn.jsdelivr.net/pyodide/v${version}/full/`
const types = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.zip': 'application/zip', '.whl': 'application/zip' }
createServer(async (req, res) => {
  const file = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1)
  if (!file || basename(file) !== file) {
    res.writeHead(404).end()
    return
  }
  if (!existsSync(resolve(root, file))) {
    const r = file.endsWith('.whl') ? await fetch(CDN + file).catch(() => null) : null
    if (!r?.ok) {
      res.writeHead(404).end()
      return
    }
    writeFileSync(resolve(root, file), Buffer.from(await r.arrayBuffer()))
  }
  const ext = file.slice(file.lastIndexOf('.'))
  res.writeHead(200, { 'Content-Type': types[ext] ?? 'application/octet-stream', 'Access-Control-Allow-Origin': '*' })
  createReadStream(resolve(root, file)).pipe(res)
}).listen(Number(process.argv[2] ?? 3212), '127.0.0.1')
