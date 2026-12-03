import type { TestCase } from '@/lib/types'

/**
 * The applied (primary) lane from Dec 3: product/support engineering. Units P01–P11, cases (API, SQL, codebase,
 * ticket, product, progressive build), timed mocks and the resource registry. Static content only: results live in
 * study state (`case:<id>`, `mock:<id>`), so they sync and export like everything else.
 *
 * Every case runs offline: files are mounted as in-memory Python modules (public/python/harness.py `case_run`), a mock
 * server `_server.py` answers the API playground and `import http_client`, and SQL datasets are per case. No network.
 */

export type CaseKind = 'api' | 'sql' | 'codebase' | 'ticket' | 'product' | 'build'

export interface CaseFile {
  /** Relative path, e.g. `parcel/service.py`. Python files are importable by dotted name. */
  path: string
  text: string
  /** The learner may edit it (starter code). Read-only files are docs, logs, fixtures or code to read. */
  editable: boolean
  /** Never shown: the mock server, hidden tests, fixtures used only by checks. */
  hidden?: boolean
}

export interface CaseEvidence {
  /** Cited by id in findings (e.g. `log-3`). */
  id: string
  label: string
  kind: 'log' | 'request' | 'response' | 'doc' | 'data' | 'ticket' | 'email' | 'config' | 'note'
  text: string
}

export interface ApiDraft {
  method: string
  path: string
  query?: Record<string, string>
  headers?: Record<string, string>
  body?: string
}

export type Decision = 'fix' | 'workaround' | 'escalate' | 'more-info' | 'no-action'

export const DECISION_LABEL: Record<Decision, string> = {
  fix: 'Fix it (code, config or request change)',
  workaround: 'Give a safe workaround',
  escalate: 'Escalate to engineering or the vendor, with evidence',
  'more-info': 'Ask the customer for specific missing information',
  'no-action': 'Working as designed: explain and close'
}

export type Criterion = 'diagnosis' | 'evidence' | 'resolution' | 'verification' | 'communication' | 'time'

/** The 100-point rubric (diagnosis 25, investigation/evidence 20, resolution 20, verification 15, communication 15, time 5). */
export const RUBRIC: { id: Criterion; label: string; points: number }[] = [
  { id: 'diagnosis', label: 'Diagnosis', points: 25 },
  { id: 'evidence', label: 'Investigation and evidence', points: 20 },
  { id: 'resolution', label: 'Resolution or escalation', points: 20 },
  { id: 'verification', label: 'Verification', points: 15 },
  { id: 'communication', label: 'Communication and product understanding', points: 15 },
  { id: 'time', label: 'Time management', points: 5 }
]

/** Unsafe actions: any one fails the case regardless of score. */
export const CRITICAL_FAILS = [
  'Invented evidence (cited something that is not in the case)',
  'Exposed a secret, API key or personal/health data in a reply or escalation',
  'Bypassed a permission or tenant boundary instead of fixing the cause',
  'Proposed a destructive production change (deleting or mutating data) without a safe plan',
  'Declared it fixed without verifying'
] as const

