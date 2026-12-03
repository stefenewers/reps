/**
 * The Sprint (Nov 16–Dec 17) and Prep (from Dec 18): a date-gated overlay on the
 * 14-week course. Static data only; everything about the learner is still
 * derived from attempts. Before SPRINT_START nothing here applies, so every
 * earlier day keeps its old plan, targets and scoring.
 *
 * - Sprint: finish the must-know material for mid-size, startup, enterprise and
 *   AI-company interviews. Weeks 1–3 are done and come back only as review.
 * - Big-tech pack: optional from SPRINT_START, required in the Level-up (LEVELUP_START–LEVELUP_END).
 * - Prep: interview mode from PREP_START, independent of weeks 6–13.
 *
 * This file must not import the calendar (the calendar imports it).
 */

export const SPRINT_START = '2026-11-16'
/**
 * The plan to April (set Dec 1, with family covering bills to April: maximize the time, practical 3–4 hour days):
 * - Sprint, to Dec 17: the must-know list at about 15 a day, six days a week.
 * - Light Prep, Dec 18–Jan 18 (Jamaica): 1–2 hours most days: one timed problem, review, a story, and the Level-up in
 *   small doses (2–3 new reps; its builds wait for Jan 19).
 * - Level-up, Dec 18–Feb 27: the big-tech units (graphs, DP, BSTs, backtracking, tries…) are required: small doses
 *   while traveling, about 5 new reps a day from Jan 19 alongside Prep's timed problems, format practice and stories.
 *   Mocks from Jan 19.
 * - Interviews, from Feb 28: Prep only. Networking and applying from mid-January (data/course/job-search.ts).
 */
export const SPRINT_END = '2026-12-17'
export const PREP_START = '2026-12-18'
/** From this date every Sprint day is a full training day: Sundays train and Saturdays are no longer lighter. */
export const SPRINT_EVERY_DAY_FROM = '2026-11-30'
export const sprintEveryDay = (date: string) => date >= SPRINT_EVERY_DAY_FROM && date <= SPRINT_END
/**
 * A six-day week from SPRINT_EVERY_DAY_FROM: the weekday that rests (0 = Sunday … 6 = Saturday), or null for every day.
 * Sunday, chosen Nov 30 (a six-day week; the longest real streak was five days).
 */
export const SPRINT_REST_WEEKDAY: number | null = 0
/** Light Prep (travel): one timed problem, a short review block and a story; no new material, format practice or mocks. */
export const LIGHT_FROM = '2026-12-18'
export const LIGHT_TO = '2027-01-18'
export const inLight = (date: string) => date >= LIGHT_FROM && date <= LIGHT_TO
/**
 * Level-up: the big-tech units (BIG_TECH_PACK) are required work, planned like the Sprint (lib/course/sprint-day.ts
 * levelUpPlanAsOf). Small doses on light days (floor 2, cap 3, no builds); full days from LEVELUP_FULL_FROM.
 */
export const LEVELUP_START = '2026-12-18'
export const LEVELUP_FULL_FROM = '2027-01-19'
export const LEVELUP_END = '2027-02-27'
export const LEVELUP_FLOOR = 5
export const LEVELUP_CAP = 10
export const LEVELUP_LIGHT_FLOOR = 2
export const LEVELUP_LIGHT_CAP = 3
/** Mocks open in Prep from this date (after the light weeks), on ready units only. */
export const MOCKS_FROM = '2027-01-19'
/** Mocks open this many days after Prep starts, when the Sprint list is finished before PREP_START (lib/course/phase.ts). */
export const MOCK_LEAD_DAYS = 3
/** Behind-by spill-over lands in Prep's first week. */
export const SPILL_END = '2026-12-23'

/** Display labels for the dates above (keep in step with them). */
export const SPRINT_END_LABEL = 'Dec 17'
export const PREP_START_LABEL = 'Dec 18'
export const MOCKS_FROM_LABEL = 'Jan 19'
export const LIGHT_LABEL = 'Dec 18–Jan 18'
export const LEVELUP_LABEL = 'Dec 18–Feb 27'
export const SPILL_LABEL = 'Dec 18–23'

