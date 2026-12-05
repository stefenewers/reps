'use client'

import { composeNotes, composeUpdate, UPDATE_PARTS, VERDICTS, type Hypothesis, type UpdatePart } from '@/lib/live/writeups'

const EMPTY: Hypothesis = { think: '', check: '', verdict: 'ruled-out' }

/** Hypotheses as rows: what you thought, how you checked, the verdict. Joined into the session's notes. */
export function HypothesisRows({ rows, onChange }: { rows: Hypothesis[]; onChange: (rows: Hypothesis[], notes: string) => void }) {
  const list = rows.length ? rows : [EMPTY]
  const set = (next: Hypothesis[]) => onChange(next, composeNotes(next))
  return (
    <div className="mt-1 flex flex-col gap-3" data-testid="live-hypotheses">
      {list.map((r, i) => (
        <div key={i} className="rounded-xl bg-bg px-3 py-2.5">
          <label className="block text-[12.5px] font-medium" htmlFor={`hyp-think-${i}`}>
            {i + 1}. I think the problem is…
          </label>
          <input id={`hyp-think-${i}`} className="input mt-1 w-full" placeholder="e.g. the default page size is wrong" value={r.think} onChange={(e) => set(list.map((x, j) => (j === i ? { ...x, think: e.target.value } : x)))} />
          <label className="mt-2 block text-[12.5px] font-medium" htmlFor={`hyp-check-${i}`}>
            I checked it by…
          </label>
          <input id={`hyp-check-${i}`} className="input mt-1 w-full" placeholder="e.g. sending the request with and without ?limit=" value={r.check} onChange={(e) => set(list.map((x, j) => (j === i ? { ...x, check: e.target.value } : x)))} />
          <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Verdict for idea ${i + 1}`}>
            {VERDICTS.map((v) => (
              <button key={v.id} type="button" role="radio" aria-checked={r.verdict === v.id} className={`rounded-full px-3 py-1 text-[12.5px] ${r.verdict === v.id ? 'bg-ink text-bg' : 'bg-surface-2 hover:bg-line'}`} onClick={() => set(list.map((x, j) => (j === i ? { ...x, verdict: v.id } : x)))}>
                {v.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-sm self-start" onClick={() => set([...list, EMPTY])}>
        Add another idea
      </button>
    </div>
  )
}

/** The customer update as four one-line answers, joined into the update the session scores. */
export function UpdateParts({ parts, onChange, example }: { parts: Partial<Record<UpdatePart['id'], string>>; onChange: (parts: Partial<Record<UpdatePart['id'], string>>, update: string) => void; example?: string }) {
  const set = (id: UpdatePart['id'], v: string) => {
    const next = { ...parts, [id]: v }
    onChange(next, composeUpdate(next))
  }
  const update = composeUpdate(parts)
  return (
    <div className="mt-1 flex flex-col gap-2.5" data-testid="live-update-parts">
      {UPDATE_PARTS.map((p, i) => (
        <div key={p.id}>
          <label className="block text-[13px] font-medium" htmlFor={`upd-${p.id}`}>
            {i + 1}. {p.ask}
          </label>
          <input id={`upd-${p.id}`} className="input mt-1 w-full" placeholder={p.placeholder} value={parts[p.id] ?? ''} onChange={(e) => set(p.id, e.target.value)} />
        </div>
      ))}
      {update && (
        <div className="rounded-xl bg-bg px-3 py-2.5">
          <p className="label">What the customer will read</p>
          <p className="mt-1 text-[13.5px] text-ink-2" data-testid="live-update-preview">
            {update}
          </p>
        </div>
      )}
      {example && (
        <details className="text-[13px]">
          <summary className="cursor-pointer text-muted">See an example update (from a different bug)</summary>
          <p className="mt-1 rounded-xl bg-pass-soft/60 px-3 py-2.5 text-ink-2">{example}</p>
        </details>
      )}
    </div>
  )
}
