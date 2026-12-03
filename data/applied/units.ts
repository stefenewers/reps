/**
 * The applied pathway (primary lane from Dec 3), in teaching order. Lessons, micro-reps and cases attach to a unit by
 * id (data/applied/index.ts derives the lists), so content files never edit this one.
 */
export interface AppliedUnitMeta {
  id: string
  code: string
  title: string
  why: string
  proof: string
  prerequisites: string[]
}

export const APPLIED_UNIT_META: AppliedUnitMeta[] = [
  { id: 'p01', code: 'P01', title: 'Web systems', why: 'Every support ticket starts with a user action in a browser or client. You need to say which layer broke.', proof: 'Trace a form submission and identify the layer of failure.', prerequisites: [] },
  { id: 'p02', code: 'P02', title: 'API consumer', why: 'Most product-support work is reproducing a customer’s API call and finding what is wrong with it.', proof: 'Reproduce and correct a failed request.', prerequisites: ['p01'] },
  { id: 'p08', code: 'P08', title: 'Product and support', why: 'Interviews grade judgment: what the customer needs, how bad it is, what to say, and who owns the next step.', proof: 'Resolve or escalate an ambiguous ticket with evidence.', prerequisites: ['p01'] },
  { id: 'p04', code: 'P04', title: 'Data', why: 'Scope and impact come from data: which records, how many customers, since when.', proof: 'Find the affected records and explain the evidence.', prerequisites: ['p01'] },
  { id: 'p03', code: 'P03', title: 'Backend', why: 'Reading and fixing a route or service is the core of “can this person work in our code?”.', proof: 'Build and test a small endpoint.', prerequisites: ['p02'] },
  { id: 'p06', code: 'P06', title: 'Debug workflow', why: 'Unfamiliar-codebase debugging is the most common practical round for product/support engineers.', proof: 'Locate an unknown defect in a small repo and fix it safely with a regression test.', prerequisites: ['p03'] },
  { id: 'p05', code: 'P05', title: 'Frontend integration', why: 'Customers report what they see; you trace it from the button to the database and back.', proof: 'Trace a user action through to the database and the rendered response.', prerequisites: ['p03'] },
  { id: 'p07', code: 'P07', title: 'Integrations', why: 'Webhooks, retries and duplicate events cause a large share of real API-company tickets.', proof: 'Diagnose a duplicate or missing event and give a safe replay plan.', prerequisites: ['p02', 'p04'] },
  { id: 'p09', code: 'P09', title: 'Production awareness', why: 'Telling client, platform and third-party failures apart decides who acts next.', proof: 'Distinguish client, platform and third-party failures.', prerequisites: ['p06', 'p07'] },
  { id: 'p10', code: 'P10', title: 'Practical assessment', why: 'Take-homes and timed builds test incremental work under changing rules.', proof: '45–60 minutes of independent investigation plus implementation.', prerequisites: ['p06'] },
  { id: 'p11', code: 'P11', title: 'AI-assisted work', why: 'Teams expect you to use AI tools well: grounded prompts, reviewed diffs, verified output.', proof: 'Explain and independently validate a generated change.', prerequisites: ['p06'] },
]