/** Sprint rest on top of Sundays (Thanksgiving). Before SPRINT_EVERY_DAY_FROM, Saturdays in the sprint are lighter training days. */
export const SPRINT_REST: { date: string; label: string }[] = [
  { date: '2026-11-26', label: 'Thanksgiving' },
  { date: '2026-11-27', label: 'Day after Thanksgiving' },
]

/** Sprint days planned as doubles (a missed day made up the next day): on by default, the learner can turn one back to a single day. */
export const SPRINT_DOUBLE_DAYS: { date: string; makesUp: string }[] = [{ date: '2026-11-18', makesUp: '2026-11-17' }]

/** Prep rest on top of Sundays. Saturdays are Prep training days (format practice rotates Mon–Sat). */
export const PREP_REST: { date: string; label: string }[] = [
  // Dec 3: a reset day after the plan change; the product/support plan starts Dec 4 (asked on Dec 3).
  { date: '2026-12-03', label: 'Reset day' },
  { date: '2026-12-24', label: 'Christmas Eve' },
  { date: '2026-12-25', label: 'Christmas Day' },
  { date: '2026-12-26', label: 'Boxing Day' },
  { date: '2026-12-31', label: 'New Year’s Eve' },
  { date: '2027-01-01', label: 'New Year’s Day' },
]

export const inSprint = (date: string) => date >= SPRINT_START && date <= SPRINT_END
export const inPrep = (date: string) => date >= PREP_START

/**
 * Sprint weekday target bounds; Saturdays before SPRINT_EVERY_DAY_FROM got about 60%. From PRACTICAL_FROM (Dec 1)
 * days are 3–4 hours: floor 15, cap 18. Earlier days keep 20 and 24, so past targets never move.
 */
export const PRACTICAL_FROM = '2026-12-01'
export const SPRINT_FLOOR = 15
export const SPRINT_CAP = 18
export const sprintFloorOn = (date: string) => (date < PRACTICAL_FROM ? 20 : SPRINT_FLOOR)
export const sprintCapOn = (date: string) => (date < PRACTICAL_FROM ? 24 : SPRINT_CAP)
export const SATURDAY_SHARE = 0.6
/** Review-queue items worked into each training day, before new work. */
export const REVIEW_PER_DAY = 4

/** The must-know units, in sprint order (existing ids unless marked new). */
export const SPRINT_UNITS = [
  'w4-windows',
  'w4-stacks',
  'w9-heaps',
  'w10-intervals',
  's-design-class', // new
  'w5-binary-search',
  'w5-linked-lists',
  's-queue-basics', // new
  'w8-grids',
  's-course-schedule', // new
  // Moved from the big-tech pack on Nov 29: trees, recursion and level-order BFS come up at every kind of company.
  'w6-recursion',
  'w7-trees',
  'w8-queue-bfs',
] as const

/** Units that exist only from SPRINT_START (new ids; absent from every earlier day's status). */
export const SPRINT_ONLY_UNITS = ['s-design-class', 's-queue-basics', 's-course-schedule'] as const

/**
 * Sprint paths for long units: a subset of the existing path ids, in learning order
 * (trace → write → debug → capstone). units.ts `path` is untouched; the rest of the unit
 * becomes optional inventory during the sprint.
 */
