import { REPS_A } from '@/data/applied/content/reps-a'
import { REPS_B } from '@/data/applied/content/reps-b'
import { REPS_C } from '@/data/applied/content/reps-c'
import { REPS_D } from '@/data/applied/content/reps-d'
import { DRILLS_A } from '@/data/applied/content/drills-a'
import { DRILLS_B } from '@/data/applied/content/drills-b'

/** Applied micro-rep sections only, registered with the course sections (data/exercises/course/index.ts). */
export const APPLIED_REP_SECTIONS = [...[...REPS_A, ...REPS_B, ...REPS_C, ...REPS_D].map((e) => e.section), DRILLS_A, DRILLS_B]

/** The daily bug drills, interleaved A/B so the two on a day are different patterns. */
export const DRILL_IDS: string[] = DRILLS_A.exercises.flatMap((e, i) => [e.id, DRILLS_B.exercises[i]?.id].filter((x): x is string => Boolean(x)))
