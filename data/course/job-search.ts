/**
 * The job search alongside Prep (set Dec 1): get ready in early January, apply and network from mid-January,
 * interview and negotiate Feb 28–Apr 30. Guidance only: the work happens outside the app, nothing is tracked here.
 */

export interface JobSearchStage {
  key: 'ready' | 'apply' | 'interview'
  from: string
  to: string
  title: string
  items: string[]
}

export const JOB_SEARCH: JobSearchStage[] = [
  {
    key: 'ready',
    from: '2027-01-04',
    to: '2027-01-10',
    title: 'Job search: get ready (Jan 4–10)',
    items: [
      'Resume: one page, a number on every bullet. Have one person review it.',
      'LinkedIn: the same bullets, a clear headline (Software Engineer · Python), open to work for recruiters only.',
      'A target list of about 40 companies in three tiers by pay (check levels.fyi): top tier, strong mid-market, warm-up.',
      'A list of about 20 people to ask for referrals: alumni, former coworkers, hackathon contacts.'
    ]
  },
  {
    key: 'apply',
    from: '2027-01-11',
    to: '2027-02-27',
    title: 'Job search: apply and network (to Feb 27)',
    items: [
      'Every training day: 3 applications (with a referral when you have one) and 1–2 networking messages.',
      'Warm-up and mid-market tiers first. Top-pay tier from mid-February, so those loops land in March, after the Level-up.',
      'One sheet for every application: company, date, contact, stage. Follow up after 7 days.',
      'Recruiter screens: open with your 90-second intro.'
    ]
  },
  {
    key: 'interview',
    from: '2027-02-28',
    to: '2027-04-30',
    title: 'Job search: interviews and offers (to Apr 30)',
    items: [
      'Keep 2–3 applications a day until an offer is in hand.',
      'Schedule final rounds close together so offers arrive within about two weeks of each other.',
      'Never give a number first: ask for the band, and say you are focused on fit and sure a number will work.',
      'On each offer: ask for a week to decide, tell the other companies and ask them to speed up, then negotiate base, sign-on and equity, politely and in writing.',
      'Accept only once the final offer is in writing.'
    ]
  }
]

export const jobSearchOn = (date: string): JobSearchStage | undefined => JOB_SEARCH.find((s) => date >= s.from && date <= s.to)