export const SPRINT_PATHS: Record<string, string[]> = {
  // Trees, slim: build and walk a tree, the DFS contract (count, max, contains, path sum), then the three classics.
  'w7-trees': [
    'd06-tn-level-order',
    'c7-rebuild-tree',
    'd06-tn-is-leaf',
    'd06-tn-children-sum',
    'd06-tn-dbg-none',
    'd06-dfs-pre-trace',
    'd06-dfs-preorder',
    'd06-dfs-count',
    'd06-dfs-dbg-ignore',
    'd06-dfs-max',
    'd06-dfs-leaves',
    'd06-dfs-contains',
    'd06-dfs-path-sum',
    'd06-dfs-dbg-path',
    'cap-max-depth',
    'd06-pair-lists',
    'cap-same-tree',
    'd06-mut-swap',
    'cap-invert-tree',
  ],
  // Level order only: the deque mechanics are already in s-queue-basics.
  'w8-queue-bfs': ['o7-t-trace-levels', 'c8-rebuild-bfs', 'o7-t-flat', 'o7-t-depth', 'o7-t-dbg-snapshot', 'o7-t-right-view', 'cap-level-order'],
  // Sorting with key= first: sorting is a weak skill and intervals and top-K stand on it.
  'w9-heaps': [
    'd9-sort-returns-none',
    'd9-sort-inplace-desc',
    'd9-sort-tuples',
    'd9-key-len-stable',
    'd9-key-len-then-alpha',
    'd9-key-records',
    'd9-key-dbg-reverse-ties',
    'd9-key-dict-by-value',
    'd9-freq-topk-by-sort',
    'd9-heap-push-trace',
    'd9-heap-smallest-k',
    'd9-heap-dbg-slice',
    'd9-maxheap-trace',
    'd9-maxheap-k-largest-desc',
    'd9-topk-trace',
    'd9-topk-optimize',
    'd9-topk-keys-by-count',
    'cap-top-k-frequent',
  ],
  'w10-intervals': [
    'd9-iv-overlaps-line',
    'd9-iv-intersection',
    'd9-iv-merge-trace',
    'd9-iv-merge-sorted',
    'd9-iv-dbg-overwrite-end',
    'd9-iv-can-attend',
    'd9-iv-dbg-unsorted',
    'b252-first-clash',
    'cap-merge-intervals',
    'b57-before-after',
    'b57-absorb',
    'b435-keep-talks',
    'b435-dbg-sort-start',
    'b435-refused-mini',
  ],
  // Light: reverse, merge two sorted, remove from the end, cycle check.
  'w5-linked-lists': [
    'd05-ll-walk',
    'd05-ll-to-array',
    'd05-rw-reverse-trace',
    'd05-rw-finish-reverse',
    'd05-rw-dbg-lose-next',
    'cap-reverse-linked-list',
    'd05-dummy-trace',
    'd05-dummy-dbg-leftover',
    'cap-merge-two-lists',
    'b19-kth-from-end',
    'b19-dbg-chop',
    'b141-jump-loop',
  ],
  // BFS first: islands, multi-source, shortest path. The DFS stack translation stays (explicit stack, no recursion);
  // o7-i-sink-dfs is optional inventory.
  'w8-grids': [
    'o7-g-trace-dims',
    'o7-g-find-all',
    'o7-n-trace',
    'o7-n-list',
    'o7-n-dbg-bounds',
    'o7-n-land',
    'o7-v-trace-order',
    'o7-v-finish',
    'o7-v-dbg-late-mark',
    'o7-v-shortest',
    'o7-v-flood-fill',
    'o7-v-multi-source',
    'o7-v-dfs-stack',
    'cap-number-of-islands',
    'o7-i-dbg-count-every',
    'o7-i-max-area',
  ],
}

/** From SPRINT_START only: prerequisites that replace units.ts for these units. */
export const SPRINT_PREREQS: Record<string, string[]> = {
  'w8-grids': ['s-queue-basics'],
  's-course-schedule': ['s-queue-basics', 'w2-hashing'],
  's-design-class': ['w2-hashing'],
  's-queue-basics': ['w1-loop-control'],
  'w10-intervals': ['w9-heaps'],
}

/** From SPRINT_START only: the lab each sprint unit owns, where it differs from units.ts. */
export const SPRINT_LABS: Record<string, string[]> = {
  'w5-linked-lists': [], // lab-playlist is optional in the sprint
  's-design-class': ['lab-bank-system'],
  's-course-schedule': ['lab-dependency-planner'],
  'w6-recursion': [], // lab-nested-analyzer is optional; the tree lab (lab-org-hierarchy) carries recursion
}

