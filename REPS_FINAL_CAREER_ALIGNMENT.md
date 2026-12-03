# REPS — Final career alignment patch

**Implementation directive for Claude Code | 2026-12-03 | `stefenewers/reps`**

## 0. Mission and authority

Implement the final substantive REPS modification before the learner lands a job. Primary objective: a signed full-time offer by **February 28, 2027**, ideally a US-remote/Eastern-time startup technical product/support engineering or technical specialist role with $100k–$150k base (core target $100k–$130k; consider compelling $90k+ roles). Secondary objective: preserve a viable SWE I interview path. Neither the salary nor offer date is a guarantee. Do not position support as a temporary stepping stone in interviews.

The learner has a Junction Product Engineer, Support interview during December 7–12; exact day and round unknown. Nadani, a practicing SWE and tutor, assesses Python primitives/data structures as sufficient to begin applied work, but identifies a gap in APIs, tracing user actions through services, codebase navigation and integrated implementation. Previous candidate experience includes JSON/error investigation and product comprehension; tutor recalls a multi-function parcel-system assessment. These are observations, not proof of mastery or disclosed Junction questions.

**REPS is the tile and mortar; Nadani is the grout and polish.** REPS must teach, demonstrate, scaffold, practice, assess, remediate and schedule independently. Nadani is optional for live feedback and occasional mock interviews. No required human attendance, no mandatory external video availability, no AI key dependency for core progress.

Execute the patch, not merely a plan. Preserve existing UI, architecture, data, IDs and algorithms. Prioritize a working learning experience immediately; no REPS 3.0, redesign, generalized LMS, new auth, new database service, remote execution infrastructure or sprawling IDE clone. Aim for a two-to-three-day engineering budget as a scope constraint, not a promised duration. If a richer feature exceeds scope, deliver its functional minimal version or runnable local lab with instructions and assessment, not a placeholder. Freeze feature expansion after release; only defects, inaccurate content and interview-driven adjustments until an offer. Do not push/deploy without separate authorization.

## 1. Evidence ledger and hiring implications

Research snapshot December 3, 2026. Employer listings are examples, not a comprehensive market survey; openings, salary and eligibility can change. Search-index excerpts were available for Ashby-hosted roles, but direct rendering requires JavaScript. Recheck before applying; do not claim complete hiring-stage knowledge or invent compensation.

