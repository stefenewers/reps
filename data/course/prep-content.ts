/**
 * Interview format prep content that is not a rep: behavioral and project
 * story prompts, SQL practice sessions done outside the app, and the weekly
 * Mon–Sat rotation of interview formats.
 */

export interface StoryPrompt {
  id: string
  kind: 'star' | 'deep-dive' | 'intro'
  prompt: string
  tips: string[]
  /** Where to mine it (the behavioral bank's experiences). */
  experience?: 'Knovel' | 'Divvy' | 'iHeartMedia' | 'HackGT Thinketh' | 'Georgia Tech' | 'Resume'
  /** Generic themes and the Amazon Leadership Principles it answers. */
  themes?: string[]
  lps?: string[]
}

/** STAR+R, 90–120 seconds spoken: the card every behavioral story is written on. */
export const STORY_TEMPLATE = `S (1–2 sentences):
T (my responsibility):
A (3–4 concrete actions, "I" not "we"):
R (outcome + a number only if real):
Reflection (what I'd do differently):
Likely follow-ups: 1)  2)`

/**
 * From the behavioral bank (interview-90day/behavioral_bank.md): prompts only. Nothing here is a story: every answer is
 * the learner's own, from what actually happened, with a number in the Result only when it is real. Resume numbers
 * are exactly the ones on the resume (60%, 15,000+ msg/s, +35%); nothing else is invented.
 */
