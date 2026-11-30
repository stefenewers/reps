import type { Exercise, Section } from '@/lib/types'
import { code, t } from '@/data/exercises/build'

/**
 * Graded SQL: 32 auto-checked queries for the SQL part of online assessments (HackerRank-style) and analyst roles.
 * The query runs in SQLite (Python's sqlite3 in the browser runner, public/python/harness.py `run_sql`) against the
 * `shop` dataset; a hidden variant (`shop_hidden`) adds NULLs, ties and duplicates. Expected rows come from running the
 * reference query on the same data, so a correct query in any style passes.
 */

const SCHEMA = `**Tables** (SQLite; write standard SQL):
- \`users(id, name, signup_date, country)\`: country may be NULL
- \`orders(id, user_id, amount, status, created_at)\`: status is 'paid', 'refunded' or 'pending'; amount may be NULL; user_id may not match a user
- \`events(user_id, event, ts)\`: event is 'visit', 'signup', 'cart' or 'purchase'
- \`employees(id, name, dept, salary, manager_id)\`: manager_id is NULL for the top of a chain; salary may be NULL

Dates are 'YYYY-MM-DD' text: \`substr(d, 1, 7)\` is the month, \`julianday(a) - julianday(b)\` is days between.`

interface SqlSpec {
  id: string
  title: string
  difficulty: 1 | 2 | 3 | 4 | 5
  skills: string[]
  /** The task, the output columns, and the order (if any). */
  task: string
  solution: string
  /** True when the task asks for an order: rows must come back in that order. */
  ordered: boolean
  hints: string[]
}

const py = (s: string) => JSON.stringify(s.trim())

function sql(s: SqlSpec): Exercise {
  const compare = s.ordered ? {} : { compare: 'unordered' as const }
  return code({
    id: s.id,
    title: s.title,
    skills: s.skills,
    stage: 'combine',
    repType: 'combine',
    difficulty: s.difficulty,
    minutes: s.difficulty >= 3 ? 8 : 5,
    prompt: `${s.task}\n\nWrite the query between the triple quotes.${s.ordered ? '' : ' Row order does not matter.'}\n\n${SCHEMA}`,
    starterCode: 'QUERY = """\n\n"""\n',
    solution: `QUERY = """\n${s.solution.trim()}\n"""\n`,
    tests: [
      t.eq('run_sql(QUERY, "shop")', `run_sql(${py(s.solution)}, "shop")`, { name: 'sample data', ...compare }),
      t.hidden('run_sql(QUERY, "shop_hidden")', `run_sql(${py(s.solution)}, "shop_hidden")`, { name: 'hidden data: NULLs, ties, duplicates', ...compare }),
    ],
    hints: s.hints,
  })
}

