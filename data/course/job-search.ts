/**
 * The job search alongside the plan (from Dec 3, REPS_FINAL_CAREER_ALIGNMENT.md §1, §3): primary product/support
 * engineering roles, secondary SWE I. Guidance only: applications happen outside the app and nothing is tracked here.
 */

export interface JobSearchStage {
  key: 'start' | 'interview-week' | 'push' | 'light' | 'light-checkpoint' | 'full' | 'convert'
  from: string
  to: string
  title: string
  items: string[]
}

/** Where to look and what to search (same every stage). */
export const JOB_TARGETS = {
  primary: ['product support engineer', 'technical support engineer', 'developer support engineer', 'API support specialist', 'technical product specialist', 'application support engineer', 'integration support engineer', 'support-focused product engineer'],
  secondary: ['software engineer I', 'junior backend engineer', 'junior full-stack engineer'],
  stretch: ['solutions engineer', 'implementation engineer (only when the requirements fit)'],
  split: '60% primary, 30% SWE, 10% adjacent; shift toward whatever gets screens.',
  filters: '0–3 years or equivalent; real software investigation; API-first, B2B SaaS, devtools, healthtech, fintech or AI products; US remote / Eastern time; skip staff, senior and lead roles, pure helpdesk and quota-heavy sales.',
  boards: ['YC jobs (ycombinator.com/jobs)', 'Wellfound', 'LinkedIn', 'company career pages (Ashby, Greenhouse, Lever)'],
}

export const JOB_SEARCH: JobSearchStage[] = [
  {
    key: 'start',
    from: '2026-12-03',
    to: '2026-12-06',
    title: 'Job search: start now (to Dec 6)',
    items: [
      'Two truthful resume versions: product/support engineering first, SWE second. Numbers only where they are real.',
      'A list of 20–30 target roles that fit the filters below; recheck each posting before applying.',
      'Start applying now: 3 targeted applications today.',
    ],
  },
  {
    key: 'interview-week',
    from: '2026-12-07',
    to: '2026-12-13',
    title: 'Job search: interview week (Dec 7–13)',
    items: ['3–5 targeted applications per training day, around the interview.', 'Follow up on anything 7+ days old.', 'After the interview: a short thank-you, then write down every question you remember.'],
  },
  {
    key: 'push',
    from: '2026-12-14',
    to: '2026-12-17',
    title: 'Job search: keep the pipeline moving (to Dec 17)',
    items: ['3–5 targeted applications per training day.', 'One referral or outreach message a day.', 'Follow-ups at about 7 days.'],
  },
  {
    key: 'light',
    from: '2026-12-18',
    to: '2027-01-03',
    title: 'Job search: light days (Dec 18–Jan 3)',
    items: ['1–2 applications or outreach messages on each day you work.', 'Reply to recruiters within a day; schedule screens for after Jan 4 if you prefer.'],
  },
  {
    key: 'light-checkpoint',
    from: '2027-01-04',
    to: '2027-01-18',
    title: 'Job search: apply and network (Jan 4–18)',
    items: ['Jan 4: review the pipeline (applied, screens, technical rounds, finals) and adjust the 60/30/10 split.', '1–2 applications or outreach messages per day you work.', 'Follow-ups at about 7 days.'],
  },
  {
    key: 'full',
    from: '2027-01-19',
    to: '2027-01-31',
    title: 'Job search: full days (Jan 19–31)',
    items: ['3–5 targeted applications per training day; referrals first.', 'Prepare for each scheduled interview with its company’s product and docs.', 'Weekly: review the pipeline by stage, not against a universal conversion target.'],
  },
  {
    key: 'convert',
    from: '2027-02-01',
    to: '2027-02-28',
    title: 'Job search: convert to an offer (Feb)',
    items: [
      'Keep applying until an offer is signed.',
      'Schedule final rounds close together so offers overlap.',
      'Never give a number first; ask for the band. On an offer: ask for a few days, tell other companies, negotiate base, sign-on and equity in writing, and confirm the start date.',
      'Accept only once the final offer is in writing.',
    ],
  },
]

export const jobSearchOn = (date: string): JobSearchStage | undefined => JOB_SEARCH.find((s) => date >= s.from && date <= s.to)