export const STORY_PROMPTS: StoryPrompt[] = [
  {
    id: 'intro-90s',
    kind: 'intro',
    prompt: 'Tell me about yourself: 90 seconds.',
    tips: ['Present → past → next: what you do at Knovel now, the path that got you there (iHeartMedia, Divvy, Georgia Tech), why this role next.', 'One concrete thing you shipped, with its real number.', 'Time it aloud. Stop at 90 seconds even mid-sentence, then cut words.'],
    themes: ['Intro'],
  },
  {
    id: 'knovel-shipped',
    kind: 'star',
    experience: 'Knovel',
    prompt: 'Tell me about a project you owned end to end. (Knovel: the most significant thing you shipped.)',
    tips: ['Your part versus the team’s: say "I" for what you did.', 'How you knew it worked: metrics, users or tests.'],
    themes: ['Ownership / delivery'],
    lps: ['Ownership', 'Deliver Results'],
  },
  {
    id: 'knovel-incident',
    kind: 'star',
    experience: 'Knovel',
    prompt: 'What is the hardest bug you have fixed? (Knovel: a production bug or incident you diagnosed.)',
    tips: ['How you narrowed it down: reproduce, logs, bisect.', 'What you changed so it cannot recur.'],
    themes: ['Technical challenge / debugging'],
    lps: ['Dive Deep', 'Insist on the Highest Standards'],
  },
  {
    id: 'knovel-ambiguity',
    kind: 'star',
    experience: 'Knovel',
    prompt: 'Tell me about a time the requirements were unclear. (Knovel: an underspecified task, remote.)',
    tips: ['How you clarified it asynchronously: the questions you wrote, the assumptions you stated.', 'What you shipped first to check you had it right.'],
    themes: ['Ambiguity'],
    lps: ['Bias for Action', 'Are Right, A Lot'],
  },
  {
    id: 'knovel-disagreement',
    kind: 'star',
    experience: 'Knovel',
    prompt: 'Tell me about a time you disagreed with a teammate or manager. (Knovel: a design, library or approach.)',
    tips: ['What you argued and why, stated fairly for both sides.', 'What happened, and how you committed if you lost.'],
    themes: ['Conflict / disagreement'],
    lps: ['Have Backbone; Disagree and Commit'],
  },
  {
    id: 'ai-workflow',
    kind: 'star',
    experience: 'Knovel',
    prompt: 'How do you use AI tools in your work, and when don’t you trust them?',
    tips: ['A real example where an LLM tool helped, and one where it was wrong.', 'How you verify its output: tests, reading the diff, checking sources.'],
    themes: ['AI in your workflow'],
    lps: ['Insist on the Highest Standards'],
  },
  {
    id: 'iheart-mistake',
    kind: 'star',
    experience: 'iHeartMedia',
    prompt: 'Tell me about a time you failed or made a mistake. (iHeartMedia: one you made and caught, or someone caught.)',
    tips: ['Own your part in one sentence; spend the time on what you changed afterwards.', 'A real cost, not a disguised strength.'],
    themes: ['Failure / mistake'],
    lps: ['Learn and Be Curious', 'Earn Trust'],
  },
  {
    id: 'iheart-stakeholder',
    kind: 'star',
    experience: 'iHeartMedia',
    prompt: 'Tell me about a stakeholder who wanted something different from what you thought was right.',
    tips: ['Their reasons, stated fairly.', 'How you moved it to data or a shared goal, and how it ended.'],
    themes: ['Customer / user impact', 'Influence without authority'],
    lps: ['Customer Obsession', 'Earn Trust'],
  },
  {
    id: 'iheart-data',
    kind: 'star',
    experience: 'iHeartMedia',
    prompt: 'Tell me about work with data that informed a decision. (iHeartMedia: analytics, recommendations or audience data.)',
    tips: ['The decision it informed and who made it.', 'One thing about the data you had to check or clean first.'],
    themes: ['Customer / user impact'],
    lps: ['Dive Deep', 'Customer Obsession'],
  },
  {
    id: 'divvy-learn-fast',
    kind: 'star',
    experience: 'Divvy',
    prompt: 'Tell me about a time you had to learn an unfamiliar codebase or domain quickly. (Divvy.)',
    tips: ['What you learned first and what you skipped.', 'A concrete result and roughly how long it took.'],
    themes: ['Learning fast'],
    lps: ['Learn and Be Curious'],
  },
  {
    id: 'divvy-simplify',
    kind: 'star',
    experience: 'Divvy',
    prompt: 'Tell me about something you made simpler or faster. (Divvy: a process, tool or piece of code.)',
    tips: ['The before and after, with a real number if there is one.', 'What you chose not to do, and why.'],
    themes: ['Simplification / tradeoff'],
    lps: ['Invent and Simplify', 'Frugality'],
  },
  {
    id: 'divvy-feedback',
    kind: 'star',
    experience: 'Divvy',
    prompt: 'Tell me about feedback that changed how you work.',
    tips: ['Quote the feedback briefly and honestly.', 'The specific change, and how you checked it stuck.'],
    themes: ['Failure / mistake', 'Learning fast'],
    lps: ['Learn and Be Curious', 'Earn Trust'],
  },
  {
    id: 'hackgt-deadline',
    kind: 'star',
    experience: 'HackGT Thinketh',
    prompt: 'Tell me about a tight deadline. (HackGT Thinketh: what you cut to finish, and how the team decided.)',
    tips: ['Your specific technical contribution.', 'What you would do with another week.'],
    themes: ['Time pressure', 'Simplification / tradeoff'],
    lps: ['Deliver Results', 'Bias for Action'],
  },
  {
    id: 'gt-group',
    kind: 'star',
    experience: 'Georgia Tech',
    prompt: 'Tell me about a group project where someone wasn’t contributing. What did you do?',
    tips: ['What you did first: a direct conversation, not a complaint.', 'How the work got done and what you would change.'],
    themes: ['Conflict / disagreement', 'Influence without authority'],
    lps: ['Ownership', 'Earn Trust'],
  },
  {
    id: 'gt-project',
    kind: 'deep-dive',
    experience: 'Georgia Tech',
    prompt: 'Which course project are you proudest of technically, and what tradeoffs did you make (model choice, data quality, compute)?',
    tips: ['Two levels deep on one tradeoff: what you gave up and why.', 'What you would do with more time or compute.'],
    themes: ['Technical challenge / debugging'],
    lps: ['Dive Deep'],
  },
  {
    id: 'resume-60',
    kind: 'deep-dive',
    experience: 'Resume',
    prompt: 'Your resume says 60%. Walk me through it: what was measured, the baseline, what you changed, and how you know it was your change.',
    tips: ['Only the real number; say how it was measured.', 'Expect "how?" twice: the approach, then one implementation detail.'],
    themes: ['Ownership / delivery'],
    lps: ['Deliver Results', 'Dive Deep'],
  },
  {
    id: 'resume-15k',
    kind: 'deep-dive',
    experience: 'Resume',
    prompt: 'Your resume says 15,000+ messages a second. Walk me through the system: where the load came from, what the bottleneck was, and how you knew it held.',
    tips: ['Draw the path of one message end to end.', 'The first thing that broke (or would break) and what you did about it.'],
    themes: ['Technical challenge / debugging'],
    lps: ['Dive Deep', 'Insist on the Highest Standards'],
  },
  {
    id: 'resume-35',
    kind: 'deep-dive',
    experience: 'Resume',
    prompt: 'Your resume says +35%. What moved, why, and what was your part?',
    tips: ['The metric, the before and after, and the time window.', 'What else could explain it, and why you believe it was the change.'],
    themes: ['Customer / user impact'],
    lps: ['Customer Obsession', 'Deliver Results'],
  },
  // Project deep-dives: the learner's own builds.
  {
    id: 'deep-bank-system',
    kind: 'deep-dive',
    prompt: 'Walk through the bank system you built: the data model, the main operations, the tradeoffs you made, and what you would change.',
    tips: ['Draw the data model first (accounts, transactions, how balance is derived).', 'Pick one tradeoff, such as storing a balance vs recomputing it from transactions, and defend it.', 'Have one concrete improvement ready: validation, concurrency, or tests.'],
  },
  {
    id: 'deep-reps-app',
    kind: 'deep-dive',
    prompt: 'Walk me through this practice app you use: how exercises are stored, how code is run and checked, and where the progress data lives.',
    tips: ['Describe the flow from typing code to seeing test results in under a minute.', 'Mention one design choice and its cost, e.g. running Python in the browser vs on a server.'],
  },
  {
    id: 'deep-api-integration',
    kind: 'deep-dive',
    prompt: 'Describe a project where you called an external API. How did you handle errors, rate limits and bad data?',
    tips: ['Walk through one request end to end: request, status check, parse, validate, store.', 'Name a failure you actually hit and how the code handles it now.'],
  },
  {
    id: 'deep-data-model',
    kind: 'deep-dive',
    prompt: 'Pick one of your projects and explain its data model. Why those tables or structures, and what would break at 100x the data?',
    tips: ['Name the main entities and how they relate before any code.', 'Point to the first thing that would get slow and how you would fix it (index, pagination, caching).'],
  },
  {
    id: 'deep-hardest-part',
    kind: 'deep-dive',
    prompt: 'In your best project, what was the hardest technical part, and how did you solve it?',
    tips: ['Explain the problem so a non-expert understands why it was hard.', 'Mention the approach you tried first that did not work.'],
  },
  {
    id: 'deep-testing',
    kind: 'deep-dive',
    prompt: 'How did you test one of your projects? What did your tests catch, and what slipped through?',
    tips: ['Be concrete: which functions had tests, which edge cases, how you ran them.', 'An honest gap plus how you would close it beats claiming full coverage.'],
  },
  {
    id: 'deep-refactor',
    kind: 'deep-dive',
    prompt: 'Tell me about a time you rewrote or refactored part of your own code. What was wrong with the first version?',
    tips: ['Show the before and after shape in a sentence each.', 'Explain how you made sure behaviour did not change (tests, comparing outputs).'],
  },
  {
    id: 'deep-scale-up',
    kind: 'deep-dive',
    prompt: 'If one of your projects suddenly had 10,000 users, what would you change first?',
    tips: ['Start from the bottleneck you expect, not a list of buzzwords.', 'Mention monitoring: how you would know what is actually slow.'],
  },
  {
    id: 'deep-tradeoff',
    kind: 'deep-dive',
    prompt: 'Describe a technical decision in one of your projects where you chose between two reasonable options.',
    tips: ['State both options and what each would have cost.', 'Say what would make you revisit the decision.'],
  },
  {
    id: 'deep-next-feature',
    kind: 'deep-dive',
    prompt: 'Pick a project you built. If you had two more weeks, what would you add or fix, and in what order?',
    tips: ['Order by value to the user, and say why.', 'Include one unglamorous item (tests, error handling, docs); it signals maturity.'],
  },
  {
    id: 'why-company',
    kind: 'star',
    prompt: 'Why this company, and why this role?',
    tips: ['Name a concrete product, paper or engineering choice of theirs.', 'What you would work on in year one, and how your Knovel and ML background connects.', 'For AI labs: your honest view of responsible AI use, including when you do not delegate to it.'],
    themes: ['Why us / why this role'],
  },
]

