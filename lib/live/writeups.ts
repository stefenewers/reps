/**
 * The written questions at the end of a live session, broken into one-line prompts so a beginner never faces a blank box.
 * The answers are joined into the same `notes` and `update` text the session already saves and scores, so nothing
 * downstream changes. At interview conditions the page shows the plain boxes instead: the real round has no scaffold.
 */

export interface UpdatePart {
  id: 'what' | 'who' | 'changed' | 'next'
  ask: string
  placeholder: string
}

export const UPDATE_PARTS: UpdatePart[] = [
  { id: 'what', ask: 'What went wrong? Say it the way the customer would notice it.', placeholder: 'e.g. A change on our side made the export skip the last day.' },
  { id: 'who', ask: 'Who was affected, and was anything lost?', placeholder: 'e.g. Every team that exported since Monday. No data was lost.' },
  { id: 'changed', ask: 'What did you change?', placeholder: 'e.g. We fixed it and added a test so it stays fixed.' },
  { id: 'next', ask: 'What does the customer do now?', placeholder: 'e.g. Nothing: run the export again and the last day is there.' }
]

export type Verdict = 'ruled-out' | 'cause' | 'unsure'

export interface Hypothesis {
  think: string
  check: string
  verdict: Verdict
}

export const VERDICTS: { id: Verdict; label: string }[] = [
  { id: 'ruled-out', label: 'Ruled out' },
  { id: 'cause', label: 'That was it' },
  { id: 'unsure', label: 'Not sure yet' }
]

const sentence = (s: string) => {
  const t = s.trim()
  return !t ? '' : /[.!?]$/.test(t) ? t : `${t}.`
}

/** The four answers as one customer update, in order, skipping blanks. */
export function composeUpdate(parts: Partial<Record<UpdatePart['id'], string>>): string {
  return UPDATE_PARTS.map((p) => sentence(parts[p.id] ?? ''))
    .filter(Boolean)
    .join(' ')
}

/** Each hypothesis row as one line of notes: what you thought, how you checked, and the verdict. */
export function composeNotes(rows: Hypothesis[]): string {
  return rows
    .filter((r) => r.think.trim() || r.check.trim())
    .map((r, i) => {
      const verdict = VERDICTS.find((v) => v.id === r.verdict)?.label ?? ''
      return `${i + 1}. I thought: ${sentence(r.think)} I checked: ${sentence(r.check)} ${verdict}.`.replace(/\s+/g, ' ').trim()
    })
    .join('\n')
}
