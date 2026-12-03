import type { AppliedResource } from '@/data/applied/types'

/**
 * The applied lane's resource registry (REPS_FINAL_CAREER_ALIGNMENT.md §5), for units P01–P11.
 *
 * - `checkedOn` is set only for links that loaded (HTTP 200, title checked for videos) on 2026-12-03. Pages were not
 *   read end to end, so no `section` is claimed; where a chapter is suggested it is marked "(verify)" in the goal.
 * - Videos are supplemental: always optional, never mastery evidence.
 * - `minutes` is an estimate for the suggested part, not the whole resource.
 * - Every resource names an in-app fallback lesson that teaches the same thing without the link.
 */

const CHECKED = '2026-12-03'

export const RESOURCES: AppliedResource[] = [
  // ── P01 Web systems ──
  {
    id: 'r01-mdn-how-web-works',
    unitId: 'p01',
    title: 'How the web works',
    publisher: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works',
    type: 'doc',
    minutes: 15,
    goal: 'See the whole journey of one page load: DNS, connection, request, response, rendering.',
    followUp: 'From memory, draw the request and response flow for one page you use and mark where DNS, TLS and the server sit.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p01-journey',
    optional: false
  },
  {
    id: 'r02-mdn-http-overview',
    unitId: 'p01',
    title: 'An overview of HTTP',
    publisher: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview',
    type: 'doc',
    minutes: 15,
    goal: 'Name the parts of an HTTP request and response (method, path, headers, body, status).',
    followUp: 'Label every part of the raw exchange in the lesson "HTTP messages", then write one request of your own.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p01-http',
    optional: false
  },
  {
    id: 'r03-chrome-network-panel',
    unitId: 'p01',
    title: 'Inspect network activity',
    publisher: 'Chrome for Developers',
    url: 'https://developer.chrome.com/docs/devtools/network/',
    type: 'tutorial',
    minutes: 20,
    goal: 'Find a request’s status, headers, payload, response and timing in the Network panel.',
    followUp: 'In the localhost teaching app (or any site), submit a form with one wrong field and write down the status, payload and response body.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p01-network-panel',
    optional: false
  },
  {
    id: 'v01-fcc-apis-for-beginners',
    unitId: 'p01',
    title: 'APIs for Beginners: How to use an API (full course)',
    publisher: 'freeCodeCamp.org (YouTube)',
    url: 'https://www.youtube.com/watch?v=GZvSYJDk-us',
    type: 'video',
    minutes: 30,
    goal: 'Supplemental: the introductory chapters on what an API is and how requests work. Optional later chapter: Python helper libraries (around 1:24:40 per the indexed description; verify).',
    followUp: 'Pause on one example payload and parse it yourself in Python before the video does.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p01-http',
    optional: true
  },

  // ── P02 API consumer ──
  {
    id: 'r02-mdn-http-methods',
    unitId: 'p02',
    title: 'HTTP request methods',
    publisher: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Methods',
    type: 'doc',
    minutes: 10,
    goal: 'Know which methods are safe to repeat (GET) and which can create duplicates (POST).',
    followUp: 'For GET, POST, PUT, PATCH, DELETE, write one sentence: is a retry after a timeout safe?',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p01-http',
    optional: false
  },
  {
    id: 'r02-mdn-http-status',
    unitId: 'p02',
    title: 'HTTP response status codes',
    publisher: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status',
    type: 'doc',
    minutes: 15,
    goal: 'Compare 200/201/202/400/401/403/404/409/422/429/500/503 and what the client should do next for each.',
    followUp: 'Cover the decision table in "Reading API errors" and rebuild it from memory.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p02-errors',
    optional: false
  },
  {
    id: 'r-mdn-retry-after',
    unitId: 'p02',
    title: 'Retry-After header',
    publisher: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After',
    type: 'doc',
    minutes: 5,
    goal: 'Know both forms of Retry-After (seconds or a date) and when servers send it (429, 503).',
    followUp: 'Do the micro-rep "Compute a bounded wait", then case A05.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p02-reliable-client',
    optional: true
  },
  {
    id: 'r-curl-tutorial',
    unitId: 'p02',
    title: 'curl tutorial',
    publisher: 'curl.se',
    url: 'https://curl.se/docs/tutorial.html',
    type: 'doc',
    minutes: 15,
    goal: 'Use -X, -H, -d and -i to reproduce a customer’s request from a terminal.',
    followUp: 'Rewrite the two curl commands in "Reproduce a request" without looking, keeping the key in an environment variable.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p02-reproduce',
    optional: true
  },
  {
    id: 'r-postman-docs',
    unitId: 'p02',
    title: 'Postman docs: environments and variables',
    publisher: 'Postman',
    url: 'https://learning.postman.com/docs/',
    type: 'doc',
    minutes: 15,
    goal: 'Set up Sandbox and Production environments with baseUrl and apiKey variables, and export a request as curl.',
    followUp: 'Recreate case A07 in Postman: the same request in both environments, and say which one should succeed.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p02-reproduce',
    optional: true
  },
  {
    id: 'v02-fcc-postman-course',
    unitId: 'p02',
    title: 'Postman Beginner’s Course: API testing',
    publisher: 'freeCodeCamp.org (YouTube)',
    url: 'https://www.youtube.com/watch?v=VywxIQ2ZXw4',
    type: 'video',
    minutes: 30,
    goal: 'Supplemental: the chapter on building and sending requests (an HTTP chapter starts around 0:07:07 per the indexed description; verify). Older UI may differ from today’s Postman.',
    followUp: 'Fix one broken request from case A03 in Postman and note the status before and after.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p02-reproduce',
    optional: true
  },
  {
    id: 'v02-fcc-postman-outline',
    unitId: 'p02',
    title: 'Learn how to use Postman to test APIs (course outline)',
    publisher: 'freeCodeCamp.org',
    url: 'https://www.freecodecamp.org/news/learn-how-to-use-postman-to-test-apis/',
    type: 'tutorial',
    minutes: 5,
    goal: 'Pick the one chapter of the Postman video you need instead of watching all of it.',
    followUp: 'Write down the single chapter you will watch and why.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p02-reproduce',
    optional: true
  },
  {
    id: 'r-requests-quickstart',
    unitId: 'p02',
    title: 'Requests: Quickstart',
    publisher: 'Python Requests',
    url: 'https://requests.readthedocs.io/en/latest/user/quickstart/',
    type: 'doc',
    minutes: 15,
    goal: 'See the real-world version of this app’s `http_client`: params, headers, json=, timeout=, status_code and .json().',
    followUp: 'Rewrite the A04 client with `requests` on paper, including a timeout.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p02-reliable-client',
    optional: true
  },

  // ── P03 Backend ──
  {
    id: 'r04-fastapi-tutorial',
    unitId: 'p03',
    title: 'FastAPI tutorial: user guide',
    publisher: 'FastAPI',
    url: 'https://fastapi.tiangolo.com/tutorial/',
    type: 'tutorial',
    minutes: 45,
    goal: 'Only these chapters: first steps, path parameters, query parameters, request body, handling errors.',
    followUp: 'Build one route that validates its body and returns 422/404 correctly, without copying the tutorial code.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p03-route-service-repo',
    optional: false
  },
  {
    id: 'v03-schafer-fastapi-1',
    unitId: 'p03',
    title: 'Python FastAPI Tutorial (Part 1): Getting Started',
    publisher: 'Corey Schafer (YouTube)',
    url: 'https://www.youtube.com/watch?v=7AMjmCTumuo',
    type: 'video',
    minutes: 30,
    goal: 'Supplemental: run an app, add routes, use the interactive docs.',
    followUp: 'Rebuild the app from a blank file without the video.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p03-route-service-repo',
    optional: true
  },
  {
    id: 'v04-schafer-fastapi-full',
    unitId: 'p03',
    title: 'Python FastAPI Tutorial: Full Course for Beginners',
    publisher: 'Corey Schafer (YouTube)',
    url: 'https://www.youtube.com/watch?v=iukOehU5aF4',
    type: 'video',
    minutes: 30,
    goal: 'Optional chapter source for P03–P07: pick one chapter you need after checking its timestamps; do not watch the whole course.',
    followUp: 'Name the chapter you chose and rebuild what it shows in the teaching app.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p03-validation-errors',
    optional: true
  },

  // ── P04 Data ──
  {
    id: 'r05-sqlbolt',
    unitId: 'p04',
    title: 'SQLBolt interactive lessons',
    publisher: 'SQLBolt',
    url: 'https://sqlbolt.com/topics',
    type: 'tutorial',
    minutes: 40,
    goal: 'Lessons 1–4 (SELECT, filtering, sorting), 6–8 (joins, NULLs) and 10–11 (aggregates) as needed.',
    followUp: 'Then do the graded SQL reps and an affected-records case in this app.',
    checkedOn: CHECKED,
    fallbackLessonId: 'sd-persistence',
    optional: false
  },

  // ── P05 Frontend integration ──
  {
    id: 'r06-mdn-using-fetch',
    unitId: 'p05',
    title: 'Using the Fetch API',
    publisher: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch',
    type: 'doc',
    minutes: 20,
    goal: 'Know the difference between `response.ok` being false (an HTTP error) and fetch rejecting (a network failure).',
    followUp: 'Fix a form’s error handling so a 422 shows the field errors instead of doing nothing.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p05-form-fetch',
    optional: false
  },

  // ── P06 Debug workflow ──
  {
    id: 'r07-pytest-getting-started',
    unitId: 'p06',
    title: 'pytest: Get started',
    publisher: 'pytest',
    url: 'https://docs.pytest.org/en/stable/getting-started.html',
    type: 'doc',
    minutes: 15,
    goal: 'Write and run a failing test that reproduces a bug before fixing it.',
    followUp: 'For your next codebase case, write the regression test first and watch it fail.',
    checkedOn: CHECKED,
    fallbackLessonId: 'l-testing',
    optional: false
  },
  {
    id: 'r07-fastapi-testclient',
    unitId: 'p06',
    title: 'FastAPI: Testing',
    publisher: 'FastAPI',
    url: 'https://fastapi.tiangolo.com/tutorial/testing/',
    type: 'doc',
    minutes: 15,
    goal: 'Test a route end to end with TestClient: status code and body.',
    followUp: 'Add one test that proves a fix does not break the existing happy path.',
    checkedOn: CHECKED,
    fallbackLessonId: 'l-testing',
    optional: true
  },
  {
    id: 'r-python-pdb',
    unitId: 'p06',
    title: 'pdb: the Python debugger',
    publisher: 'Python documentation',
    url: 'https://docs.python.org/3/library/pdb.html',
    type: 'doc',
    minutes: 10,
    goal: 'Use breakpoint(), then n, s, p and c to inspect state at the failing line.',
    followUp: 'In the local lab, stop at the line before a traceback and print the variables involved.',
    checkedOn: CHECKED,
    fallbackLessonId: 'l-testing',
    optional: true
  },
  {
    id: 'r-git-diff',
    unitId: 'p06',
    title: 'git diff',
    publisher: 'Git documentation',
    url: 'https://git-scm.com/docs/git-diff',
    type: 'doc',
    minutes: 10,
    goal: 'Read a diff: what changed, in which file, and what else the change could affect.',
    followUp: 'Before submitting a codebase case, review your own diff line by line and explain each change in one sentence.',
    checkedOn: CHECKED,
    fallbackLessonId: 'l-testing',
    optional: true
  },

  // ── P07 Integrations ──
  {
    id: 'r-stripe-webhooks',
    unitId: 'p07',
    title: 'Receive events in your webhook endpoint',
    publisher: 'Stripe docs',
    url: 'https://docs.stripe.com/webhooks',
    type: 'doc',
    minutes: 20,
    goal: 'See a real webhook contract: signature checks, quick 2xx acknowledgement, retries, duplicate and out-of-order events.',
    followUp: 'List three things your handler must do so a redelivered event is harmless.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p07-auth-webhooks',
    optional: false
  },
  {
    id: 'r-stripe-idempotency',
    unitId: 'p07',
    title: 'Idempotent requests',
    publisher: 'Stripe docs',
    url: 'https://docs.stripe.com/idempotency',
    type: 'doc',
    minutes: 10,
    goal: 'Understand how an idempotency key makes a retried POST safe.',
    followUp: 'Explain case A08’s double charge and its fix in three sentences.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p07-retries-idempotency',
    optional: true
  },
  {
    id: 'r-stripe-pagination',
    unitId: 'p07',
    title: 'Pagination (API reference)',
    publisher: 'Stripe docs',
    url: 'https://docs.stripe.com/api/pagination',
    type: 'doc',
    minutes: 5,
    goal: 'A real cursor-pagination contract: the cursor parameter and the "has more" flag.',
    followUp: 'Map its fields onto the loop in case A04.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p02-reliable-client',
    optional: true
  },

  // ── P08 Product and support ──
  {
    id: 'r08-gitlab-support-interviewing',
    unitId: 'p08',
    title: 'Customer support interviewing',
    publisher: 'GitLab Handbook',
    url: 'https://handbook.gitlab.com/handbook/hiring/interviewing/customer-support-interviewing/',
    type: 'handbook',
    minutes: 15,
    goal: 'Study one real employer’s published support-engineering interview format.',
    followUp: 'Run a synthetic mock in this app in the same shape and note which stage felt weakest.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p08-interview',
    optional: false
  },
  {
    id: 'r10-gitlab-support-responsibilities',
    unitId: 'p08',
    title: 'Support Engineer responsibilities',
    publisher: 'GitLab Handbook',
    url: 'https://handbook.gitlab.com/handbook/support/support-engineer-responsibilities/',
    type: 'handbook',
    minutes: 15,
    goal: 'See what a support engineer owns day to day: tickets, customer updates, escalation and follow-up.',
    followUp: 'Write a customer update and an engineering escalation for case A11.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p08-updates',
    optional: false
  },
  {
    id: 'r-junction-docs',
    unitId: 'p08',
    title: 'Junction API documentation',
    publisher: 'Junction',
    url: 'https://docs.junction.com/',
    type: 'doc',
    minutes: 30,
    goal: 'Read a real API-first health product’s public docs: what the product does, its main entities, and how a developer starts.',
    followUp: 'Write a one-paragraph user journey and list the five entities you would expect in its tickets. Use only public docs.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p08-junction-product',
    optional: true
  },

  // ── P09 Production awareness ──
  {
    id: 'r-python-logging-howto',
    unitId: 'p09',
    title: 'Logging HOWTO',
    publisher: 'Python documentation',
    url: 'https://docs.python.org/3/howto/logging.html',
    type: 'doc',
    minutes: 20,
    goal: 'Log levels, loggers and formatting: enough to add a useful, redacted log line with a request id.',
    followUp: 'Add one log line to a case’s code that would have made the diagnosis faster, with no secrets in it.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p09-signals',
    optional: false
  },

  // ── P10 Practical assessment ──
  {
    id: 'r09-agave-case-study',
    unitId: 'p10',
    title: 'Agave: role and case-study description',
    publisher: 'Agave (Ashby job post)',
    url: 'https://jobs.ashbyhq.com/Agave/a263e45f-e86e-4c78-882e-a79da649e861',
    type: 'job-post',
    minutes: 10,
    goal: 'An example of a multi-customer prioritisation take-home format. The posting returned 404 on 2026-12-03 and may be closed; use the in-app take-home instead.',
    followUp: 'Do the multi-customer take-home mock in this app. Do not reproduce any private questions.',
    fallbackLessonId: 'ap-p10-timed-build',
    optional: true
  },

  // ── P11 AI-assisted work ──
  {
    id: 'r-claude-code-best-practices',
    unitId: 'p11',
    title: 'Best practices for Claude Code',
    publisher: 'Anthropic',
    url: 'https://code.claude.com/docs/en/best-practices',
    type: 'doc',
    minutes: 15,
    goal: 'Ground an AI assistant in evidence, give it a way to verify its work, and review the diff it produces.',
    followUp: 'On one codebase case, prompt with the evidence ids, then review and test the change yourself before accepting it.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p11-ai-assisted',
    optional: true
  },
  {
    id: 'r-anthropic-prompt-overview',
    unitId: 'p11',
    title: 'Prompt engineering overview',
    publisher: 'Anthropic',
    url: 'https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/overview',
    type: 'doc',
    minutes: 10,
    goal: 'Write clear, specific prompts with success criteria before asking a model for a change.',
    followUp: 'Rewrite one vague prompt you used this week with the evidence and the test that proves success.',
    checkedOn: CHECKED,
    fallbackLessonId: 'ap-p11-ai-assisted',
    optional: true
  }
]
