import { REPS_A } from '@/data/applied/content/reps-a'
import { REPS_B } from '@/data/applied/content/reps-b'
import { REPS_C } from '@/data/applied/content/reps-c'
import { REPS_D } from '@/data/applied/content/reps-d'

/** Applied micro-rep sections only, registered with the course sections (data/exercises/course/index.ts). */
export const APPLIED_REP_SECTIONS = [...REPS_A, ...REPS_B, ...REPS_C, ...REPS_D].map((e) => e.section)