/**
 * SQL practice sessions, done outside the app (sqlite3 in a terminal or an
 * online SQL playground). Shared tiny schema:
 *   users(id, name, city, signup_date)
 *   products(id, name, category, price)
 *   orders(id, user_id, product_id, qty, order_date, status)  -- status: 'paid' | 'refunded' | 'pending'
 */
export const SQL_CHECKLIST: { id: string; title: string; items: string[] }[] = [
  {
    id: 'sql-select-basics',
    title: 'SELECT, WHERE, ORDER BY',
    items: [
      'Set up: create users(id, name, city, signup_date), products(id, name, category, price) and orders(id, user_id, product_id, qty, order_date, status), and insert 5 users, 6 products and about 12 orders.',
      'List the name and price of every product that costs more than 20, most expensive first.',
      'List users who live in "Austin" or "Denver" and signed up in 2026, ordered by signup_date.',
      'Show the 3 most recent orders with status "paid" (ORDER BY order_date DESC, LIMIT 3).',
      'Find products whose name contains "mug" (LIKE), and users whose city is NULL.',
    ],
  },
  {
    id: 'sql-joins',
    title: 'Joins: INNER and LEFT',
    items: [
      'List every order with the user name and product name next to it (two INNER JOINs).',
      'List every user and their order ids, including users with no orders (LEFT JOIN; their order id shows as NULL).',
      'Find users who have never placed an order (LEFT JOIN ... WHERE orders.id IS NULL).',
      'Find products that have never been ordered.',
      'Explain out loud why the "never ordered" query breaks if the filter on orders goes in WHERE instead of the ON clause.',
    ],
  },
  {
    id: 'sql-group-having',
    title: 'GROUP BY and HAVING',
    items: [
      'Count orders per status.',
      'Total revenue (price * qty) per product category, for paid orders only, highest first.',
      'Number of orders per user, including users with zero orders (LEFT JOIN plus COUNT(orders.id), not COUNT(*)).',
      'Users who have spent more than 100 on paid orders (HAVING SUM(...) > 100).',
      'Categories with at least 3 distinct products ordered (COUNT(DISTINCT product_id)).',
    ],
  },
  {
    id: 'sql-subqueries',
    title: 'Subqueries',
    items: [
      'Products priced above the average product price (subquery in WHERE).',
      'Users whose ids appear in orders with status "refunded" (WHERE id IN (SELECT ...)).',
      'For each user, their most recent order date, then rewrite it using a subquery in FROM.',
      'The single most expensive product in each category (correlated subquery, or join to a grouped subquery).',
      'Rewrite one of the above with a CTE (WITH ... AS) and compare readability.',
    ],
  },
  {
    id: 'sql-window',
    title: 'One window function',
    items: [
      'Number each user\'s orders by date: ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY order_date).',
      'Use that numbering to select each user\'s first order only (wrap it in a subquery or CTE, filter rn = 1).',
      'Running total of paid revenue by order_date: SUM(price * qty) OVER (ORDER BY order_date).',
      'Explain the difference between GROUP BY (collapses rows) and a window function (keeps every row).',
    ],
  },
  {
    id: 'sql-timed-mixed',
    title: 'Mixed timed set (30 minutes)',
    items: [
      'Set a 30 minute timer; write each query before running it, then fix it.',
      'Top 3 users by paid spend, with their names and totals.',
      'Month-by-month count of new signups (group by the year-month of signup_date).',
      'For each category, the share of revenue that came from refunded orders.',
      'Users whose second order came within 7 days of their first (ROW_NUMBER, then a self-join or compare dates).',
      'Afterwards, note which query took longest and redo it cold the next SQL day.',
    ],
  },
]

