import { LESSONS_A } from '@/data/applied/content/lessons-a'
import { LESSONS_B } from '@/data/applied/content/lessons-b'
import { LESSONS_C } from '@/data/applied/content/lessons-c'
import { LESSONS_D } from '@/data/applied/content/lessons-d'

/** Applied lessons only (no case imports), so data/course/lessons.ts can register them without an import cycle. */
export const APPLIED_CASE_LESSONS = [...LESSONS_A, ...LESSONS_B, ...LESSONS_C, ...LESSONS_D].map((e) => e.lesson)