const SPECS: SqlSpec[] = [
  // ── Aggregation ──────────────────────────────────────────────────────────
  {
    id: 'sql-paid-revenue',
    title: 'Paid revenue',
    difficulty: 2,
    skills: ['sql_aggregation'],
    task: 'Return the total amount of all **paid** orders, rounded to 2 decimals. One row, one column.',
    solution: `SELECT ROUND(SUM(amount), 2) FROM orders WHERE status = 'paid'`,
    ordered: false,
    hints: ['Filter rows with WHERE before aggregating.', 'SUM ignores NULLs.'],
  },
  {
    id: 'sql-orders-per-user',
    title: 'Orders per user',
    difficulty: 2,
    skills: ['sql_aggregation'],
    task: 'For each user_id that appears in orders, return `user_id` and the number of orders, most orders first, ties by user_id ascending.',
    solution: `SELECT user_id, COUNT(*) AS n FROM orders GROUP BY user_id ORDER BY n DESC, user_id`,
    ordered: true,
    hints: ['GROUP BY user_id, COUNT(*).', 'ORDER BY can use the alias and a second key for ties.'],
  },
  {
    id: 'sql-big-spenders',
    title: 'Big spenders (HAVING)',
    difficulty: 2,
    skills: ['sql_aggregation'],
    task: 'Return the user_ids whose total **paid** amount is more than 50, in ascending order.',
    solution: `SELECT user_id FROM orders WHERE status = 'paid' GROUP BY user_id HAVING SUM(amount) > 50 ORDER BY user_id`,
    ordered: true,
    hints: ['WHERE filters rows; HAVING filters groups.', 'The condition on SUM(amount) belongs in HAVING.'],
  },
  {
    id: 'sql-monthly-revenue',
    title: 'Monthly revenue',
    difficulty: 2,
    skills: ['sql_aggregation'],
    task: 'Return `month` (YYYY-MM) and the paid revenue that month (rounded to 2), by month ascending.',
    solution: `SELECT substr(created_at, 1, 7) AS month, ROUND(SUM(amount), 2) FROM orders WHERE status = 'paid' GROUP BY month ORDER BY month`,
    ordered: true,
    hints: ['Group by a derived month column.'],
  },
  {
    id: 'sql-country-counts',
    title: 'Users per country',
    difficulty: 2,
    skills: ['sql_aggregation', 'edge_cases'],
    task: "Return `country` and the number of users, showing a missing country as 'unknown'. Most users first, ties by country ascending.",
    solution: `SELECT COALESCE(country, 'unknown') AS c, COUNT(*) AS n FROM users GROUP BY c ORDER BY n DESC, c`,
    ordered: true,
    hints: ['COALESCE replaces NULL with a value.', 'Group by the replaced value so all NULLs land together.'],
  },
  {
    id: 'sql-case-buckets',
    title: 'Order size buckets (CASE)',
    difficulty: 3,
    skills: ['sql_aggregation', 'edge_cases'],
    task: "Bucket **paid** orders: 'small' under 20, 'medium' 20 up to (not including) 50, 'large' 50 and over, 'unknown' when the amount is missing. Return `bucket` and the count, by bucket ascending.",
    solution: `SELECT CASE WHEN amount IS NULL THEN 'unknown' WHEN amount < 20 THEN 'small' WHEN amount < 50 THEN 'medium' ELSE 'large' END AS bucket, COUNT(*)
FROM orders WHERE status = 'paid' GROUP BY bucket ORDER BY bucket`,
    ordered: true,
    hints: ['CASE WHEN ... THEN ... ELSE ... END.', 'Check IS NULL first: comparisons with NULL are neither true nor false.'],
  },
  {
    id: 'sql-null-amounts',
    title: 'Missing amounts',
    difficulty: 2,
    skills: ['sql_aggregation', 'edge_cases'],
    task: 'Return two columns: how many orders have a missing amount, and the average amount (rounded to 2) over the orders that have one.',
    solution: `SELECT COUNT(*) - COUNT(amount), ROUND(AVG(amount), 2) FROM orders`,
    ordered: false,
    hints: ['COUNT(*) counts rows; COUNT(col) counts non-NULL values.', 'AVG already skips NULLs.'],
  },
  // ── Joins and anti-joins ─────────────────────────────────────────────────
  {
    id: 'sql-join-names',
    title: 'Paid orders with names',
    difficulty: 2,
    skills: ['sql_joins'],
    task: 'For every **paid** order placed by a known user, return the order `id` and the user `name`, by order id.',
    solution: `SELECT o.id, u.name FROM orders o JOIN users u ON u.id = o.user_id WHERE o.status = 'paid' ORDER BY o.id`,
    ordered: true,
    hints: ['An inner JOIN drops orders whose user does not exist.'],
  },
  {
    id: 'sql-left-join-totals',
    title: 'Every user’s paid total',
    difficulty: 3,
    skills: ['sql_joins', 'sql_aggregation'],
    task: 'Return every user’s `name` and their total **paid** amount (0 when they have none), rounded to 2, by name.',
    solution: `SELECT u.name, ROUND(COALESCE(SUM(o.amount), 0), 2) FROM users u LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid'
GROUP BY u.id, u.name ORDER BY u.name`,
    ordered: true,
    hints: ['LEFT JOIN keeps users with no orders.', 'Put the status filter in the ON clause: in WHERE it would drop those users again.'],
  },
  {
    id: 'sql-orphan-orders',
    title: 'Orders with no user (anti-join)',
    difficulty: 3,
    skills: ['sql_joins'],
    task: 'Return the ids of orders whose user_id matches no user, ascending.',
    solution: `SELECT o.id FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE u.id IS NULL ORDER BY o.id`,
    ordered: true,
    hints: ['LEFT JOIN, then keep the rows where the right side is NULL.'],
  },
  {
    id: 'sql-never-ordered',
    title: 'Users who never ordered',
    difficulty: 3,
    skills: ['sql_joins'],
    task: 'Return the names of users with no orders at all, by name.',
    solution: `SELECT name FROM users u WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id) ORDER BY name`,
    ordered: true,
    hints: ['NOT EXISTS with a correlated subquery, or LEFT JOIN ... IS NULL.'],
  },
  {
    id: 'sql-no-refunds',
    title: 'Users with no refunds (the NOT IN trap)',
    difficulty: 3,
    skills: ['sql_joins', 'edge_cases'],
    task: 'Return the names of users who have **no refunded order** (users with no orders count), by name.',
    solution: `SELECT name FROM users u WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id AND o.status = 'refunded') ORDER BY name`,
    ordered: true,
    hints: ['NOT IN (subquery) returns nothing if the subquery yields a NULL; NOT EXISTS has no such trap.'],
  },
  {
    id: 'sql-manager-names',
    title: 'Employee and manager (self-join)',
    difficulty: 3,
    skills: ['sql_joins'],
    task: 'Return each employee’s `name` and their manager’s name (NULL when they have none), by employee id.',
    solution: `SELECT e.name, m.name FROM employees e LEFT JOIN employees m ON m.id = e.manager_id ORDER BY e.id`,
    ordered: true,
    hints: ['Join the table to itself with two aliases.', 'LEFT JOIN keeps employees without a manager.'],
  },
  {
    id: 'sql-earn-more-than-manager',
    title: 'Earns more than their manager',
    difficulty: 3,
    skills: ['sql_joins', 'edge_cases'],
    task: 'Return the names of employees who earn strictly more than their manager, by name.',
    solution: `SELECT e.name FROM employees e JOIN employees m ON m.id = e.manager_id WHERE e.salary > m.salary ORDER BY e.name`,
    ordered: true,
    hints: ['Self-join, then compare columns from the two aliases.', 'A NULL salary compares as unknown and drops out.'],
  },
  // ── Dedup ────────────────────────────────────────────────────────────────
  {
    id: 'sql-duplicate-orders',
    title: 'Find duplicate orders',
    difficulty: 3,
    skills: ['sql_aggregation'],
    task: 'An order is a duplicate when another order has the same user_id, amount and created_at. Return `user_id`, `amount`, `created_at` and how many copies, for each duplicated group, by user_id.',
    solution: `SELECT user_id, amount, created_at, COUNT(*) FROM orders GROUP BY user_id, amount, created_at HAVING COUNT(*) > 1 ORDER BY user_id`,
    ordered: true,
    hints: ['Group by every column that defines "the same", keep groups with more than one row.'],
  },
  {
    id: 'sql-dedup-keep-first',
    title: 'Which duplicates to delete',
    difficulty: 4,
    skills: ['sql_window'],
    task: 'Among duplicate orders (same user_id, amount, created_at), keep the one with the lowest id. Return the ids of the rows to delete, ascending.',
    solution: `SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id, amount, created_at ORDER BY id) AS rn FROM orders) WHERE rn > 1 ORDER BY id`,
    ordered: true,
    hints: ['ROW_NUMBER() OVER (PARTITION BY the duplicate key ORDER BY id).', 'Everything with row number above 1 goes.'],
  },
  {
    id: 'sql-distinct-buyers',
    title: 'Distinct buyers per month',
    difficulty: 2,
    skills: ['sql_aggregation'],
    task: 'Return `month` (YYYY-MM) and the number of **distinct** users with a paid order that month, by month.',
    solution: `SELECT substr(created_at, 1, 7) AS month, COUNT(DISTINCT user_id) FROM orders WHERE status = 'paid' GROUP BY month ORDER BY month`,
    ordered: true,
    hints: ['COUNT(DISTINCT col).'],
  },
  // ── Window functions ─────────────────────────────────────────────────────
  {
    id: 'sql-dense-rank',
    title: 'Salary rank within department',
    difficulty: 3,
    skills: ['sql_window'],
    task: 'Return `name`, `dept`, `salary` and the salary rank within the department (highest = 1, equal salaries share a rank, no gaps). Order by dept, rank, name.',
    solution: `SELECT name, dept, salary, DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC) AS r FROM employees ORDER BY dept, r, name`,
    ordered: true,
    hints: ['RANK leaves gaps after ties; DENSE_RANK does not.'],
  },
  {
    id: 'sql-top-earner',
    title: 'Top earner per department',
    difficulty: 3,
    skills: ['sql_window'],
    task: 'Return `dept` and `name` of the highest-paid employee in each department (all of them on a tie), by dept then name.',
    solution: `SELECT dept, name FROM (SELECT dept, name, RANK() OVER (PARTITION BY dept ORDER BY salary DESC) AS r FROM employees WHERE salary IS NOT NULL) WHERE r = 1 ORDER BY dept, name`,
    ordered: true,
    hints: ['Rank inside a subquery, then filter rank = 1 outside: window functions cannot go in WHERE.'],
  },
  {
    id: 'sql-second-highest',
    title: 'Second-highest salary',
    difficulty: 3,
    skills: ['sql_aggregation', 'edge_cases'],
    task: 'Return the second-highest **distinct** salary in the company (NULL if there is none). One row.',
    solution: `SELECT MAX(salary) FROM employees WHERE salary < (SELECT MAX(salary) FROM employees)`,
    ordered: false,
    hints: ['The max of everything below the max.', 'An aggregate over no rows is NULL, which handles "none".'],
  },
  {
    id: 'sql-running-total',
    title: 'Running total per user',
    difficulty: 3,
    skills: ['sql_window'],
    task: 'For each **paid** order return `user_id`, `id`, `amount` and the user’s running total of paid amounts up to and including it (by created_at, then id). Order by user_id, created_at, id.',
    solution: `SELECT user_id, id, amount, SUM(amount) OVER (PARTITION BY user_id ORDER BY created_at, id) FROM orders WHERE status = 'paid' ORDER BY user_id, created_at, id`,
    ordered: true,
    hints: ['SUM(...) OVER (PARTITION BY ... ORDER BY ...) is a running sum.'],
  },
  {
    id: 'sql-days-between',
    title: 'Days since the previous order (LAG)',
    difficulty: 4,
    skills: ['sql_window'],
    task: 'For each **paid** order return `user_id`, `id` and the whole days since that user’s previous paid order (NULL for their first), ordered by created_at then id. Order the output by user_id, created_at, id.',
    solution: `SELECT user_id, id, CAST(julianday(created_at) - julianday(LAG(created_at) OVER (PARTITION BY user_id ORDER BY created_at, id)) AS INTEGER)
FROM orders WHERE status = 'paid' ORDER BY user_id, created_at, id`,
    ordered: true,
    hints: ['LAG(col) OVER (...) is the previous row’s value.', 'julianday difference gives days; CAST to INTEGER.'],
  },
  {
    id: 'sql-top-two-orders',
    title: 'Each user’s two largest orders',
    difficulty: 4,
    skills: ['sql_window'],
    task: 'For each user, return their two largest **paid** orders (ties: lower id first): `user_id`, `id`, `amount`. Ignore orders with no amount. Order by user_id, amount descending, id.',
    solution: `SELECT user_id, id, amount FROM (SELECT user_id, id, amount, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY amount DESC, id) AS rn FROM orders WHERE status = 'paid' AND amount IS NOT NULL)
WHERE rn <= 2 ORDER BY user_id, amount DESC, id`,
    ordered: true,
    hints: ['Top-N per group: ROW_NUMBER in a subquery, filter rn <= N.'],
  },
  {
    id: 'sql-payroll-share',
    title: 'Share of payroll by department',
    difficulty: 3,
    skills: ['sql_window', 'sql_aggregation'],
    task: 'Return `dept`, its total salary, and its percent of total company payroll rounded to 1 decimal, by dept.',
    solution: `SELECT dept, SUM(salary), ROUND(100.0 * SUM(salary) / SUM(SUM(salary)) OVER (), 1) FROM employees GROUP BY dept ORDER BY dept`,
    ordered: true,
    hints: ['A window over the aggregated rows: SUM(SUM(salary)) OVER ().', 'Multiply by 100.0, not 100, to avoid integer division.'],
  },
  {
    id: 'sql-first-order-status',
    title: 'Status of each user’s first order',
    difficulty: 3,
    skills: ['sql_window'],
    task: 'For each user_id in orders, return the status of their first order (earliest created_at, then lowest id): `user_id`, `status`, by user_id.',
    solution: `SELECT user_id, status FROM (SELECT user_id, status, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at, id) AS rn FROM orders) WHERE rn = 1 ORDER BY user_id`,
    ordered: true,
    hints: ['ROW_NUMBER() = 1 per partition picks one row per group.'],
  },
  {
    id: 'sql-mom-growth',
    title: 'Month-over-month revenue change',
    difficulty: 4,
    skills: ['sql_window', 'sql_aggregation'],
    task: 'Return `month`, the paid revenue that month and the change from the previous month with paid revenue (NULL for the first), all rounded to 2, by month.',
    solution: `WITH m AS (SELECT substr(created_at, 1, 7) AS month, SUM(amount) AS rev FROM orders WHERE status = 'paid' GROUP BY month)
SELECT month, ROUND(rev, 2), ROUND(rev - LAG(rev) OVER (ORDER BY month), 2) FROM m ORDER BY month`,
    ordered: true,
    hints: ['Aggregate in a CTE first, then LAG over the monthly rows.'],
  },
  // ── Funnels and cohorts ──────────────────────────────────────────────────
  {
    id: 'sql-funnel-counts',
    title: 'Funnel: users at each step',
    difficulty: 3,
    skills: ['sql_aggregation'],
    task: 'Return one row with four columns: the number of distinct users who had a visit, a signup, a cart and a purchase event.',
    solution: `SELECT COUNT(DISTINCT CASE WHEN event = 'visit' THEN user_id END), COUNT(DISTINCT CASE WHEN event = 'signup' THEN user_id END),
COUNT(DISTINCT CASE WHEN event = 'cart' THEN user_id END), COUNT(DISTINCT CASE WHEN event = 'purchase' THEN user_id END) FROM events`,
    ordered: false,
    hints: ['Conditional aggregation: COUNT(DISTINCT CASE WHEN ... THEN user_id END).'],
  },
  {
    id: 'sql-signup-conversion',
    title: 'Signup-to-purchase conversion',
    difficulty: 3,
    skills: ['sql_joins', 'sql_aggregation'],
    task: 'Of the users with a signup event, what percent also have a purchase event? One value, rounded to 1 decimal.',
    solution: `SELECT ROUND(100.0 * COUNT(DISTINCT p.user_id) / COUNT(DISTINCT s.user_id), 1) FROM events s LEFT JOIN events p ON p.user_id = s.user_id AND p.event = 'purchase' WHERE s.event = 'signup'`,
    ordered: false,
    hints: ['Start from signups, LEFT JOIN purchases, count distinct on each side.'],
  },
  {
    id: 'sql-cart-abandoners',
    title: 'Cart abandoners',
    difficulty: 3,
    skills: ['sql_joins'],
    task: 'Return the distinct user_ids with a cart event and no purchase event, ascending.',
    solution: `SELECT DISTINCT user_id FROM events c WHERE event = 'cart' AND NOT EXISTS (SELECT 1 FROM events p WHERE p.user_id = c.user_id AND p.event = 'purchase') ORDER BY user_id`,
    ordered: true,
    hints: ['An anti-join on the same table.'],
  },
  {
    id: 'sql-days-to-purchase',
    title: 'Days from signup to first purchase',
    difficulty: 3,
    skills: ['sql_joins', 'sql_aggregation'],
    task: 'For each user with a purchase event, return `id` and the whole days from their signup_date to their first purchase, by id.',
    solution: `SELECT u.id, CAST(julianday(MIN(e.ts)) - julianday(u.signup_date) AS INTEGER) FROM users u JOIN events e ON e.user_id = u.id AND e.event = 'purchase'
GROUP BY u.id, u.signup_date ORDER BY u.id`,
    ordered: true,
    hints: ['MIN(ts) per user is the first purchase.'],
  },
  {
    id: 'sql-cohort-retention',
    title: 'Signup cohorts: who came back',
    difficulty: 4,
    skills: ['sql_aggregation', 'sql_joins'],
    task: 'Group users by signup month. For each cohort return `month`, the number of users, and how many of them had a visit in a **later** month than they signed up. By month.',
    solution: `WITH c AS (SELECT id, substr(signup_date, 1, 7) AS m FROM users)
SELECT m, COUNT(*), SUM(CASE WHEN EXISTS (SELECT 1 FROM events e WHERE e.user_id = c.id AND e.event = 'visit' AND substr(e.ts, 1, 7) > c.m) THEN 1 ELSE 0 END)
FROM c GROUP BY m ORDER BY m`,
    ordered: true,
    hints: ['A CTE for the cohort, then a correlated EXISTS per user.', 'SUM(CASE WHEN ... THEN 1 ELSE 0 END) counts the ones that match.'],
  },
  {
    id: 'sql-multi-month-visitors',
    title: 'Visitors across months',
    difficulty: 2,
    skills: ['sql_aggregation'],
    task: 'Return the user_ids with visit events in at least two different months, ascending.',
    solution: `SELECT user_id FROM events WHERE event = 'visit' GROUP BY user_id HAVING COUNT(DISTINCT substr(ts, 1, 7)) >= 2 ORDER BY user_id`,
    ordered: true,
    hints: ['COUNT(DISTINCT month) in HAVING.'],
  },
]

export const SQL_EXERCISES = SPECS.map(sql)

export const sections: Section[] = [
  {
    id: 'prep-sql',
    title: 'SQL, graded',
    summary: 'Joins, anti-joins, aggregation, NULLs, dedup, window functions, funnels and cohorts. Checked against hidden data.',
    exercises: SQL_EXERCISES,
  },
]
