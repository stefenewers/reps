/**
 * Live debugging: the practice services in labs/ (pulse-api, then ledger-api, then the larger
 * dispatch-api). Each bug's ticket, logs, reproduction and interviewer script live beside the bug
 * (labs/<lab>/.reps/bugs/<id>/bug.json and interview.json), so Reps and `python reps.py start <id>` always agree;
 * scripts/gen-live.ts collects them into bugs.generated.ts.
 *
 * Format modelled on public reports of live debugging rounds (Junction, GitLab, PostHog, Stripe): 35-60 minutes, your
 * an editor, a running service, reproduce first, hypotheses out loud, smallest fix, a regression test, an
 * update. Everything is synthetic: no company's real interview question.
 */
import { LAB_INFO, RAW_BUGS } from '@/data/live/bugs.generated'
import type { Patch } from '@/lib/live/lab'

export type HelpLevel = 'guided' | 'prompted' | 'interview'

export interface LiveQuestion {
  /** Words that match a typed question (lowercase). */
  keys: string[]
  /** How the question reads when listed (guided level). */
  ask: string
  answer: string
}

export interface LiveBug {
  id: string
  /** The lab folder, e.g. `pulse-api`, and how to run it. */
  lab: { dir: string; name: string; serve: string }
  slug: string
  title: string
  level: number
  /** 35 (fits a light day) or 60. */
  minutes: number
  ticket: string
  logs: string
  repro: string
  /** What the interviewer says before the clock starts. */
  briefing: string
  questions: LiveQuestion[]
  hints: string[]
  /** How the bug is planted: find-and-replace edits to the lab's code. */
  patch: Patch[]
  rootCause: { file: string; summary: string }
  fix: string
  /** A model update to the customer (or a teammate). */
  update: string
  /** What a strong candidate does and says (shown in the debrief). */
  strong: string[]
  /** Follow-ups the interviewer asks after the fix: answer them out loud. */
  probes: string[]
  /** The walkthrough bug: easy on purpose, run once first, with every step and command spelled out. Not counted for help levels or reruns. */
  tutorial?: boolean
  walkthrough?: { title: string; body: string; cmd?: string[] }[]
}

export const LIVE_BUGS: LiveBug[] = RAW_BUGS.map(({ lab, bug, interview }) => {
  const b = bug as { id: string; slug: string; title: string; level: number; minutes?: number; patch: Patch[]; ticket: string; logs: string; repro: string; tutorial?: boolean }
  return {
    id: b.id,
    lab: { dir: lab, ...LAB_INFO[lab] },
    slug: b.slug,
    title: b.title,
    level: b.level,
    minutes: b.minutes ?? 60,
    ticket: b.ticket,
    logs: b.logs,
    repro: b.repro,
    patch: b.patch,
    tutorial: b.tutorial ?? false,
    ...(interview as Pick<LiveBug, 'briefing' | 'questions' | 'hints' | 'rootCause' | 'fix' | 'update' | 'strong' | 'probes' | 'walkthrough'>)
  }
})

export const LIVE_BUG_BY_ID: Record<string, LiveBug> = Object.fromEntries(LIVE_BUGS.map((b) => [b.id, b]))

/** Answers every interviewer gives, whatever the bug. */
export const COMMON_QUESTIONS: LiveQuestion[] = [
  { keys: ['google', 'docs', 'search', 'documentation', 'stack overflow'], ask: 'Can I use docs and search?', answer: 'Yes. Docs and search are fine; say what you are looking up and why.' },
  { keys: ['ai', 'copilot', 'chatgpt', 'claude', 'llm'], ask: 'Can I use AI tools?', answer: 'Not in this session. Some interviews allow it; this one tests how you reason.' },
  { keys: ['print', 'log', 'debugger', 'pdb', 'breakpoint'], ask: 'Can I add prints or use a debugger?', answer: 'Prints and log lines, yes: they show in the server log under each response, and in the output of a failing test. Tell me what you expect to see before you run it.' },
  { keys: ['production', 'prod', 'real data', 'live'], ask: 'Is this production?', answer: 'It is a local copy with demo data. Treat customer data as real: no pasting it anywhere.' },
  { keys: ['test', 'pytest', 'suite'], ask: 'Are there tests I can run?', answer: 'Yes: Run tests runs the whole suite. They all pass right now, which tells you something about coverage.' },
  { keys: ['time', 'how long', 'minutes'], ask: 'How much time do I have?', answer: 'The clock at the top, including the update. A good stopping point beats an unfinished rewrite.' }
]

/** Live debugging runs from Dec 4 (after the Dec 3 reset day) to the end of the plan. */
export const LIVE_FROM = '2026-12-04'
export const LIVE_UNTIL = '2027-02-27'
/** A passed bug comes back cold after this many days, when no new bug fits the day. */
export const RERUN_AFTER_DAYS = 14

/** The interviewer's nudges by help level, as fractions of the session (scaled to 35 or 60 minutes). */
const NUDGE_SHAPE: Record<HelpLevel, { at: number; say: string }[]> = {
  guided: [
    { at: 0.04, say: 'Before any code: can you make the customer\'s request yourself and see what they see?' },
    { at: 0.17, say: 'What is your first hypothesis, and what would prove it wrong?' },
    { at: 0.33, say: 'Which layer owns this behaviour: the route, the service, the store, or an integration?' },
    { at: 0.58, say: 'Once you have a fix: how will you show me it is fixed, and that nothing else broke?' },
    { at: 0.8, say: 'Not long left. Make sure the update gets written.' }
  ],
  prompted: [
    { at: 0.13, say: 'Talk me through what you have tried so far.' },
    { at: 0.42, say: 'What have you ruled out?' },
    { at: 0.75, say: 'A quarter of the time left. Where are you?' }
  ],
  interview: [
    { at: 0.5, say: 'Halfway. Where are you?' },
    { at: 0.83, say: 'Not long left.' }
  ]
}

export function nudgesFor(level: HelpLevel, minutes: number) {
  return NUDGE_SHAPE[level].map((n) => ({ at: Math.max(1, Math.round(n.at * minutes)), say: n.say }))
}

/** What "done" looks like, shown as a checklist at the guided level only. */
export const LIVE_STEPS = [
  'Reproduce: make the failing request and see the symptom',
  'Read only what you need: follow the request through the layers',
  'Say a hypothesis, and what would prove it wrong',
  'Check it: a print, a log line, a query, or a test',
  'Smallest fix at the root cause',
  'A regression test that fails without the fix; run the whole suite',
  'The update: what happened, who is affected, what changed, what they do now'
]
