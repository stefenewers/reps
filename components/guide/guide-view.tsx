'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { IconCheck } from '@/components/icons'
import { useReps } from '@/components/reps-provider'
import { CommandBlock } from '@/components/session-ui'
import { guideKey, type GuideTour } from '@/lib/guide'

/**
 * How a training day runs, tool by tool: what each task on Today opens, what to click, what "done" means, and the
 * laptop flow for live debugging. Read once before the first full day (Dec 4) and the builds section before the first
 * build (Jan 20); each "Mark as read" ticks the matching orientation task on Today.
 */

function MarkRead({ tour, label }: { tour: GuideTour; label: string }) {
  const { repo, today, version } = useReps()
  void version
  const on = repo.state<{ date?: string }>(guideKey(tour))?.date
  return on ? (
    <span className="inline-flex items-center gap-2 rounded-lg bg-pass-soft px-3 py-2 text-[13px] font-medium text-green-ink" data-testid={`guide-read-${tour}`}>
      <IconCheck size={14} /> Read on {on}
      <button type="button" className="ml-1 text-[12px] font-normal text-muted underline underline-offset-2" onClick={() => void repo.setState(guideKey(tour), {})}>
        undo
      </button>
    </span>
  ) : (
    <button type="button" className="btn btn-accent" onClick={() => void repo.setState(guideKey(tour), { date: today })} data-testid={`guide-mark-${tour}`}>
      <IconCheck size={14} /> {label}
    </button>
  )
}

function Section({ id, n, title, where, children }: { id: string; n?: number; title: string; where?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-2xl bg-surface px-5 py-4 lg:scroll-mt-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {n !== undefined && <span className="num flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[12px] font-semibold text-bg">{n}</span>}
        <h2 className="text-[17px] font-semibold">{title}</h2>
        {where && <span className="text-[12.5px] text-muted">{where}</span>}
      </div>
      <div className="mt-2 flex flex-col gap-2 text-[14px] text-ink-2">{children}</div>
    </section>
  )
}

const Do = ({ items }: { items: ReactNode[] }) => (
  <ul className="flex flex-col gap-1.5">
    {items.map((t, i) => (
      <li key={i} className="flex gap-2">
        <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
        <span>{t}</span>
      </li>
    ))}
  </ul>
)

const K = ({ children }: { children: ReactNode }) => <span className="kbd !text-[11px]">{children}</span>

