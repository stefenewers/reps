import { BUILDS } from '@/data/builds/content'
import type { ProgressiveBuild } from '@/data/builds/types'

/** The progressive builds (four-level online-assessment practice), and lookup by id. */

export { BUILDS }
export const BUILD_BY_ID: Record<string, ProgressiveBuild> = Object.fromEntries(BUILDS.map((b) => [b.id, b]))
export type { BuildLevel, ProgressiveBuild } from '@/data/builds/types'
export { BUILD_HELPER, LEVEL_WEIGHTS } from '@/data/builds/types'
