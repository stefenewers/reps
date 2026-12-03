import type { TestCase } from '@/lib/types'

/**
 * A progressive build in the format of the four-level online assessments many companies use for SWE roles (reported for
 * Ramp, Airbnb, Coinbase, Anthropic and others; CodeSignal calls it the Industry Coding Framework): one small system,
 * 90 minutes, four levels revealed one at a time. Level 1 is a basic class with corner cases; level 2 reuses it with
 * aggregation or data handling; level 3 adds time (TTL, scheduling) and keeps everything backward compatible; level 4
 * extends without regressions and usually forces a refactor (backup and restore, merge, history). No advanced
 * algorithms. Scored by unit tests with partial credit; finishing level 4 is rare and not expected.
 *
 * Everything is original and synthetic: the systems are the common kinds candidates report, never a real company's
 * actual question.
 */
export interface BuildLevel {
  title: string
  /** The spec for this level only (markdown-lite), in the dry, exact style of these assessments. */
  spec: string
  /**
   * Tests for this level. Each `call` runs against the learner's code with the `play` helper available (see
   * BUILD_HELPER); visible tests show inputs and expected output, hidden ones only pass or fail.
   */
  tests: TestCase[]
}

export interface ProgressiveBuild {
  id: string
  /** e.g. "Bank accounts" */
  title: string
  /** The class the learner implements, e.g. `Bank`. */
  className: string
  minutes: 90
  /** One paragraph: what the system is, how operations are called, how levels unlock. */
  intro: string
  starterCode: string
  levels: [BuildLevel, BuildLevel, BuildLevel, BuildLevel]
  /** A reference implementation that passes every level. */
  solution: string
  /** A reference that passes levels 1-2 only (proves level 3 tests are not already satisfied by an early solution). */
  solutionAtLevel2: string
}

/** Weight of each level in the score (partial credit per test within a level). */
export const LEVEL_WEIGHTS = [0.15, 0.25, 0.3, 0.3] as const

/**
 * Appended after the learner's code for every test. `play(cls, ops)` builds one instance and replays a list of
 * operations, returning each result (or the exception class name), the way these assessments feed queries.
 */
export const BUILD_HELPER = `
def play(cls, ops, *args):
    obj = cls(*args)
    out = []
    for name, *params in ops:
        try:
            out.append(getattr(obj, name)(*params))
        except Exception as e:  # an exception is an answer too: its class name
            out.append(type(e).__name__)
    return out
`