export default function GuideView() {
  return (
    <div className="mx-auto flex max-w-[860px] flex-col gap-5" data-testid="guide">
      <header className="flex flex-col gap-2">
        <p className="label">Orientation · about 10 minutes</p>
        <h1 className="font-display text-[32px] font-semibold leading-tight tracking-tight">How a training day runs</h1>
        <p className="text-[15px] text-ink-2">
          Every task on Today opens one of the tools below. Read this once, do the five-minute laptop setup, and the first full day is about the work, not about finding buttons. Sessions get less guided as you go; the flow stays the same.
        </p>
        <nav aria-label="On this page" className="mt-1 flex flex-wrap gap-1.5">
          {[
            ['setup', 'Laptop setup'],
            ['today', 'Today'],
            ['learn', 'Lessons'],
            ['reps', 'Reps and drills'],
            ['cases', 'Cases'],
            ['live', 'Live debugging'],
            ['builds', 'Builds'],
            ['stuck', 'When something breaks']
          ].map(([id, t]) => (
            <a key={id} href={`#${id}`} className="chip !h-7 !px-3 hover:bg-surface-3">
              {t}
            </a>
          ))}
        </nav>
      </header>

      <Section id="setup" title="Before your first live session: laptop setup (once, 5 minutes)" where="Python 3.11+, a terminal, your editor">
        <p>Live debugging runs on your machine, not in the browser. Do this today so tomorrow starts on the bug.</p>
        <CommandBlock
          title="Terminal, from the repository root"
          lines={['cd labs/pulse-api', 'python3 -m venv .venv', 'source .venv/bin/activate', 'pip install -r requirements.txt', 'pytest -q                      # should end: 18 passed', 'python reps.py list            # the bugs, 00 first']}
        />
        <Do
          items={[
            <>Open <code>labs/pulse-api</code> in your editor (VS Code: File → Open Folder). Keep the lab README open: it lists the API&apos;s promises a ticket can refer to.</>,
            <>Later labs (<code>labs/ledger-api</code>, <code>labs/dispatch-api</code>) need the same four setup lines in their own folder the first time Today sends you there.</>
          ]}
        />
      </Section>

      <Section id="today" n={1} title="Today: the plan and the finish line" where="the home tab">
        <Do
          items={[
            <><b>Primary block</b> (product and support engineering) is the day&apos;s main work, in order. Each line is a link with its minutes and why it is there.</>,
            <><b>Done for today when</b> (the card on the right) is the finish line. Each item ticks itself when you finish it; the blue <b>Start</b> button always opens the next open one.</>,
            <>The <b>SWE lane</b>, the <b>story of the day</b> and the <b>job search</b> are below. The story and job search never block the day.</>,
            <>Finish things where they open: the app records lessons, reps, cases and sessions on their own pages. If a line does not tick, open it and look for its finish button.</>
          ]}
        />
      </Section>

      <Section id="learn" n={2} title="Lessons" where="LEARN lines">
        <Do
          items={[
            'Read the why and the model, then work the trace by hand before reading the answer.',
            <>Answer the checks at the end, mark each <b>had it</b> or <b>missed</b> honestly, then press <b>Mark learning step complete</b>. That is what ticks it on Today.</>
          ]}
        />
      </Section>

      <Section id="reps" n={3} title="Micro-reps and bug drills" where="PRACTICE lines · the rep workspace">
        <Do
          items={[
            <>A short task with an editor. <b>Run</b> <K>⌘↵</K> shows output and visible tests; <b>Submit</b> <K>⇧⌘↵</K> grades it. Hints are there if stuck, and they are recorded.</>,
            <>After a pass, <b>Next rep</b> takes you through the set. The line ticks when every rep in the set is done today.</>,
            <><b>Bug drills</b> are the same workspace with broken code: read the symptom, find the line, fix it, <b>Run tests</b>, <b>Submit fix</b>. Two a day, ten minutes. They train the pattern recognition the live sessions rely on.</>
          ]}
        />
      </Section>

      <Section id="cases" n={4} title="Cases" where="CASE lines · in the browser">
        <Do
          items={[
            <>Pick <b>Independent</b> (cold, counts as evidence) or <b>Guided</b> (hints, pausable), then <b>Start the clock</b>.</>,
            <>Tabs along the top: <b>API</b> sends real requests to a simulated server (edit method, path, headers, body, then Send); <b>Files</b> is the codebase with tests you can run; <b>SQL</b> runs read-only queries; <b>Findings</b> is where you answer.</>,
            <>In Findings choose a diagnosis and a decision, tick the evidence you used, write the update, then <b>Submit</b>. Objective checks run; mark yourself against the rubric and press <b>Finish</b> to save the score.</>
          ]}
        />
      </Section>

      <Section id="live" n={5} title="Live debugging on your laptop" where="LIVE DEBUGGING line · about 60 minutes (the first one is a 30-minute walkthrough)">
        <p>The format of the real round: a running service, a customer ticket, an interviewer, a clock. You work in your editor and terminals; the Reps page holds the ticket, the interviewer and the scoring.</p>
        <ol className="flex flex-col gap-2">
          {[
            ['Open the session in Reps', 'Read the briefing, then Start the clock.'],
            ['Terminal 1: plant the bug and serve', 'python reps.py start NN, then the server command on the page. Leave it running.'],
            ['Terminal 2: reproduce', 'Make the customer’s exact request (the page gives it). See the symptom before reading code.'],
            ['Talk and narrow', 'Ask the interviewer clarifying questions, say a hypothesis and what would prove it, jot it in Notes.'],
            ['Fix and prove', 'Smallest fix at the cause, a test that fails without it, pytest -q for the whole suite.'],
            ['Check', 'python reps.py check prints a result code: paste it in Finish with your customer update, tick only what you did, Score.'],
            ['Debrief, then reset', 'Answer the follow-ups out loud. python reps.py reset (answer y) and Ctrl+C the server.']
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3 rounded-xl bg-bg px-3 py-2.5">
              <span className="num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11.5px] font-semibold text-ink">{i + 1}</span>
              <span>
                <b className="text-ink">{t}.</b> {d}
              </span>
            </li>
          ))}
        </ol>
        <p>
          <b className="text-ink">How it fades:</b> the first session (bug 00) spells out every command. The next two are <b>guided</b> (step list, nudges, free hints), then <b>prompted</b> (you type your questions, hints cost points), then <b>interview conditions</b>. A miss steps back one level. Passed bugs come back cold two weeks later.
        </p>
      </Section>

      <Section id="builds" n={6} title="Four-level builds" where="Wednesdays from Jan 20 · 90 minutes, in the browser">
        <Do
          items={[
            <>One Python class, built in four levels. Only level 1 is open at the start; the spec for each level is on the left, the editor on the right.</>,
            <><b>Run level N tests</b> <K>⌘↵</K>. Failures show each call with what it should return and what it returned. When every visible test passes, the next level opens by itself (a green banner says so).</>,
            <>Earlier levels stay clickable: re-run them after a refactor. Later levels weigh more (15 / 25 / 30 / 30%), with partial credit per test.</>,
            <><b>Submit</b> asks once, then re-runs every level you opened and ends the attempt. Submit with ten minutes to spare rather than lose a working level to a half-done refactor.</>
          ]}
        />
        <div className="mt-1">
          <MarkRead tour="builds" label="Mark the builds section read" />
        </div>
      </Section>

      <Section id="stuck" title="When something breaks">
        <dl className="flex flex-col">
          {[
            ['Address already in use', 'Another server is on port 8000: stop it (Ctrl+C in its tab), or add --port 8001 and use that port in curl.'],
            ['ModuleNotFoundError: fastapi', 'The venv is not active in this tab: source .venv/bin/activate.'],
            ['Bug NN is still in progress', 'Finish with python reps.py check, then python reps.py reset.'],
            ['Could not plant the bug', 'The code is not original: python reps.py reset, or git checkout -- app tests.'],
            ['Result code rejected', 'Paste it exactly as printed (bug id first). It must be from this bug’s check.'],
            ['A task does not tick on Today', 'Open it and finish on its own page (Mark complete, Finish, Score). Refresh Today.'],
            ['Two devices', 'Sign in so progress syncs; Export progress (bottom of Today) is the backup.']
          ].map(([s, f]) => (
            <div key={s} className="grid gap-x-4 gap-y-0.5 border-t border-line py-2 text-[13.5px] sm:grid-cols-[220px_1fr]">
              <dt className="mono text-[12.5px] text-ink">{s}</dt>
              <dd>{f}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <div className="flex flex-col gap-3 rounded-2xl bg-shell px-5 py-4 text-shell-ink sm:flex-row sm:flex-wrap sm:items-center">
        <p className="min-w-0 flex-1 text-[14px]">Done reading and set up? This ticks the orientation on Today. Then start the day: the walkthrough session (bug 00) is your first live session.</p>
        <MarkRead tour="day" label="Mark orientation done" />
        <Link href="/" className="btn">
          Back to Today
        </Link>
      </div>
    </div>
  )
}