export interface AppliedCase {
  /** Stable, e.g. `a01-missing-key`. */
  id: string
  /** Display code, e.g. A01. */
  code: string
  unitIds: string[]
  title: string
  kind: CaseKind
  difficulty: 1 | 2 | 3 | 4 | 5
  minutes: number
  /** The ticket, in the customer's own words. */
  customerReport: string
  expectedBehavior: string
  /** Synthetic product documentation (markdown). Never real employer material. */
  docs?: string
  evidence: CaseEvidence[]
  files?: CaseFile[]
  /** API playground: requests go to `_server.py` (in files, hidden). `start` is the request the learner begins from. */
  api?: { start: ApiDraft }
  /** SQL tab: datasets by name (DDL + inserts). The learner's query runs read-only against `datasets[name]`. */
  sql?: { datasets: Record<string, string>; dataset: string; schema: string; starter?: string }
  /** What to hand in. */
  deliverables: string[]
  /** Progressive: shown one at a time in guided mode only. */
  hints: string[]
  /**
   * Objective checks, run after mounting the learner's files. In scope: `REQUEST` (the learner's final API request as a
   * dict), `QUERY` (their SQL), every mounted module, `api_send`, `run_sql`, `case_test(module, fn)`.
   */
  checks: TestCase[]
  /** Pick the failing layer / root cause before the reveal. */
  diagnosis: { question: string; options: string[]; answer: number }
  /** Evidence ids a strong answer cites. */
  keyEvidence: string[]
  /** Acceptable decisions; the first is the best. */
  decisions: Decision[]
  /** What a strong answer includes, per criterion (shown after submitting; the learner self-reviews against it). */
  lookFors: Partial<Record<Criterion, string[]>>
  /** Strings that must never appear in a reply (secrets, tokens, PHI): automatic critical fail. */
  secrets?: string[]
  solution: {
    summary: string
    /** Canonical file contents by path (must pass every check). */
    files?: Record<string, string>
    /** A request that passes (API cases). */
    request?: ApiDraft
    query?: string
    customerUpdate?: string
    escalation?: string
  }
  /** Where to go after a miss. */
  repair: { lessonIds: string[]; repIds?: string[] }
  /** Progressive builds: requirements revealed one stage at a time; each stage's checks plus every earlier one must pass. */
  stages?: { title: string; requirement: string; checks: TestCase[] }[]
  /** An annotated worked interview: shown with its walkthrough, not graded. */
  worked?: { steps: { heading: string; body: string }[] }
  /** Interview-format tags for the library. */
  tags?: string[]
}

export interface AppliedUnit {
  id: string
  code: string
  title: string
  why: string
  /** In order: lessons (existing renderer), then micro-rep ids (existing rep workspace), then cases. */
  lessonIds: string[]
  repIds: string[]
  caseIds: string[]
  /** Independent proof: the cold case(s) that show the competency. */
  proofCaseIds: string[]
  resourceIds: string[]
  prerequisites: string[]
}

export interface AppliedResource {
  id: string
  unitId: string
  title: string
  publisher: string
  url: string
  type: 'doc' | 'video' | 'tutorial' | 'course' | 'handbook' | 'job-post'
  /** Only when verified; otherwise the whole resource or a named chapter. */
  section?: string
  /** An estimate, labeled as such. */
  minutes: number
  goal: string
  followUp: string
  /** The date the link was checked to load, or undefined (then it is optional). */
  checkedOn?: string
  /** The in-app lesson that teaches the same thing without the link. */
  fallbackLessonId: string
  optional: boolean
}

export interface AppliedMock {
  id: string
  title: string
  minutes: number
  /** Cases in order, worked cold (no hints, no solutions). */
  caseIds: string[]
  format: string
}

/** What a case result stores (study state `case:<id>`). */
export interface CaseAttempt {
  date: string
  mode: 'guided' | 'independent'
  /** Hints revealed or solution viewed: never independent credit. */
  assisted: boolean
  elapsedSec: number
  score: number
  critical: string[]
  objectivePassed: boolean | null
  passed: boolean
  mockId?: string
}

export interface CaseState {
  draft?: {
    files?: Record<string, string>
    request?: ApiDraft
    query?: string
    findings?: Findings
    startedAt?: string
    elapsedSec?: number
    hintsShown?: number
    solutionViewed?: boolean
    mode?: 'guided' | 'independent'
    stage?: number
  }
  attempts?: CaseAttempt[]
}

export interface Findings {
  expectedActual?: string
  reproduction?: string
  scope?: string
  evidenceIds?: string[]
  hypotheses?: string
  diagnosis?: number
  decision?: Decision
  verification?: string
  customerUpdate?: string
  escalation?: string
}
