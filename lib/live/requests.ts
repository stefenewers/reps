/**
 * A bug's reproduction, written as terminal commands (curl, a shell loop, an env var on the server), turned into
 * requests the page can send to the service running in the browser: one button each, editable before sending.
 */

export interface LabRequest {
  method: string
  /** Path and query, e.g. `/v1/users?limit=50`. */
  path: string
  headers: Record<string, string>
  body?: string
  /** Send it this many times (a shell loop in the original), and show the status counts. */
  repeat?: number
}

export interface Repro {
  requests: LabRequest[]
  /** Environment the server starts with (`PULSE_RATE_LIMIT=600 uvicorn ...`). */
  env: Record<string, string>
  /** The reproduction in words, each command replaced by the request it makes (Markdown). */
  text: string
}

const ORIGIN = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/

/** Shell-style words: quotes group and are removed; `|` and `;` are words of their own. */
function words(text: string): { w: string; quoted: boolean; at: number }[] {
  const out: { w: string; quoted: boolean; at: number }[] = []
  let i = 0
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i])) i++
    if (i >= text.length) break
    const at = i
    if (text[i] === '|' || text[i] === ';') {
      out.push({ w: text[i], quoted: false, at })
      i++
      continue
    }
    let w = ''
    let quoted = false
    while (i < text.length && !/\s/.test(text[i]) && text[i] !== '|' && text[i] !== ';') {
      const q = text[i]
      if (q === "'" || q === '"') {
        const end = text.indexOf(q, i + 1)
        if (end < 0) break
        w += text.slice(i + 1, end)
        quoted = true
        i = end + 1
      } else {
        w += q
        i++
      }
    }
    out.push({ w, quoted, at })
    if (w === '') i++
  }
  return out
}

const SKIP_WITH_ARG = new Set(['-o', '-w', '--output', '--write-out', '-m', '--max-time'])
const FLAGS = new Set(['-s', '-i', '-S', '-sS', '-si', '-is', '-v', '-L', '--silent', '--include'])

/** The request a curl command makes, and how many words it used (a pipe and what follows it count as used). */
function parseCurl(ws: { w: string; quoted: boolean }[]): { req: LabRequest; used: number } | undefined {
  let method = ''
  let url = ''
  let body: string | undefined
  const headers: Record<string, string> = {}
  let i = 0
  for (; i < ws.length; i++) {
    const { w, quoted } = ws[i]
    if (!quoted && w === ';') break
    if (!quoted && w === '|') {
      // `| python3 -c "..."` and the like: shell plumbing up to the next bit of prose.
      while (i < ws.length && !/^(then|and|\()/.test(ws[i].w)) i++
      break
    }
    if (w === '-X' || w === '--request') method = ws[++i]?.w ?? method
    else if (w === '-H' || w === '--header') {
      const h = ws[++i]?.w ?? ''
      const c = h.indexOf(':')
      if (c > 0) headers[h.slice(0, c).trim()] = h.slice(c + 1).trim()
    } else if (w === '-d' || w === '--data' || w === '--data-raw') body = ws[++i]?.w
    else if (SKIP_WITH_ARG.has(w)) i++
    else if (FLAGS.has(w)) continue
    else if (ORIGIN.test(w) && !url) url = w.replace(/[),]+$/, '') // prose after a quoted URL: '...limit=2')
    else if (url) break
  }
  if (!url) return undefined
  return { req: { method: method || (body !== undefined ? 'POST' : 'GET'), path: url.replace(ORIGIN, '') || '/', headers, ...(body !== undefined ? { body } : {}) }, used: i }
}

/** Where a parsed command ends in the text it was read from. */
const endOf = (rest: string, ws: { at: number }[], used: number) => (used < ws.length ? ws[used].at : rest.length)