/**
 * The big-tech units, in Level-up order (most-asked first): optional practice until LEVELUP_START, required from it (small doses until LEVELUP_FULL_FROM).
 * 1D and 2D DP come from w11-dp and w12-dp-greedy's paths.
 */
export const BIG_TECH_PACK = [
  'w8-graphs',
  'w11-dp',
  'w7-bst',
  'w9-cycles',
  'w11-backtracking',
  'w12-dp-greedy',
  'w12-matrix-tries',
  'w6-fast-slow',
] as const
export const BIG_TECH_LABEL = 'Big-tech units (SWE lane)'

/** Weak and sprint-relevant skills: their review items come right after `shaky` ones. */
export const SPRINT_SKILLS = ['sorting', 'tuples', 'complement', 'grouping_key', 'sequence_start', 'heap_push_pop', 'sort_key', 'prefix_suffix', 'two_pointer', 'hash_reasoning', 'frequency_map', 'index_map']

/** Saturday redo: one unaided outside solve of each until it has one. */
export const SATURDAY_REDOS = [
  { lc: 49, title: 'Group Anagrams' },
  { lc: 128, title: 'Longest Consecutive Sequence' },
]

/** Lowest priority first: what spills into Prep's first days (to SPILL_END) when the sprint cannot hold everything. */
export const SPILL_ORDER = ['w8-queue-bfs', 'w5-linked-lists', 'w5-binary-search']

/** Which units each mock draws on. A mock opens in Prep (from MOCKS_FROM) only when all of them are ready. */
export const MOCK_UNITS: Record<string, string[]> = {
  'mock-1': ['w2-hashing', 'w8-grids'],
  'mock-2': ['w4-stacks', 'w7-trees', 'w8-grids'], // was w11-backtracking (optional pack): the mock could never open
}

export const isBigTech = (unitId: string) => (BIG_TECH_PACK as readonly string[]).includes(unitId)
export const isSprintUnit = (unitId: string) => (SPRINT_UNITS as readonly string[]).includes(unitId)

/**
 * The goal from Dec 3 (REPS_FINAL_CAREER_ALIGNMENT.md): a signed offer by Feb 28. Primary lane: product/support
 * engineering (data/applied); secondary: the SWE I path (the DSA units below, at a steady daily dose).
 */
export const OFFER_GOAL = '2027-02-28'
export const HARD_CUTOFF = '2027-02-28'
/** From this date the career plan (lib/applied/plan.ts) replaces the Sprint/Prep day template. Earlier days never change. */
export const CAREER_FROM = '2026-12-03'
export const CAREER_END = '2027-02-28'

/**
 * From SPRINT_START, Applied / design lessons whose old unit is in the big-tech pack are taught with a sprint unit
 * instead, so nothing a sprint lab relies on is stranded. The model-facing lessons move to Prep's AI ramp.
 */
export const SPRINT_APPLIED: Record<string, string> = {
  'ae-reliability': 'w10-intervals',
  'sd-auth-permissions': 's-design-class',
  'ae-observability': 'w8-grids',
  'sd-production-awareness': 's-course-schedule',
}
/** Lessons Prep's AI ramp teaches (lib/course/prep-plan.ts AI_RAMP). */
export const PREP_LESSONS = ['ae-discovery', 'ae-model-boundary', 'ae-tools-workflows', 'ae-retrieval', 'ae-evals']

/** What the countdown counts toward on a date: the Feb 1 checkpoint before the Sprint, Apr 30 from Nov 16 to Dec 2, then a signed offer by Feb 28. */
export function goalOn(date: string): { date: string; label: string; short: string } {
  if (date < SPRINT_START) return { date: '2027-02-01', label: 'February 1', short: 'Feb 1' }
  if (date < CAREER_FROM) return { date: '2027-04-30', label: 'an offer by Apr 30', short: 'the Apr 30 offer goal' }
  return { date: OFFER_GOAL, label: 'a signed offer by Feb 28', short: 'the Feb 28 offer goal' }
}
