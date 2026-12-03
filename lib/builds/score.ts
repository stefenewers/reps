import { LEVEL_WEIGHTS, type ProgressiveBuild } from '@/data/builds/types'

/** Study state key for one build: attempts and the draft in progress. */
export const buildKey = (id: string) => `build:${id}`

export interface BuildAttempt {
  date: string
  minutes: number
  /** Fraction of each level's tests passed (0-1), for the levels that were unlocked. */
  levels: number[]
  /** 0-100, weighted by level (LEVEL_WEIGHTS). */
  score: number
  /** Levels whose tests all passed. */
  levelsPassed: number
}

export interface BuildState {
  attempts?: BuildAttempt[]
  draft?: { code?: string; startedAt?: string; unlocked?: number }
}

/** Partial credit per test, weighted by level. Locked levels score 0. */
export function scoreBuild(levelFractions: number[]): { score: number; levelsPassed: number } {
  const score = Math.round(100 * LEVEL_WEIGHTS.reduce((n, w, i) => n + w * (levelFractions[i] ?? 0), 0))
  let levelsPassed = 0
  while (levelsPassed < levelFractions.length && levelFractions[levelsPassed] === 1) levelsPassed++
  return { score, levelsPassed }
}

/** The next level unlocks when every visible test of the current one passes. */
export const unlocksNext = (results: { passed: boolean; hidden: boolean }[]) => results.length > 0 && results.filter((r) => !r.hidden).every((r) => r.passed)

/** The build to do on a build day: the first never attempted, else the one with the lowest best score. */
export function nextBuild(builds: ProgressiveBuild[], state: (key: string) => unknown, date: string): ProgressiveBuild | undefined {
  const best = (b: ProgressiveBuild) => {
    const tries = ((state(buildKey(b.id)) as BuildState | undefined)?.attempts ?? []).filter((a) => a.date < date)
    return tries.length ? Math.max(...tries.map((a) => a.score)) : -1
  }
  return builds.find((b) => best(b) < 0) ?? [...builds].sort((x, y) => best(x) - best(y))[0]
}

export const buildDoneOn = (state: (key: string) => unknown, id: string, date: string) => ((state(buildKey(id)) as BuildState | undefined)?.attempts ?? []).some((a) => a.date === date)