| ID | Source and link | Evidence / implication |
|---|---|---|
| J1 | [Junction Product Engineer, Support](https://jobs.ashbyhq.com/Junction/e1fc1b0c-7e17-467c-977b-947c509debb0), [official careers](https://www.junction.com/careers) | East Coast US remote; $90k–$130k plus equity. Engineering-facing support in healthcare APIs, code/log investigation. Anchor role. |
| J2 | [Astra API Support Specialist](https://jobs.ashbyhq.com/astra/c21d5f3a-45cc-4141-9d4a-ff2765eafe97/) | US remote; 1–3 years; scripting, SQL, API testing and logs; production coding not required. Strong early-career comparator. Salary not verified. |
| J3 | [Runpod Technical Support Engineer L1](https://jobs.ashbyhq.com/runpod/f9f9e6f1-4203-4ea9-a9b4-4a108e684372?src=linkedin) | US remote; at least 2 years of scripting/Python/SQL; troubleshooting and communication. Salary not verified. |
| J4 | [Databento L1 Support Engineer](https://job-boards.greenhouse.io/databento/jobs/7676362?gh_src=5bf7cb9d1us) | Remote; 2+ years adjacent experience; $65k–$150k tier-one-location band, not guaranteed Atlanta compensation. Command-line debugging and APIs. |
| J5 | [Agave Technical Support Engineer](https://jobs.ashbyhq.com/Agave/a263e45f-e86e-4c78-882e-a79da649e861) | APIs, JSON, simple SQL and queue ownership; employer describes a 1–2h multi-customer case study and in-person SF final interviews. Remote travel caveat. |
| J6 | [Fieldguide Technical Support Engineer](https://www.ycombinator.com/companies/fieldguide/jobs/qRQdsl8-technical-support-engineer) | US remote; $110k–$135k; 3+ years (stretch); SQL/API/integration understanding and documentation. |
| J7 | [Ashby Product Support Engineer](https://jobs.ashbyhq.com/ashby/80c20b00-c3c3-441b-95bd-56eb870e77fb) | Remote US/Canada; audit logs, reproductions, internal tools, engineering handoff. Experience/compensation must be rechecked. |
| I1 | [GitLab associate/support engineer job family](https://handbook.gitlab.com/job-description-library/engineering/support-engineer/) | Early-career technical debugging is a recognized level. |
| I2 | [GitLab support interviewing](https://handbook.gitlab.com/handbook/hiring/interviewing/customer-support-interviewing/) and [support hiring](https://handbook.gitlab.com/handbook/support/managers/hiring/) | Actual employer guidance on practical customer scenarios and technical interviewing; not a Junction format. |
| I3 | [GitLab support responsibilities](https://handbook.gitlab.com/handbook/support/support-engineer-responsibilities/) | Ticket ownership, live troubleshooting, communication and resolution matter alongside technical diagnosis. |

Prioritize jobs with 0–3 years or equivalent adjacent experience, real software investigation, API-first/B2B SaaS/devtools/healthtech/fintech/AI products; exclude staff/senior/lead roles from core targets. Pure helpdesk and quota-heavy sales roles are low priority. Search product support engineer, technical support engineer, developer support engineer, API support specialist, technical product specialist, application support engineer, integration support engineer, support-focused product engineer. Secondary SWE I/junior backend/full-stack. Stretch solutions/implementation engineer only when requirements fit. Suggested application split 60% primary, 30% SWE, 10% adjacent; change with observed conversion. Sources: [YC jobs](https://www.ycombinator.com/jobs), [Wellfound](https://wellfound.com/jobs), [LinkedIn](https://www.linkedin.com/jobs/), employer career pages. No scraped application automation required.

## 2. Repository reconnaissance — mandatory before edits

Read `AGENTS.md`, `CLAUDE.md`, `README.md`, `REPS_2_MASTER_SPEC.md`, current docs, package scripts and recent git history; check dirty state and preserve user edits. Existing README's original 14-week plan is stale relative to recent commits. Relevant evidence:

- [Dec 2 roadmap commit](https://github.com/stefenewers/reps/commit/7c2196af115ad40ec3b063c1657574526f84d048): January 11 applications, January 19 mocks, April 30 offer goal. Supersede future schedule only.
- [Dec 2 level-up commit](https://github.com/stefenewers/reps/commit/26a1ff8cd6447592a29970f1efbcd37234a6c479): small doses from Dec 18.
- [SQL commit](https://github.com/stefenewers/reps/commit/c987ed50af56650847f2eef9703bc2238076a382): 32 graded SQL queries.
- [Assessment formats](https://github.com/stefenewers/reps/commit/ede562f4ce4091bc764af9385ab54652158a69b0): timed assessments and four-level builds.

Known paths (inspect actual definitions; do not assume every proposed identifier exists):

| Path | Surgical action |
|---|---|
| `data/course/sprint.ts` | Date-effective primary/secondary allocation; preserve `SPRINT_UNITS`, `SPRINT_PATHS`, `BIG_TECH_PACK`, prior targets and prereqs. |
| `data/course/job-search.ts` | Start now; replace April-first search schedule with February goal; preserve existing display API or migrate consumers together. Current guidance is untracked/outside app: keep it that way unless trivial reuse. |
| `lib/course/prep-plan.ts` | Add applied block before timed DSA; existing `PrepDay`, `timedPicks`, `AI_RAMP`, `DESIGN_RAMP`, `PrepFormat` and `readyStatuses` are reuse points. Existing light day currently omits format; explicitly schedule light applied work. |
| `data/course/prep-content.ts` | Reuse STAR+R and project prompts; add truthful support-specific prompts. Do not fabricate résumé claims. |
| `lib/course/daily-plan.ts`, `sprint-day.ts`, `sprint-plan.ts`, `phase.ts`, `data/course/calendar.ts` | Trace actual routing and done-for-today contract. Introduce date-effective overlay from Dec 3 independent of old sprint completion. Keep historical day rendering invariant. |
| `data/course/schedule.ts`, `units.ts`, `lessons.ts`, `gates.ts`, `data/course/content/` | Reuse lesson/demo/rebuild/gate conventions; add namespaced applied content with explicit prerequisites. Do not alter historical CURATED entries. |
| `data/exercises/course/prep.ts`, `sql.ts`, `labs-sprint.ts`, `data/exercises/build.ts`, `data/assessments.ts` | Reuse graded SQL, debug reps, practical builds and assessment formats. Audit duplication before adding. |
| `public/python/harness.py`, `public/python/worker.js`, `lib/coach/`, `lib/mastery.ts`, `lib/storage/` | Extend narrowly; reuse execution, timeout, test verification, hints, persistence, repair. |
| `app/plan/page.tsx`, `app/interview/page.tsx`, `app/assessment/[format]/page.tsx` and actual Today/Learn/Progress components | Surface primary lane, simulations, resource library and separate readiness; preserve nav and design system. |
| `lib/course/__fixtures__/pre-sprint-snapshot.json`, `lib/course/daily-plan.test.ts`, existing schedule tests | Add regression tests; never rewrite historical snapshots to hide changes. |

Inspect current repo authoring guide and package scripts. Create a concise implementation checklist, baseline test report and content inventory before editing. No access to live learner progress is assumed by this spec: runtime selection must use existing attempts/mastery, not guessed completed units.

## 3. Canonical schedule and daily contract

Use America/New_York date semantics consistent with existing local-date helpers. Effective date 2026-12-03. Sunday rest; preserve existing holiday rest Dec 24–26, Dec 31, Jan 1; light window Dec 18–Jan 18 inclusive. Do not add holiday debt or mandatory makeup days. Upcoming actual interview date configurable via existing settings if available, otherwise a small date input or editable plan constant; no hard-coded assumption about interview round.

| Dates | Primary work | Secondary SWE | Job-search output |
|---|---|---|---|
| Dec 3–6 | Junction product/docs, HTTP/JSON/DevTools, request/response, logs, short cases, intro | 20–30 min retrieval on training days | Tailor resume and role list, start applications now |
| Dec 7–12 | Interview override, Python API client, basic routes, validation, SQL, first support mock | 30–40 min/day, 2 timed problems/week | 3–5 targeted applications/training day, follow-ups |
| Dec 14–17 | Parcel API + persistence + frontend, tests, code navigation, seeded defects | Essential outstanding sprint paths, 30–40 min/day | Keep pipeline moving |
| Dec 18–Jan 3 | Light API/log/SQL cases, webhooks, auth, timezones; one narrow task per day | 15–25 min/day; 1–2 timed problems/week | 1–2 applications or outreach actions per available day |
| Jan 4–18 | Light but consistent unfamiliar cases, documentation, escalation, take-home practice | 15–25 min/day, next ready Level-up skills | Apply/network; first readiness checkpoint Jan 4 |
| Jan 19–31 | Full mixed mocks, multi-file code fixes, integrations, practical timed builds | 35–40 min/day, 2–3 timed problems/week, periodic OA | Interview-specific preparation and pipeline review |
| Feb 1–28 | Conversion, remediation from real interviews, maintain technical breadth | 25–40 min/day unless live interview overrides | Continue applications until signed offer; negotiate and confirm start date |

Full day target 220 min including job search: 30 concept/video, 30 micro-reps, 60 practical lab/case, 30 mock/communication, 40 SWE, 30 applications. Light day 60–90 min total: 15–20 concept/review, 25–35 applied case, 15–20 DSA, 5–15 search/communication. Never stack every format every day. A mock can replace the case and communication block. Active interview prep can replace other scheduled work; defer noncritical units, do not grant fake passes. No future work after Feb 28 required for primary readiness; keep secondary library available. Weekly review uses mature application cohorts, screens, technical rounds, finals and offers; not universal conversion targets. Two truthful résumé variants, daily outreach and follow-ups around seven days; no requirement to apply to mismatched positions to hit counts.

### First four training days: usable at release

- Dec 3: HTTP mental model; inspect request/response; methods/status codes, JSON parsing and a 401 vs 403 case. 90-second intro and Junction product summary. DSA retrieval.
- Dec 4: API keys/headers, curl/Postman, query params, pagination, 422 and 429 cases; create a short Python response parser; customer response. DSA retrieval.
- Dec 5: read Junction docs; trace device connection and lab-order workflow; simulated missing data investigation; SQL filtering; independent 30-minute mock. DSA retrieval.
- Dec 6 is Sunday: rest unless learner explicitly chooses optional interview rehearsal; no mandatory backlog.
- Dec 7 onward: interview day override; rehearse product explanation, questions, evidence-based troubleshooting and truthful examples. Do not assert Junction uses any specific test unless recruiter confirms.

### Secondary SWE lane

Keep existing mastery/prerequisite graph and cold repairs. Maintain hash maps, arrays/strings, sets, sorting, two pointers, sliding window, stacks, binary search, linked lists. Complete outstanding core heaps/intervals, queues, recursion, trees, BFS/DFS and grids. Then use existing `BIG_TECH_PACK`: graphs/topological sorting, 1D DP, BST, cycles, backtracking, 2D DP/greedy, tries, fast/slow. Schedule next ready item rather than forcing all due; prioritize representative capstones and preserve the rest as library. Use 2–3 timed problems/full week, 1–2/light week; OA every 1–2 full weeks if capacity. No DSA readiness gate may block applied interview practice. Do not remove existing content or pretend advanced DSA has been mastered by February. Keep independent SWE readiness indicator.

## 4. Learning architecture and curriculum

Every new competency must have: why it matters → vocabulary and mental model → worked trace → curated reading/video with a purpose → guided rebuild → active micro-reps → seeded failure → unfamiliar transfer → cold gate → repair. Provide expected outputs and common misconceptions. Videos are supplemental, not mastery evidence; required learning works offline without videos or paid API keys. Use the existing lesson renderer, demonstrations and scaffolds before creating new primitives.

| Unit | Teach and practice | Independent proof |
|---|---|---|
| P01 Web systems | Browser/client/server, URL, DNS/TLS basics, HTTP methods/status/headers/body, JSON, browser Network panel | Trace form submission and identify layer of failure |
| P02 API consumer | curl, Postman, Python parsing, query params, auth, pagination, timeouts, 4xx/5xx, rate limits | Reproduce and correct a failed request |
| P03 Backend | Functions/modules, route/service/repository split, FastAPI CRUD, validation, exceptions | Build and test a small endpoint |
| P04 Data | SQLite, schema, primary/foreign keys, joins, NULL, aggregates, duplicates, timestamps, read-only queries | Find affected records and explain evidence |
| P05 Frontend integration | Minimal HTML form + fetch; state, response handling, CORS basics | Trace user action through database and render response |
| P06 Debug workflow | Reproduce, expected/actual, scope, traceback, logs, correlation IDs, hypotheses, debugger, Git diff, regression tests | Locate unknown defect in a small repo and fix safely |
| P07 Integrations | Auth vs authorization, API keys, webhooks/polling, retries/backoff, idempotency, out-of-order events | Diagnose duplicate or missing event; safe replay plan |
| P08 Product and support | Read docs, customer intent, prioritization, impact/severity, workaround, escalation, written updates | Resolve or escalate ambiguous ticket with evidence |
| P09 Production awareness | Monitoring/logs/metrics, timezones, dependency failure, permissions, redaction, safe mitigation | Distinguish client, platform and third-party failures |
| P10 Practical assessment | Incremental class/functions, changing business rules, tests, realistic take-home and mixed mock | 45–60 min independent investigation + implementation |
| P11 AI-assisted work | Evidence-grounded prompting, review diff, test, verify docs, protect secrets | Explain and independently validate generated change |

One growing teaching app: parcel management (customers, packages, shipments, tracking events). Stages: pure Python functions → in-memory service → SQLite repository → FastAPI routes → minimal frontend → simulated webhook deliveries → logging/tests → defects. Separate unfamiliar assessment fixtures in healthcare, e-commerce, SaaS, payments and AI workflow. Never use real patient or customer data. No real API credentials; mock all network dependencies. Learner must experience a genuine localhost request/response in one documented external lab, not only a simulated browser UI. Provide setup/reset, commands, expected output, troubleshooting and a completion artifact. Avoid deploying learner servers.

## 5. Resource registry — seed material

Search results checked Dec 3; video listings verified by title/URL, not watched in full. Timestamps only when surfaced in indexed descriptions; don't invent other timestamps or durations. Claude must recheck availability and preview selected segments before marking a resource required. If unable, label optional and provide exact in-app fallback. For long courses, select short chapters rather than assign whole courses. Store resource ID, unit ID, title, publisher, URL, type, section/start/end if verified, estimated study minutes (label estimate), learning goal, follow-up task, verified date, fallback lesson ID. Do not copy transcripts or third-party exercises wholesale.

| ID | Link | Assign / active follow-up |
|---|---|---|
| R01 | [MDN How the web works](https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works) | P01: trace one request from browser to server; draw response flow. |
| R02 | [MDN HTTP overview](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview), [methods](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Methods), [status](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status) | P01–02: construct requests; compare 200/201/202/400/401/403/404/409/422/429/500/503. |
| V01 | [freeCodeCamp APIs for Beginners](https://www.youtube.com/watch?v=GZvSYJDk-us) | P01–02: introductory chapters; Python helper libraries chapter starts 1:24:40 per indexed description; verify endpoint before assignment. Parse example payload independently. |
| V02 | [freeCodeCamp Postman Beginner's Course](https://www.youtube.com/watch?v=VywxIQ2ZXw4), [course outline](https://www.freecodecamp.org/news/learn-how-to-use-postman-to-test-apis/) | P02: HTTP chapter starts 0:07:07 per indexed description; select request construction section after verifying chapters. Fix request and record evidence. Older UI may differ. |
| R03 | [Chrome DevTools Network hands-on tutorial](https://developer.chrome.com/docs/devtools/network/) | P01/P05: inspect headers, payload, response, status, timing in localhost teaching app. |
| R04 | [FastAPI tutorial](https://fastapi.tiangolo.com/tutorial/) | P03: first steps, path/query parameters, request body, errors; build route. |
| V03 | [Corey Schafer FastAPI Part 1](https://www.youtube.com/watch?v=7AMjmCTumuo) | P03: run app, routes and interactive docs; rebuild without walkthrough. |
| V04 | [Corey Schafer full FastAPI course](https://www.youtube.com/watch?v=iukOehU5aF4) | P03–07 optional chapter source; select only relevant chapter after checking timestamps, not entire course. |
| R05 | [SQLBolt](https://sqlbolt.com/topics) | P04: lessons 1–4, 6–8, 10–11 as appropriate; reuse existing graded SQL and solve affected-record case. |
| R06 | [MDN Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch) | P05: response.ok versus network exception; fix frontend error handling. |
| R07 | [pytest getting started](https://docs.pytest.org/en/stable/getting-started.html), [FastAPI TestClient](https://fastapi.tiangolo.com/tutorial/testing/) | P06: reproduce failure with test; prove fix does not break existing behavior. |
| R08 | [GitLab support interviewing](https://handbook.gitlab.com/handbook/hiring/interviewing/customer-support-interviewing/) | P08/P10: study real employer format; conduct synthetic mock. |
| R09 | [Agave role and case-study description](https://jobs.ashbyhq.com/Agave/a263e45f-e86e-4c78-882e-a79da649e861) | P08/P10: multi-customer prioritization take-home. No reproduction of private questions. |
| R10 | [GitLab support responsibilities](https://handbook.gitlab.com/handbook/support/support-engineer-responsibilities/) | P08: write customer update, engineering escalation and follow-up. |

Additional first-party resources to validate before adding (not independently verified in this research pass): [Junction docs](https://docs.junction.com/), [Stripe webhooks](https://docs.stripe.com/webhooks), [Python logging](https://docs.python.org/3/howto/logging.html), [Python pdb](https://docs.python.org/3/library/pdb.html), [Postman docs](https://learning.postman.com/docs/), [Git documentation](https://git-scm.com/docs/git-diff), [Requests quickstart](https://requests.readthedocs.io/en/latest/user/quickstart/). Use these to fill P02/P06/P07/P09 gaps. Find 3–5 additional concise verified videos for SQL, debugging, webhooks and support interviewing if credible; otherwise use self-contained demos. Do not pretend a generic IT helpdesk interview is a product engineering interview. No authentic recorded Junction interview was verified; synthetic worked interviews are the default.

## 6. Interview tooling — functional formats, not cosmetic screens

Use existing editor, layout tokens and assessment routes. Proposed new discriminated content types are guidance, adapt to actual schema. Build one reusable case workspace with tabs, not four independent apps.

```ts
// illustrative contract; integrate with actual types
interface InvestigationCase {
  id: string; unitIds: string[]; title: string;
  kind: 'api' | 'sql' | 'codebase' | 'ticket' | 'product';
  difficulty: 1 | 2 | 3 | 4 | 5; minutes: number;
  customerReport: string; expectedBehavior: string;
  files: { path: string; language: string; text: string; editable: boolean }[];
  evidence: { id: string; label: string; kind: string; text: string }[];
  deliverables: string[]; hints: string[];
  rubricId: string; testFixtureId?: string; workedExampleId?: string;
  repairUnitIds: string[];
}
```

Keep solution/rubric exemplars separate from learner-visible case data until submission. In client-only single-user app, tests are not truly secret; do not advertise secure proctoring. Use deterministic test data and normalized grading. Persist drafts and result evidence with existing storage contracts; use additive namespace/optional fields or existing attempt metadata if suitable. Check export/import and local/remote sync roundtrip, backward compatibility, idempotence. No destructive migration.

### A. API playground

Editable method/path/query/headers/body; documentation pane; Send produces deterministic response from fixture/state (not external network); status, latency labeled simulated, JSON and request history. Invalid JSON, wrong headers, missing fields, pagination, rate limits and server errors must respond to actual edited input. Add reset. Never allow arbitrary outbound URLs. Include scenarios where success response is semantically wrong. Teach curl and Postman equivalents in lesson. Use actual local FastAPI lab separately.

### B. Multi-file codebase investigation

Ticket left/top; explorer and file tabs; editable starter files, read-only docs/logs/JSON; run tests and show stdout/errors; notes and final submission. Do not point to bug file in cold case. Reuse editor and worker. Minimal approach: use Pyodide MEMFS case-specific workspace with sanitized relative paths; inspect existing worker version and APIs, use fresh namespace/module cache or fresh worker per run as needed, clear temp files, enforce existing timeout/cancellation. Test imports and state isolation across runs/cases. No package install or arbitrary fetch needed. Use stdlib for browser fixtures; external FastAPI labs for server-specific features. If multi-file integration is risky, provide ZIP/local repo fixture and CLI test harness with existing completion tracking; still make evidence/assessment accessible in REPS.

### C. Ticket/SQL/product investigation

Customer report, docs excerpt (original synthetic documentation), logs, request history, sample database; editable notes, SQL runner reuse, findings and resolution. Include insufficient-evidence cases, user configuration errors, documentation misunderstandings, internal defects, dependency outages and multiple simultaneous tickets. Require concrete evidence identifiers, not generic prose. SQL investigation read-only; separate intentional data-mutation labs. No requirement to fix code when escalation or workaround is appropriate.

### D. Progressive implementation

Reuse four-level builds. Start with parcel create/retrieve; add transition rules; add external event processing; add duplicate/out-of-order handling. Preserve earlier code, run cumulative tests at each stage, reveal requirements incrementally. Include another unfamiliar domain assessment. Do not call a one-function LeetCode question a practical build.

### UI formatting and accessibility

Keep existing REPS shell, typography, spacing, components and colors. Today shows primary applied task first, secondary SWE block collapsed/compact, optional mentor suggestion and realistic minutes; done state reflects required items only. Learn shows sequential lesson cards with duration, purpose, verified resource link, active task, fallback. Interview groups worked examples and cold mocks; no new nav item. Case desktop: ticket/evidence column (~30%), work area (~70%), tabs for files/API/SQL/logs/notes; mobile stacks panes with usable tabs. Use monospace only for code/logs/JSON, readable prose, status labels in text not color alone, keyboard focus, tab semantics, no forced horizontal page scroll. Timer starts on explicit Start, pauses only in guided mode, records elapsed time; refresh restores state. No auto-playing video or modal traps. Cite technical implementation references: [Pyodide filesystem](https://pyodide.org/en/stable/usage/file-system.html), [Pyodide FAQ](https://pyodide.org/en/stable/usage/faq.html). Verify APIs against installed version, not latest docs alone.

## 7. Content inventory and concrete case bank

Targets count existing suitable content after audit, not automatically all new. Minimum release: 11 complete unit pathways, 40 focused active micro-reps, 12 API cases, 8 SQL investigation cases, 8 multi-file cases, 12 ticket cases, 4 progressive builds, 4 product comprehension cases, 6 timed mixed mocks, 3 annotated worked interviews. Cases can overlap formats when each has actual distinct deliverables; do not double-count identical copies. Stretch only after minimum works: 60 micro-reps, 20 API, 12 SQL, 15 codebase, 20 ticket, 6 builds, 5 product, 8 mocks. Favor fewer deep, fully executable fixtures over shallow volume; report honest shortfall if scope cap forces it, but prioritize complete core pathways.

Seed cases (all synthetic; use different IDs/data, not actual employer questions):

| Case | Evidence and task | Expected assessment |
|---|---|---|
| A01 Missing API key | request/401/docs | correct header and verify success; never echo secret |
| A02 Tenant mismatch | valid auth/403 | distinguish authentication from authorization; don't bypass |
| A03 Invalid order | 422 field errors | correct body and explain validation |
| A04 Missing second page | cursor response and client code | fetch all pages without duplicates |
| A05 Rate limit | 429 + Retry-After | bounded retry and no uncontrolled loop |
| A06 Accepted not complete | 202 and event log | explain async state and next check |
| A07 Wrong environment | base URL/test-vs-prod docs | correct environment using mock data |
| A08 Timeout | logs and retry config | bounded timeout and idempotency |
| A09–12 | malformed JSON, 404 wrong ID, 500 dependency, successful wrong filter | varying diagnosis and verified request |
| S01–08 | missing joined record; duplicate event; NULL status; timestamp boundary; tenant mismatch; aggregation double count; latest event; affected-customer count | actual query on hidden variant data, explain result |
| C01 | parcel transition bug in service | inspect files, add regression test |
| C02 | pagination off-by-one | fix client and preserve prior results |
| C03 | duplicate payment/event | idempotent handler, no unsafe deletion |
| C04 | timezone cutoff drops events | correct UTC conversion and edge test |
| C05 | malformed response handling | distinguish missing key, null and invalid type |
| C06 | repository filter wrong tenant | fix scoped query, test isolation |
| C07 | stale cache/incorrect invalidation | reproduce and safe fix |
| C08 | external dependency error swallowed | preserve meaningful failure and retry boundaries |
| T01–12 | combine above plus outage, user misunderstanding, unclear evidence, competing queue priorities | customer update, evidence, escalation/workaround and next owner; some no code changes |
| B01–04 | parcel, booking, event ingestion, inventory | cumulative four-level assessments |
| D01–04 | synthetic API product docs, Junction public product mapping, payment workflow, SaaS permissions | explain user journey, map API/entities, ask clarifying questions |

Each assessment needs unique stable ID, prerequisites, realistic initial state, deterministic tests or rubric, solution, common failures, repair route, estimated minutes, seeded variant and verification. Full mocks: 30-min API/data, 45-min codebase, 45-min ambiguous support, 60-min practical build, 60-min mixed, 90-min multi-customer take-home (split if light). Worked interview examples: API troubleshooting, ambiguous ticket, multi-file fix; show sample clarifying questions, competing hypotheses, evidence, fix/test and concise closing. Never label synthetic examples as leaked interview material.

## 8. Assessment and mastery

Three modes: guided (hints, worked example), independent (provided docs, no solutions/AI), AI-assisted (explicitly allowed, must explain/test output). Honor actual employer rules; no assistance during real interviews without permission. Use existing mastery mechanics for objective qualifying reps; add separate case rubric evidence rather than corrupting algorithm scores. A video view never establishes mastery. No AI grader alone should award independent competency. Use deterministic assertions for code/API/SQL; evidence checklist for investigation; self-review or optional AI/human rubric review clearly labeled. Cold pass proposed >=80/100 with correct diagnosis or justified uncertainty, no critical unsafe action, objective checks pass when applicable; require two distinct cold cases before claiming robust domain readiness. Retain failed attempts and targeted repair + delayed retest. Critical fail: invented evidence, exposing secrets/PHI, bypassing permissions, destructive production change, or declaring success without verification.

Rubric (100): diagnosis 25, investigation/evidence 20, resolution/escalation 20, verification 15, communication/product understanding 15, time management 5. For no-code cases, resolution is appropriate workaround/escalation, not forced patch. Capture expected/actual, reproduction, scope, evidence, hypotheses, decision, tests, customer response, next owner. Example customer update: acknowledge impact, what is known, safe workaround if any, next action and update expectation; don't promise unverified fixes. Internal escalation: impact, environment, timestamps, correlation IDs, reproduction, redacted evidence, suspected layer, actions attempted, owner.

Readiness milestones: Dec 7 baseline API/product mock; Jan 4 independently build/trace simple app, SQL and medium case; Feb 1 unfamiliar codebase + mixed mock and clear communication. Show observed evidence, missing prerequisites and repair suggestions rather than false percentage precision. No mandatory Nadani review. Coach diagnoses conceptual, architecture, evidence interpretation, investigation, implementation, testing or communication gap; progressive hints, no solution before request, no cold credit after solution view. Existing coach optional; authored feedback works with no key.

## 9. Delivery and verification contract

Follow [Claude Code best practices](https://code.claude.com/docs/en/best-practices) (also [Anthropic engineering article](https://www.anthropic.com/research/claude-code-best-practices)): inspect, narrow diff, use explicit verification. Do not treat this long spec as permanent CLAUDE.md; keep a short project instruction pointer if needed.

Implementation sequence:
1. Baseline and inventory. Identify existing content that already meets requirements. Record tests and exact affected modules. Preserve past state.
2. Date-effective scheduler + Junction first-week lesson/case path + job-search copy. Verify Dec 2 unchanged; Dec 3 reachable even if old sprint incomplete.
3. Primary learning pathways + resource registry and authored fallbacks. Reuse SQL, design, AI and practical materials.
4. Functional case workspace/API runner/multi-file fixtures and local labs. Prioritize reliable execution over aesthetics. Add independent rubric capture.
5. Interview library, separate readiness and coach repair integration; wire every required task into Today and direct navigation.
6. End-to-end verify, document release and stop feature development.

Acceptance tests (add tests matching actual repo conventions):
- Historical dates through Dec 2 keep exact day targets, IDs, readiness and attempts; no data reset. Test Dec 3, Dec 7, Dec 17, Dec 18, Dec 24–26, Jan 1, Jan 4, Jan 18, Jan 19, Feb 1, Feb 28 and a Sunday.
- Primary lane appears even with unpassed DSA gate or incomplete sprint. DSA continues to respect prereqs. Light day workload bounded; holidays no required work; missed tasks do not avalanche.
- Every required item resolves to real content, not placeholder. Every pathway can finish without video, mentor, remote connection or AI key. Required external localhost labs have runnable setup and evidence path.
- API runner changes result with method/header/body edits; error/reset paths; no real network. Codebase files import/run, isolate state, restore drafts, handle timeout; canonical fixes pass and buggy starters fail. SQL cases use existing grading and variant datasets. Builds preserve prior tests.
- Cold assessment hides hints/solutions by default, records assistance, prevents independent credit if assisted; repairs link to actual lessons. Rubric does not require code when correct resolution is escalation.
- New result/draft roundtrips through existing local persistence and export/import; sync backward compatible if enabled. No existing data mutation beyond normal app behavior.
- Today/Learn/Interview/Progress on desktop/mobile: real navigation, keyboard focus, readable layout, no placeholder buttons, no horizontal overflow. Use existing Playwright screenshots/tests, inspect actual browser states.
- Run actual package scripts from package.json, expected README scripts: `npm run lint`, `npm run type-check`, `npm test`, `npm run verify:content`, `npm run verify:pyodide`, `npm run audit:curriculum`, `npm run test:e2e`, `npm run build` or `npm run verify`. Add dedicated verification for new case schemas, links metadata, canonical/starter tests and schedule time budgets. Report commands actually run and failures, never claim unrun tests passed. Preserve old active-time guardrails and measure new pathway separately.

Final release report: changed files, reused content vs authored counts, day-by-day actual schedule, exact paths to first Junction preparation and cold mock, resource verification gaps, remaining DSA inventory, tests/results, screenshots or paths, known limitations and how to run localhost labs. Commit only if requested; no deployment. If anything not completed, state precisely what works and what does not. Do not keep adding features after core acceptance passes.

**Success is not a beautiful new dashboard. It is the learner independently opening REPS tomorrow, knowing exactly what to learn, practicing in realistic interview conditions, and accumulating credible technical evidence while actively applying for jobs.**
