/**
 * Read-only: the career plan (from Dec 3) day by day from an export: applied tasks, SWE dose, timed, minutes.
 *   npx tsx scripts/print-career.ts <progress.json> [from] [to]
 */
import { readFileSync } from 'node:fs'
import { exportInput, type ExportLike } from '@/lib/course/export-input'
import { careerDayOn } from '@/lib/applied/plan'
import { addDays, parseLocal } from '@/lib/dates'

const [file = 'private/progress.json', from = '2026-12-03', to = '2027-02-27'] = process.argv.slice(2)
const bundle = JSON.parse(readFileSync(file, 'utf8')) as ExportLike & { study_state?: { id: string; value: unknown }[] }
const state = new Map((bundle.study_state ?? []).map((r) => [r.id, r.value]))
const input = { ...exportInput(bundle), review: bundle.review_queue, state: (k: string) => state.get(k) }
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
for (let d = from; d <= to; d = addDays(d, 1)) {
  const day = careerDayOn(d, input)
  if (!day) {
    console.log(`${d} ${DOW[parseLocal(d).getDay()]}  rest`)
    continue
  }
  const applied = day.applied.map((t) => `${t.kind}:${t.kind === 'reps' ? `${t.ids.length} reps` : t.title.slice(0, 48)}`).join(' | ')
  console.log(`${d} ${DOW[parseLocal(d).getDay()]}  ${day.light ? 'light' : 'full '} ~${Math.round(day.minutes)}m  target ${day.target}  SWE ${day.swe?.target ?? 0}${day.timed.length ? ` +${day.timed.length} timed` : ''}${day.oa ? ' +OA' : ''}  ${applied}`)
}