/** Mon–Sat interview format practice. dow: 1 = Monday … 6 = Saturday. */
export const FORMAT_ROTATION: { dow: 1 | 2 | 3 | 4 | 5 | 6; kind: 'codesignal' | 'api' | 'debug' | 'sql' | 'assessment'; title: string; minutes: number; note: string }[] = [
  {
    dow: 1,
    kind: 'codesignal',
    title: 'CodeSignal-style 4-level build',
    minutes: 90,
    note: 'One timed build in four levels, each extending the last (e.g. an in-memory store: set/get, then filtering, then TTLs, then backup/restore). Finish level 1 cleanly before moving on; tests per level.',
  },
  {
    dow: 2,
    kind: 'api',
    title: 'API integration',
    minutes: 30,
    note: 'One rep from "API integration, offline": request, parse, validate, handle a non-200, write a summary, chain a second call. Say out loud what each error path does.',
  },
  {
    dow: 3,
    kind: 'debug',
    title: 'Debug an unfamiliar module',
    minutes: 25,
    note: 'One rep from "Debug an unfamiliar module". Read the failing tests and docstrings before editing; state the invariant each bug breaks.',
  },
  {
    dow: 4,
    kind: 'sql',
    title: 'SQL session (outside the app)',
    minutes: 30,
    note: 'Work the next SQL checklist session in sqlite3 or an online playground. Write each query before running it.',
  },
  {
    dow: 5,
    kind: 'assessment',
    title: 'Online assessment: CodeSignal GCA-style',
    minutes: 70,
    note: 'Four problems in 70 minutes, getting harder, scored by hidden tests (data/assessments.ts).',
  },
  {
    dow: 6,
    kind: 'assessment',
    title: 'Online assessment: HackerRank- or Amazon-style',
    minutes: 90,
    note: 'Alternating weeks: two Mediums and a SQL query, or the Amazon OA coding section. Scored by hidden tests.',
  },
]