/** Every request in a reproduction, in the order it is written. */
export function parseRepro(text: string): Repro {
  const env: Record<string, string> = {}
  for (const m of text.matchAll(/\b([A-Z][A-Z0-9_]*)=(\S+)\s+uvicorn\b/g)) env[m[1]] = m[2]
  // Shell variables: W='http://...'; curl "$W"
  let t = text
  for (const m of text.matchAll(/\b([A-Za-z_]\w*)='([^']*)'\s*;?/g)) {
    t = t.replace(m[0], ' ').split(`"$${m[1]}"`).join(`'${m[2]}'`).split(`$${m[1]}`).join(`'${m[2]}'`)
  }
  const found: { at: number; req: LabRequest }[] = []
  /** Text spans to show as a request instead: [start, end, label]. */
  const spans: [number, number, string][] = []
  // Loops: for i in $(seq 120); do curl ...; done | sort | uniq -c
  const loops: [number, number][] = []
  for (const m of t.matchAll(/for \w+ in \$\(seq (\d+)\); do (curl\b[\s\S]*?); done/g)) {
    const p = parseCurl(words(m[2].slice(4)))
    const end = m.index! + m[0].length
    const tail = t.slice(end).match(/^(\s*\|\s*[a-z]+(\s+-\w+)?)*/)?.[0].length ?? 0
    if (p) {
      found.push({ at: m.index!, req: { ...p.req, repeat: Number(m[1]) } })
      spans.push([m.index!, end + tail, `send \`${requestLabel({ ...p.req, repeat: Number(m[1]) })}\` and count the answers`])
    }
    loops.push([m.index!, end + tail])
  }
  const inLoop = (i: number) => loops.some(([a, b]) => i >= a && i < b)
  for (const m of t.matchAll(/\bcurl\b/g)) {
    if (inLoop(m.index!)) continue
    const rest = t.slice(m.index! + 4)
    const ws = words(rest)
    const p = parseCurl(ws)
    if (!p) continue
    found.push({ at: m.index!, req: p.req })
    spans.push([m.index!, m.index! + 4 + endOf(rest, ws, p.used), `\`${requestLabel(p.req)}\``])
  }
  // Prose: "then GET /v1/payments/pay_0003", with the key of the request before it.
  for (const m of t.matchAll(/\b(GET|POST|PUT|PATCH|DELETE) (\/[\w/\-.?=&%]+)/g)) {
    if (inLoop(m.index!) || found.some((f) => f.at === m.index)) continue
    const before = found.filter((f) => f.at < m.index!).sort((a, b) => b.at - a.at)[0] ?? found[0]
    const headers = Object.fromEntries(Object.entries(before?.req.headers ?? {}).filter(([k]) => /^x-(api|admin)-key$/i.test(k)))
    found.push({ at: m.index!, req: { method: m[1], path: m[2], headers } })
  }
  const requests = found.sort((a, b) => a.at - b.at).map((f) => f.req)
  // The same request twice in a row is one button (send it twice).
  const deduped = requests.filter((r, i) => i === 0 || JSON.stringify(r) !== JSON.stringify(requests[i - 1]))
  // Starting the server with a setting becomes "Server setting: X=1".
  for (const m of t.matchAll(/(Start the server the way ops did:\s*)?\b([A-Z][A-Z0-9_]*=\S+)\s+uvicorn app\.main:app( --reload)?/g)) spans.push([m.index!, m.index! + m[0].length, `Server setting \`${m[2]}\` (set below the requests)`])
  let words_ = t
  for (const [a, b, label] of spans.sort((x, y) => y[0] - x[0])) words_ = `${words_.slice(0, a)}${label} ${words_.slice(b)}`
  const prose = words_
    .replace(/With the server running:\s*/g, '')
    .replace(/\s+;\s+/g, ', then ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.)])/g, '$1')
    .trim()
  return { requests: deduped, env, text: prose.charAt(0).toUpperCase() + prose.slice(1) }
}

/** How a request reads on its button: `GET /v1/users`. */
export const requestLabel = (r: LabRequest) => `${r.method} ${r.path.length > 60 ? `${r.path.slice(0, 57)}…` : r.path}${r.repeat && r.repeat > 1 ? ` ×${r.repeat}` : ''}`
