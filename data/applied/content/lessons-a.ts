import type { Lesson } from '@/data/course/types'

/**
 * Applied lane, units P01 (Web systems) and P02 (API consumer). Day-1/Day-2 material: the request journey, HTTP
 * messages, the Network panel, reproducing a request (curl, Postman, Python), reading API errors, and writing a
 * client that survives pagination, timeouts and rate limits. All examples are synthetic.
 */

const md = (...lines: string[]) => lines.join('\n')

// ── P01 Web systems ──────────────────────────────────────────────────────────

const journey: Lesson = {
  id: 'ap-p01-journey',
  title: 'From click to response: the layers a request crosses',
  thread: 'applied',
  minutes: 10,
  concept:
    'When a user clicks "Submit", the browser turns the click into an HTTP request, finds the server’s address (DNS), opens a secure connection (TLS), sends the request, and waits for a response. Each step is a separate layer, and each one fails in its own recognisable way.',
  mentalModel:
    'A letter through the post. The page writes the letter (the client builds the request), the address book turns a name into a street address (DNS), a sealed envelope keeps it private (TLS), the post office carries it (network), the recipient reads it and writes back (server and its database), and the reply is opened and shown (the browser renders the response). When the reply never comes or is wrong, ask: at which step did the letter stop?',
  whyItMatters:
    'Almost every support ticket starts as "it does not work" from a person in a browser or an app. The first useful thing you can say is which layer failed: their browser, the network, our server, or a service we depend on. That one sentence decides who acts next and how fast.',
  sections: [
    {
      heading: 'The words',
      body: md(
        '- **Client**: the program that asks. A browser tab, a mobile app, a customer’s backend script, curl.',
        '- **Server**: the program that answers. It runs our code and usually talks to a **database** and other services.',
        '- **URL**: `https://api.example.test/v1/orders?status=open`. Scheme (`https`), **host** (`api.example.test`), **path** (`/v1/orders`), **query string** (`status=open`).',
        '- **DNS**: the internet’s address book. It turns the host name into an IP address. If DNS fails, nothing was ever sent to the server.',
        '- **TLS**: the encryption behind `https`. The client checks the server’s certificate before sending anything. An expired or wrong certificate stops the request before the server sees it.',
        '- **Request / response**: one HTTP exchange. The request has a method, path, headers and maybe a body; the response has a **status code**, headers and a body.',
        '- **Dependency**: another service our server calls (a payment processor, a lab partner, an email provider). It can fail even when our code is fine.'
      )
    },
    {
      heading: 'The journey, step by step',
      body: md(
        '```',
        '1. user clicks Submit           (browser: JavaScript builds the request)',
        '2. DNS: api.example.test → IP    (fails: "could not resolve host")',
        '3. TCP + TLS handshake           (fails: "connection refused", "certificate expired")',
        '4. HTTP request sent             (method, path, headers, body)',
        '5. server: auth → validate → work → database / dependencies',
        '6. HTTP response                 (status, headers, body)',
        '7. browser: read status, parse JSON, update the page',
        '```',
        '',
        'Two facts make this useful:',
        '',
        '- **No status code means the request never got an HTTP answer.** Steps 2–3 failed, or the network dropped. A status code (even 500) proves the server was reached.',
        '- **A 2xx status does not mean the page is right.** Step 7 can still fail: the JavaScript may read the wrong field, or the server may have returned the wrong data successfully.'
      )
    },
    {
      heading: 'Worked trace: which layer failed?',
      body: md(
        'Each symptom points at a layer. Read the evidence first, then name the layer, then the owner.',
        '',
        '| What you see | Layer | Who acts next |',
        '|---|---|---|',
        '| `Could not resolve host: api.exmaple.test` | DNS (typo in host) | Customer: fix the URL |',
        '| `SSL certificate problem: certificate has expired` | TLS | Whoever owns that certificate |',
        '| Request pending, then "timed out", no status | Network or a slow server | Check status page, then logs |',
        '| `401` with `{"error": "missing_api_key"}` | Our server, auth step | Customer: send the key |',
        '| `422` with field errors | Our server, validation step | Customer: fix the body |',
        '| `500` with a `request_id` | Our server or a dependency | Us: look up the request id |',
        '| `200`, but the page shows the wrong total | Client rendering, or wrong data returned | Compare response body with the page |',
        '',
        'The code below is the same reasoning as a small function. It is not how a real system decides; it is how you should think through the evidence in order.'
      ),
      code: `def which_layer(evidence):
    if evidence.get('error') == 'dns':
        return 'DNS: the host name did not resolve; nothing reached the server'
    if evidence.get('error') == 'tls':
        return 'TLS: the secure connection failed before any request was sent'
    status = evidence.get('status')
    if status is None:
        return 'network or timeout: no HTTP answer came back'
    if 400 <= status < 500:
        return f'server answered {status}: the request was rejected (client side to fix)'
    if status >= 500:
        return f'server answered {status}: our server or a dependency failed'
    if evidence.get('page_matches_body') is False:
        return f'server answered {status}: the browser shows something the body does not say'
    return f'server answered {status}: check whether the data itself is right'

print(which_layer({'error': 'dns'}))
print(which_layer({'status': None}))
print(which_layer({'status': 422}))
print(which_layer({'status': 503}))
print(which_layer({'status': 200, 'page_matches_body': False}))`,
      output:
        'DNS: the host name did not resolve; nothing reached the server\nnetwork or timeout: no HTTP answer came back\nserver answered 422: the request was rejected (client side to fix)\nserver answered 503: our server or a dependency failed\nserver answered 200: the browser shows something the body does not say'
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'Without looking back, write the seven steps of a form submission on paper. Next to each step write one way it fails and the evidence you would see (an error message, a status code, a log line).',
        '',
        'Then take one real form you use (a login page, a checkout). Say out loud: "If I see X, the failure is at layer Y, and Z acts next." You are done when you can do it for DNS, TLS, timeout, 4xx, 5xx and "200 but wrong".'
      )
    }
  ],
  mistakes: [
    'Treating every failure as "the API is down". A 4xx means the server is up and answered; it rejected this request.',
    'Assuming a 200 means the user saw the right thing. The body can be wrong, or the page can read the wrong field.',
    'Looking at server logs for a DNS or TLS error. Those requests never reached the server, so there is nothing to find.',
    'Forgetting dependencies: our server can return 500 because the service it calls failed, not because our code is broken.'
  ],
  checks: [
    {
      prompt: 'A customer says: "curl prints `Could not resolve host: api.kestrel.exmaple`". Which layer failed, and do you need our server logs?',
      answer: 'DNS, because the host name is misspelled ("exmaple"). The request never reached any server, so our logs will have nothing. Ask them to fix the host and retry.'
    },
    {
      prompt: 'The browser shows "Something went wrong". The Network panel shows the request returned 200 with the right JSON. Where do you look next?',
      answer: 'At the client: the JavaScript that reads the response (wrong field name, unexpected null, an exception while rendering). The server did its job; the failure is after step 6.'
    },
    {
      prompt: 'Why is "is there a status code?" the first question to ask?',
      answer: 'A status code proves an HTTP response came back, so DNS, TLS and the network worked. No status code means the failure is before or between the machines (DNS, TLS, network, timeout), which changes who investigates.'
    }
  ],
  resources: [
    {
      title: 'How the web works (MDN)',
      url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works',
      note: 'Read it once, then draw the request and response flow for one page you use, from memory.'
    }
  ]
}

const http: Lesson = {
  id: 'ap-p01-http',
  title: 'HTTP messages: method, status, headers, body and JSON',
  thread: 'applied',
  minutes: 12,
  concept:
    'An HTTP request is plain structured text: a method and path, a set of headers, and an optional body. The response is a status code, headers and a body. APIs usually put JSON in the body. Reading these four parts carefully answers most API questions.',
  mentalModel:
    'An envelope with a label. The method and path say what you want and from where. Headers are the label: who you are (API key), what language the contents are in (Content-Type), what you accept back. The body is the letter inside. The response comes back with a stamp (status code) that summarises the outcome before you read the letter.',
  whyItMatters:
    'Product and support engineers reproduce customers’ requests every day. You cannot fix a request you cannot read. Knowing that 422 means "valid JSON, wrong fields" and 401 means "we do not know who you are" saves hours and makes your replies precise.',
  sections: [
    {
      heading: 'Methods: what the request wants',
      body: md(
        '- **GET**: read. No body. Safe to repeat.',
        '- **POST**: create something or trigger an action. Has a body. Repeating it can create a duplicate (unless the API supports an idempotency key).',
        '- **PUT / PATCH**: replace / partly update an existing thing.',
        '- **DELETE**: remove it.',
        '',
        '"Safe to repeat" matters later: a GET that timed out can simply be retried; a POST that timed out may already have happened.'
      )
    },
    {
      heading: 'Status codes: the outcome in one number',
      body: md(
        '| Code | Meaning | Usual next step |',
        '|---|---|---|',
        '| 200 OK | It worked; body has the result | Check the data is what you expected |',
        '| 201 Created | A new thing was created | Keep its id |',
        '| 202 Accepted | Received, **not finished yet** | Check status later (poll or webhook) |',
        '| 204 No Content | Worked, nothing to return | None |',
        '| 400 Bad Request | The request is malformed (e.g. invalid JSON) | Fix the request format |',
        '| 401 Unauthorized | We do not know who you are: key missing or invalid | Send a valid key |',
        '| 403 Forbidden | We know who you are; you may not do this | Use the right account/permissions; never bypass |',
        '| 404 Not Found | No such path or no such id (for you) | Check the path and the id |',
        '| 409 Conflict | Clashes with the current state (duplicate, wrong state) | Read the current state first |',
        '| 422 Unprocessable | Valid JSON, but the fields fail validation | Fix the fields the error lists |',
        '| 429 Too Many Requests | Rate limited | Wait `Retry-After` seconds, retry a bounded number of times |',
        '| 500 Internal Server Error | The server failed | Our side: find the request id in logs |',
        '| 502 / 503 / 504 | Gateway, unavailable, upstream timeout | Usually temporary or a dependency; check status, retry carefully |',
        '',
        'Rule of thumb: **4xx means change the request, 5xx means the server side must change** (or wait).'
      )
    },
    {
      heading: 'Headers: the label on the envelope',
      body: md(
        'Headers are `Name: value` pairs. Names are **case-insensitive**: `content-type` and `Content-Type` are the same header. The ones you will read every day:',
        '',
        '- `Authorization: Bearer <key>` or `X-Api-Key: <key>`: who is calling. Never paste a real one into a ticket reply.',
        '- `Content-Type: application/json`: the body is JSON. Without it many APIs refuse to parse the body.',
        '- `Accept: application/json`: what the client wants back.',
        '- `Retry-After: 30`: on a 429 or 503, how many seconds to wait.',
        '- `X-Request-Id` (name varies): the server’s id for this request. Gold for escalations: engineering can find the exact log line.',
        '- `Idempotency-Key`: lets a POST be retried safely.'
      )
    },
    {
      heading: 'Worked trace: read a raw exchange',
      body: md(
        'This is what actually travels (the body is JSON text):',
        '',
        '```http',
        'POST /v1/orders HTTP/1.1',
        'Host: api.example.test',
        'Authorization: Bearer <your test key>',
        'Content-Type: application/json',
        '',
        '{"sku": "KIT-42", "quantity": "2"}',
        '```',
        '',
        '```http',
        'HTTP/1.1 422 Unprocessable Entity',
        'Content-Type: application/json',
        'X-Request-Id: req_81f3',
        '',
        '{"error": "validation_failed", "errors": [{"field": "quantity", "message": "must be an integer"}]}',
        '```',
        '',
        'Read it in order: the method and path (create an order), the key is present (so not 401), the JSON parsed (so not 400), and the field `quantity` was a string `"2"` instead of the number `2`. The fix is one character pair, and you can say exactly which.',
        '',
        'In Python, JSON text becomes dicts and lists. Note how `null`, `true` and numbers convert, and how a quoted `"2"` stays a string:'
      ),
      code: `import json

body = '{"sku": "KIT-42", "quantity": "2", "gift": true, "note": null}'
data = json.loads(body)
print(data['quantity'], type(data['quantity']).__name__)
print(data['gift'], data['note'])
print('note' in data, data.get('coupon'))
headers = {'Content-Type': 'application/json', 'X-Request-Id': 'req_81f3'}
lower = {k.lower(): v for k, v in headers.items()}
print(lower['x-request-id'])`,
      output: '2 str\nTrue None\nTrue None\nreq_81f3'
    },
    {
      heading: 'Missing, null and wrong type are three different things',
      body: md(
        '`data.get("note")` returns `None` both when the key is missing and when it is `null`. When it matters (a customer says "the field is empty"), check them separately:'
      ),
      code: `def describe(payload, key):
    if key not in payload:
        return 'missing'
    value = payload[key]
    if value is None:
        return 'null'
    if not isinstance(value, int) or isinstance(value, bool):
        return f'wrong type ({type(value).__name__})'
    return f'ok ({value})'

for p in [{}, {'quantity': None}, {'quantity': '2'}, {'quantity': True}, {'quantity': 2}]:
    print(p, '->', describe(p, 'quantity'))`,
      output:
        "{} -> missing\n{'quantity': None} -> null\n{'quantity': '2'} -> wrong type (str)\n{'quantity': True} -> wrong type (bool)\n{'quantity': 2} -> ok (2)"
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'From memory, write a raw HTTP request that creates an order with a JSON body and an API key header, and the response you would get if the key were missing. Then write the response for a valid key but `quantity: 0` (expect 422 with a field error). Check yourself against the table above.'
      )
    }
  ],
  mistakes: [
    'Reading 401 and 403 as the same thing. 401: we do not know who you are. 403: we know, and you are not allowed.',
    'Sending a JSON body without `Content-Type: application/json`, then blaming the API for "ignoring" the body.',
    'Treating `"2"` (a string) and `2` (a number) as equal. JSON keeps them different, and validation will too.',
    'Using `.get(key)` and concluding a field is "missing" when it was actually present and `null`.',
    'Thinking 202 means done. It means accepted for processing; the result comes later.'
  ],
  checks: [
    {
      prompt: 'A request returns 400 with `{"error": "invalid_json"}`. Another returns 422 with `{"errors": [{"field": "email"}]}`. What is different about what went wrong?',
      answer: '400 invalid_json: the server could not even parse the body (a trailing comma, single quotes). 422: it parsed fine, but a field failed the rules (missing, wrong type, out of range). The fixes are different: syntax versus content.'
    },
    {
      prompt: 'Why does a header lookup in code usually lower-case the names first?',
      answer: 'Header names are case-insensitive in HTTP, and different clients and servers send different casing (`Retry-After`, `retry-after`). Lower-casing both sides avoids a "missing header" bug when it is actually present.'
    },
    {
      prompt: 'A payload has `"amount": null`. The customer says "the API dropped the amount". Is that what happened?',
      answer: 'Not necessarily. The key is present and explicitly null, which usually means "no value" was set or known (for example, not yet calculated). A dropped field would be missing entirely. Check the docs for what null means for that field before agreeing.'
    }
  ],
  resources: [
    { title: 'An overview of HTTP (MDN)', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview', note: 'Read the sections on requests and responses; label each part of the worked trace above.' },
    { title: 'HTTP response status codes (MDN)', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status', note: 'Look up 202, 409, 422 and 429; write one sentence each on what the client should do next.' }
  ]
}

const networkPanel: Lesson = {
  id: 'ap-p01-network-panel',
  title: 'Reading the browser Network panel',
  thread: 'applied',
  minutes: 9,
  concept:
    'The browser’s developer tools have a Network panel that records every request the page makes: method, URL, status, headers, the request payload, the response body and the timing. It is the fastest way to see what actually happened between a page and its server.',
  mentalModel:
    'A flight recorder for the page. You do not guess what the button did; you replay the recording and read it: which request went out, what it carried, what came back, and how long each step took.',
  whyItMatters:
    'Customers describe symptoms ("the Save button does nothing"). The Network panel turns that into evidence: "POST /v1/profile returned 403 with `team_mismatch`". Asking a customer for a screenshot or a HAR export of this panel is one of the most useful questions a support engineer can ask.',
  sections: [
    {
      heading: 'Where things are',
      body: md(
        'Open it with **F12** (or right-click → Inspect) → **Network** tab, then repeat the action. Tick **Preserve log** if the page navigates away.',
        '',
        '- **The list**: one row per request. Columns: Name (path), Status, Type (fetch/xhr for API calls), Size, Time. Filter by **Fetch/XHR** to hide images and scripts.',
        '- Click a row → **Headers**: the full URL, method, status, request headers (look for the auth header), response headers (`Retry-After`, a request id).',
        '- **Payload**: the query string parameters and the request body exactly as sent.',
        '- **Response** / **Preview**: the body that came back (Preview pretty-prints JSON).',
        '- **Timing**: how long DNS, connecting, waiting for the server ("waiting for server response") and downloading took.',
        '- A row in red with status **(failed)** or **(canceled)** and no number: no HTTP response (network, DNS, CORS, or the page navigated away).'
      )
    },
    {
      heading: 'Worked trace: "the Save button does nothing"',
      body: md(
        'Customer report: "I fill in the shipping form and press Save. Nothing happens." You ask for the Network panel while they press Save. They send:',
        '',
        '```',
        'Name              Status  Type   Time',
        'addresses         422     fetch  184 ms',
        '```',
        '',
        'Headers: `POST https://app.example.test/api/addresses`. Payload: `{"postcode": "", "country": "UK"}`. Response: `{"errors": [{"field": "postcode", "message": "required"}, {"field": "country", "message": "must be a 2-letter ISO code, e.g. GB"}]}`.',
        '',
        'Now you can say exactly what happened:',
        '',
        '1. The button **did** send a request (so the click handler works).',
        '2. The server answered **422** (so it is up, and auth passed).',
        '3. Two fields failed validation: an empty postcode, and `UK` instead of `GB`.',
        '4. The page **did not show** the errors. That is a second, real bug in the frontend: it ignores 422 responses.',
        '',
        'Your reply covers the customer’s workaround (enter a postcode, use GB) and your escalation covers the product bug (errors are not displayed), with the exact request and response as evidence.'
      )
    },
    {
      heading: 'What to read first, every time',
      body: md(
        '1. **Is there a request at all?** No row means the click handler never fired (frontend bug) or the page blocked it.',
        '2. **Status**: none / 2xx / 4xx / 5xx tells you the layer (see the previous lesson).',
        '3. **Payload**: is the data what the user typed? Wrong values here are a frontend bug.',
        '4. **Response body**: the server’s own explanation, plus a request id to quote.',
        '5. **Timing**: a long "waiting for server response" means the server (or its dependency) was slow, not the user’s network.',
        '',
        'If you have the localhost teaching app running, open its page, submit a form with one field wrong, and find each of these five things.'
      )
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'Open any website you use, open the Network panel, filter to Fetch/XHR, and do one action (search, like, save). For one request write down: method, full URL with query string, status, one request header, one response header, and the first field of the response body. Then answer: if this request had failed with a 401, what would the user have seen?'
      )
    }
  ],
  mistakes: [
    'Opening the panel after the action. Requests are only recorded while it is open; open it first, then repeat the action.',
    'Looking at the Preview tab only and missing the status code and response headers (where `Retry-After` and request ids live).',
    'Sharing a HAR file or screenshot without redacting the `Authorization` header or cookies. Treat them as secrets.',
    'Concluding "the server is broken" from a red (failed) row with no status. No status means no HTTP response; the server may never have seen it.'
  ],
  checks: [
    {
      prompt: 'The Network panel shows no request at all when the user clicks Save. What does that tell you?',
      answer: 'The click never produced a request: a frontend problem (the handler is broken, an exception was thrown first, or client-side validation silently blocked it). The server is not involved yet; check the Console tab for an error.'
    },
    {
      prompt: 'A request shows status 200 but takes 28 seconds, almost all of it "waiting for server response". Whose problem is it likely to be?',
      answer: 'The server side: the request reached the server quickly, then the server (or something it calls) took 28 seconds to answer. Look for slow queries or a slow dependency, with the request id and timestamp.'
    },
    {
      prompt: 'A customer offers to send their HAR export. What do you tell them before they send it?',
      answer: 'Thank them, and ask them to remove or redact the Authorization header, cookies and any personal or health data first (or use a sanitised export). A HAR contains every header and body, including secrets.'
    }
  ],
  resources: [
    { title: 'Inspect network activity (Chrome DevTools)', url: 'https://developer.chrome.com/docs/devtools/network/', note: 'Follow the hands-on tutorial; then do the guided rebuild above on a page you use.' }
  ]
}

// ── P02 API consumer ─────────────────────────────────────────────────────────

const reproduce: Lesson = {
  id: 'ap-p02-reproduce',
  title: 'Reproduce a request: curl, Postman and Python',
  thread: 'applied',
  minutes: 14,
  concept:
    'To help with an API problem you first reproduce the customer’s exact request: same environment (base URL), same auth, same path, query parameters, headers and body. The same request can be written as a curl command, a Postman request or a few lines of Python; they are three views of one HTTP message.',
  mentalModel:
    'A recipe card. The base URL picks the kitchen (test or production), the path picks the dish, query parameters are options ("no onions"), headers are who is ordering and in what format, the body is the custom order. If any line on the card differs from the customer’s, you are cooking a different dish and your result proves nothing.',
  whyItMatters:
    '"Reproduce and correct a failed request" is the core API-consumer skill and a standard interview exercise for product and support engineering. A reproduced request turns opinions into evidence you can quote in a reply or an escalation.',
  sections: [
    {
      heading: 'The parts you must copy exactly',
      body: md(
        '- **Base URL / environment**: APIs usually have separate **test (sandbox)** and **production** hosts, e.g. `https://api.sandbox.example.test` and `https://api.example.test`. Test keys only work on the test host and see test data; live keys only on production. Mixing them gives 401s or "not found".',
        '- **Auth**: usually an **API key** in a header: `Authorization: Bearer <key>` or `X-Api-Key: <key>`. The docs say which. Keys are secrets: you use them to reproduce, you never write them back into a reply.',
        '- **Path**: `/v1/results/res_123`. The id in the path must be the right **kind** of id (a result id, not an order id).',
        '- **Query parameters**: `?location_id=loc_9&limit=50`. Names must match the docs exactly. Many APIs silently **ignore unknown parameters**, so a typo returns 200 with unfiltered data.',
        '- **Headers**: `Content-Type: application/json` when there is a JSON body.',
        '- **Body**: valid JSON with the documented field names and types.'
      )
    },
    {
      heading: 'One request, three ways',
      body: md(
        'Listing a patient’s lab results in the sandbox, 20 at a time:',
        '',
        '**curl** (a terminal command; `-H` adds a header, `-G` with `--data-urlencode` builds the query string, `-i` prints status and headers):',
        '',
        '```bash',
        'curl -i -G "https://api.sandbox.example.test/v1/results" \\',
        '  -H "Authorization: Bearer $EXAMPLE_API_KEY" \\',
        '  -H "Accept: application/json" \\',
        '  --data-urlencode "patient_ref=pt_test_001" \\',
        '  --data-urlencode "limit=20"',
        '```',
        '',
        'Creating something (POST with a JSON body; `-d` sends the body):',
        '',
        '```bash',
        'curl -i -X POST "https://api.sandbox.example.test/v1/orders" \\',
        '  -H "Authorization: Bearer $EXAMPLE_API_KEY" \\',
        '  -H "Content-Type: application/json" \\',
        '  -d \'{"sku": "KIT-42", "quantity": 2}\'',
        '```',
        '',
        'Keeping the key in an environment variable (`$EXAMPLE_API_KEY`) means it never lands in your shell history or a pasted ticket.',
        '',
        '**Postman** (a desktop app for building requests):',
        '',
        '```text',
        'Method:  GET',
        'URL:     {{baseUrl}}/v1/results',
        'Params:  patient_ref = pt_test_001     limit = 20',
        'Authorization tab: Type "Bearer Token", Token = {{apiKey}}',
        'Headers: Accept = application/json',
        'Environment "Sandbox": baseUrl = https://api.sandbox.example.test, apiKey = (secret)',
        '```',
        '',
        'Postman **environments** hold `baseUrl` and `apiKey` per environment, so switching Sandbox → Production changes both together. Postman can also show the request as curl (the code icon `</>`), which is a quick way to share a reproduction without screenshots.',
        '',
        '**Python** (in this app, cases use the built-in `http_client`; in real projects the `requests` library looks the same):',
        '',
        '```python',
        'resp = http_client.get("/v1/results",',
        '                       params={"patient_ref": "pt_test_001", "limit": "20"},',
        '                       headers={"Authorization": "Bearer " + api_key})',
        'print(resp.status_code, resp.headers.get("X-Request-Id"))',
        'data = resp.json()',
        '```'
      )
    },
    {
      heading: 'Worked trace: build the request as data, then diff it',
      body: md(
        'Writing the request as a dict makes differences obvious. Here the customer’s request (from their log) is compared with the documented one, field by field:'
      ),
      code: `customer = {
    'base': 'https://api.example.test',
    'path': '/v1/results',
    'query': {'location': 'loc_9', 'limit': '20'},
    'headers': {'Authorization': 'Bearer <test key>'},
}
documented = {
    'base': 'https://api.sandbox.example.test',
    'path': '/v1/results',
    'query': {'location_id': 'loc_9', 'limit': '20'},
    'headers': {'Authorization': 'Bearer <test key>'},
}

for part in ['base', 'path', 'query', 'headers']:
    if customer[part] != documented[part]:
        print(f'{part}: customer {customer[part]}  docs {documented[part]}')`,
      output:
        "base: customer https://api.example.test  docs https://api.sandbox.example.test\nquery: customer {'location': 'loc_9', 'limit': '20'}  docs {'location_id': 'loc_9', 'limit': '20'}"
    },
    {
      heading: 'Who are you, and what may you do? (401 vs 403)',
      body: md(
        '- **401 Unauthorized** = **authentication** failed: the key is missing, mistyped, revoked, or for the other environment. Fix: send a valid key for this environment.',
        '- **403 Forbidden** = **authorization** failed: the key is valid, but this account may not touch this resource (another team’s data, a missing scope, a plan limit). Fix: use the right account or ask the account owner to grant access.',
        '',
        'The unsafe "fix" for a 403 is to use someone else’s key or an internal override to get past it. Never do that: the boundary exists to keep one customer’s data (often health data) away from another.'
      )
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'Pick any request from a docs page you know. Write it three ways from memory: curl (with the key from an environment variable), Postman (method, URL with `{{baseUrl}}`, params, auth tab) and a Python dict with `method`, `path`, `query`, `headers`, `body`. Then change one thing in each that would cause a 401, a 403 and a silent 200-with-wrong-data, and say why.'
      )
    }
  ],
  mistakes: [
    'Reproducing in production with your own data instead of the customer’s environment and request. You prove a different request works.',
    'Pasting the customer’s API key into a reply, a ticket comment or a shared Postman collection.',
    'Using a test key against the production host (or the reverse) and concluding the key is "broken".',
    'Misspelling a query parameter. If the API ignores unknown parameters, you get a 200 with unfiltered data and no error.',
    'Bypassing a 403 with an admin key or internal tool. Find out which account should have access instead.'
  ],
  checks: [
    {
      prompt: 'A customer’s staging server sends a valid test key to `https://api.example.test` and gets 401. Their production key works there. What is wrong, and what is the safe fix?',
      answer: 'Environment mismatch: test keys only work on the sandbox host. The fix is to point staging at the sandbox base URL, not to put the production key into staging (staging would then touch real data).'
    },
    {
      prompt: 'Write the curl flag that adds an API key header without putting the key itself in the command.',
      answer: '`-H "Authorization: Bearer $API_KEY"` (or `-H "X-Api-Key: $API_KEY"`, whichever the docs say), with the key stored in an environment variable.'
    },
    {
      prompt: 'Same key, same path: user A gets 200, user B gets 403. Authentication or authorization?',
      answer: 'Authorization. The key is accepted (no 401), so the server knows who is calling; B’s account or team is not allowed to access this resource. Check team membership or scopes, not the key.'
    }
  ],
  resources: [
    { title: 'curl tutorial (curl.se)', url: 'https://curl.se/docs/tutorial.html', note: 'Find -H, -d, -X and -i; rewrite the two curl commands above without looking.' },
    { title: 'Postman docs', url: 'https://learning.postman.com/docs/', note: 'Read about environments and variables; set up Sandbox and Production with baseUrl and apiKey.' }
  ]
}

const errors: Lesson = {
  id: 'ap-p02-errors',
  title: 'Reading API errors: 400, 401, 403, 404, 422, 429, 5xx and 202',
  thread: 'applied',
  minutes: 12,
  concept:
    'An API error is a message, not a dead end. The status code says which kind of problem, the body usually says which field or rule, and headers like `Retry-After` and a request id say what to do next and how to find it in the logs.',
  mentalModel:
    'A triage desk. Each status sends you to a different queue: change the request (400, 422), prove who you are (401), get permission (403), check the address (404), slow down (429), wait for the result (202), or escalate to the people who run the server (5xx). Your job is to read the ticket and send it to the right queue.',
  whyItMatters:
    'Most API tickets are one of these codes. Answering "what does it mean, whose move is it, what exactly should change" in one short reply is what separates a strong support engineer from one who escalates everything.',
  sections: [
    {
      heading: 'The decision table',
      body: md(
        '| Status | What the server is saying | Your next move |',
        '|---|---|---|',
        '| 400 | I cannot read this request (bad JSON, bad parameter format) | Show the exact syntax error and the corrected body |',
        '| 401 | I do not know who you are | Check the key is present, correct, and for this environment |',
        '| 403 | I know you; you may not do this | Check account, team, scopes; never bypass |',
        '| 404 | Nothing here for you (wrong path, wrong id, or another account’s id) | Check the id type and environment |',
        '| 409 | This clashes with the current state | Read the current state, then decide |',
        '| 422 | I read it; these fields break the rules | Fix each listed field |',
        '| 429 | Too many requests | Wait `Retry-After`, bounded retries, spread the load |',
        '| 500 | Something broke on our side | Escalate with request id, time, reproduction |',
        '| 502/503/504 | A gateway or dependency failed or timed out | Check status page; retry safely; escalate if it persists |',
        '| 202 | Accepted, still working | Check status later; do not resubmit |'
      )
    },
    {
      heading: '422: read every field error',
      body: md(
        'A good 422 body lists every problem at once. Fix them all in one go rather than one per attempt:',
        '',
        '```json',
        '{"error": "validation_failed",',
        ' "errors": [',
        '   {"field": "quantity", "message": "must be an integer >= 1"},',
        '   {"field": "ship_by",  "message": "must be a date in YYYY-MM-DD format"}',
        ' ]}',
        '```'
      ),
      code: `import json

body = '''{"error": "validation_failed", "errors": [
  {"field": "quantity", "message": "must be an integer >= 1"},
  {"field": "ship_by", "message": "must be a date in YYYY-MM-DD format"}]}'''
for e in json.loads(body)['errors']:
    print(f"- {e['field']}: {e['message']}")`,
      output: '- quantity: must be an integer >= 1\n- ship_by: must be a date in YYYY-MM-DD format'
    },
    {
      heading: '429 and Retry-After',
      body: md(
        'A 429 says "slow down". The `Retry-After` header says how many seconds to wait (it can also be a date, but seconds are the common case). The right client:',
        '',
        '1. waits at least `Retry-After` seconds,',
        '2. retries a **bounded** number of times (e.g. 3), then stops and reports the failure,',
        '3. refuses to wait absurdly long (a `Retry-After: 3600` means "your quota is used up", not "try again soon").',
        '',
        'The unsafe client retries immediately in a `while True` loop. It makes the limit worse, can get the key blocked, and never ends.'
      )
    },
    {
      heading: '202: accepted is not complete',
      body: md(
        'Some work takes time (running a lab test, generating a report, sending a batch). The API answers **202 Accepted** with an id and a status like `pending`. The work finishes later. You learn the outcome by:',
        '',
        '- **polling**: `GET /v1/lab-orders/{id}` until the status is final, a bounded number of times, or',
        '- **webhooks**: the API calls your URL when the status changes.',
        '',
        'The classic mistake: treating 202 as failure (no result yet) and submitting again, which creates duplicates.'
      )
    },
    {
      heading: '5xx: whose problem, and what to send',
      body: md(
        'A 500 is the server’s fault, but "the server" includes what it depends on. Before escalating, check it is **not** the customer: does the same request work for a different resource, or another customer? Is there a pattern (one lab partner, one region, since a time)? Then escalate with:',
        '',
        '- impact (who, how many, since when),',
        '- environment, timestamps (UTC) and **request ids**,',
        '- the exact reproduction (with the key redacted),',
        '- what you already ruled out, and the suspected layer.'
      )
    },
    {
      heading: 'The quiet failure: 200 with the wrong data',
      body: md(
        'Not every bug has an error code. If a query parameter is misspelled and the API ignores unknown parameters, the response is **200** with **unfiltered** data. The symptom is "the API returns things it should not". The check: compare what you asked for with what came back (does every item match the filter?), and compare the parameter names with the docs.'
      )
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'Cover the decision table. For each of 400, 401, 403, 404, 422, 429, 500, 202, write one realistic customer sentence that would produce it and the one-line reply you would send (what it means, what to change, or what you are doing next). Then compare with the table.'
      )
    }
  ],
  mistakes: [
    'Escalating a 4xx to engineering. A 4xx is the server working correctly; first find what in the request should change.',
    'Retrying a 4xx. Retrying an invalid request returns the same error; only 429 and some 5xx are worth retrying.',
    'Answering a 404 with "the record does not exist" before checking the id type and environment.',
    'Treating 202 as failure and resubmitting, creating duplicate orders.',
    'Saying "fixed" after a 500 stops without knowing why. Confirm with the request id and a fresh reproduction.'
  ],
  checks: [
    {
      prompt: 'A batch script gets `429` with `Retry-After: 20`. It retries immediately 50 times. What happens, and what should it do?',
      answer: 'Every immediate retry is also rejected (and may extend the limit or get the key blocked). It should wait at least 20 seconds, retry a bounded number of times (e.g. 3), and then stop and report the failure.'
    },
    {
      prompt: 'One customer gets 500 on every request for results from one lab partner; requests for other partners work; other customers report the same partner failing. Who owns the next step?',
      answer: 'Engineering (and possibly the partner): it is a dependency failure, not the customer. Escalate with the request ids, times, the pattern (one partner, many customers) and a reproduction. Tell the customer it is on our side and when they will hear next.'
    },
    {
      prompt: 'Why is "200 OK" not proof that a customer’s integration works?',
      answer: 'A 200 says the server answered without an error. The data can still be wrong for the customer (an ignored filter, the wrong environment’s data, a stale record). Check the content against what was asked for.'
    }
  ],
  resources: [
    { title: 'Retry-After header (MDN)', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After', note: 'Note both forms (seconds and a date); the cases here use seconds.' },
    { title: '422 Unprocessable Content (MDN)', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/422', note: 'Compare with 400: write one example request for each.' }
  ]
}

const reliable: Lesson = {
  id: 'ap-p02-reliable-client',
  title: 'A client that survives: pagination, timeouts, retries and idempotency',
  thread: 'applied',
  minutes: 14,
  concept:
    'Real APIs return big lists in pages, sometimes answer slowly, and limit how fast you can call them. A reliable client follows the cursor until there are no more pages, sets a timeout, retries only what is safe to retry, waits between retries, stops after a fixed number of attempts, and uses an idempotency key so a retried POST cannot create a duplicate.',
  mentalModel:
    'Reading a long book from a library that lends one chapter at a time. Each loan slip says where the next chapter starts (the cursor). If the librarian is slow you do not wait forever (timeout); if they say "come back in 30 seconds" you do (Retry-After); after three failed visits you go home and report it (bounded retries). If you ask twice for the same thing, the ticket number on your request (idempotency key) makes sure you only get one copy.',
  whyItMatters:
    'Missing data after page one, duplicate charges after a timeout, and scripts that hammer a rate-limited API are among the most common integration tickets. Interviewers ask you to fix exactly these clients.',
  sections: [
    {
      heading: 'Cursor pagination',
      body: md(
        'A list endpoint returns one page plus a pointer to the next:',
        '',
        '```json',
        '{"data": [{"id": "shp_1"}, {"id": "shp_2"}], "has_more": true, "next_cursor": "c_2"}',
        '```',
        '',
        'You send the cursor back (`?cursor=c_2`), keeping every other parameter the same, until `has_more` is false or `next_cursor` is null. Cursor pagination does not skip or repeat items when new records arrive, unlike `page=2` with an offset.'
      ),
      code: `PAGES = {
    None: {'data': [1, 2, 3], 'next_cursor': 'c2'},
    'c2': {'data': [4, 5, 6], 'next_cursor': 'c3'},
    'c3': {'data': [7], 'next_cursor': None},
}

def fetch(cursor):
    return PAGES[cursor]

def fetch_all():
    items, cursor = [], None
    while True:
        page = fetch(cursor)
        items.extend(page['data'])
        cursor = page['next_cursor']
        if not cursor:
            return items

print(fetch_all())`,
      output: '[1, 2, 3, 4, 5, 6, 7]'
    },
    {
      heading: 'Timeouts',
      body: md(
        'A timeout is how long the client waits before giving up. Without one, a hung server hangs your program too. Two facts:',
        '',
        '- **Always set one** (seconds, e.g. 10–30 for normal calls). In Python `requests`: `requests.get(url, timeout=10)`. In curl: `--max-time 10`.',
        '- **A timeout does not mean the request failed on the server.** The server may have finished the work and the reply got lost. For a GET that is harmless; for a POST that creates something (a payment, an order) a blind retry can do it twice.'
      )
    },
    {
      heading: 'Retries: what, how long, how many',
      body: md(
        '- **Retry**: timeouts, 429, 502, 503, 504. **Do not retry**: 400, 401, 403, 404, 422 (the same request will fail the same way).',
        '- **Wait**: `Retry-After` if the server sent it; otherwise exponential backoff (1s, 2s, 4s…), capped.',
        '- **Stop**: after a fixed number of attempts, then raise or report a clear error.'
      ),
      code: `def delays(max_retries=3, base=1, cap=8, retry_after=None):
    out = []
    for attempt in range(max_retries):
        if retry_after is not None:
            out.append(min(int(retry_after), cap))
        else:
            out.append(min(base * 2 ** attempt, cap))
    return out

print(delays())
print(delays(max_retries=5))
print(delays(retry_after='3'))`,
      output: '[1, 2, 4]\n[1, 2, 4, 8, 8]\n[3, 3, 3]'
    },
    {
      heading: 'Idempotency keys',
      body: md(
        'An **idempotency key** is a unique id the client generates once per logical operation and sends with every attempt of it, e.g. `Idempotency-Key: 6f1c…`. If the server already processed that key, it returns the original result instead of doing the work again. That turns "retry a POST after a timeout" from dangerous into safe.',
        '',
        '```bash',
        'curl -i -X POST "https://api.sandbox.example.test/v1/payments" \\',
        '  -H "Authorization: Bearer $EXAMPLE_API_KEY" \\',
        '  -H "Content-Type: application/json" \\',
        '  -H "Idempotency-Key: order-1042-payment" \\',
        '  -d \'{"order_id": "ord_1042", "amount": 4900, "currency": "usd"}\'',
        '```',
        '',
        'The key must be the **same** across retries of one payment and **different** for a different payment. A new key on every attempt is the same as no key.'
      ),
      code: `processed = {}

def create_payment(key, amount):
    if key in processed:
        return processed[key], 'replayed'
    pay_id = f'pay_{len(processed) + 1}'
    processed[key] = pay_id
    return pay_id, 'created'

print(create_payment('order-1042', 4900))
print(create_payment('order-1042', 4900))
print(create_payment('order-1043', 1200))`,
      output: "('pay_1', 'created')\n('pay_1', 'replayed')\n('pay_2', 'created')"
    },
    {
      heading: 'Guided rebuild',
      body: md(
        'From a blank editor, write `fetch_all(fetch)` that follows `next_cursor` until it is empty, and `with_retries(call, max_retries)` that retries only on 429/503, sleeps `Retry-After` (or 1, 2, 4…), and raises after the last attempt. Test both against fake functions that return canned pages and canned statuses. The micro-reps after this lesson check the same ideas.'
      )
    }
  ],
  mistakes: [
    'Reading only the first page because the loop checks the wrong field (`next` instead of `next_cursor`).',
    'Changing the filter between pages, or restarting from page one, producing duplicates.',
    'Using `while True` around a retry with no counter and no sleep.',
    'Generating a new idempotency key on each retry, which defeats it.',
    'Retrying 4xx errors that will never succeed.',
    'Having no timeout, so one hung request blocks a whole job.'
  ],
  checks: [
    {
      prompt: 'A payment POST times out after 10 seconds. The customer’s code retries and the end user is charged twice. What two changes stop this?',
      answer: 'Send an idempotency key that is generated once for this payment and reused on each retry (the server then returns the first result instead of charging again), and keep retries bounded. Also check the payment’s status before retrying when possible.'
    },
    {
      prompt: 'An export has 230 records. The customer’s script returns 100. What is the first thing you check in their code?',
      answer: 'The pagination loop: does it read `has_more` / `next_cursor` (with the exact field names in the docs) and send the cursor back with the same other parameters until there are no more pages?'
    },
    {
      prompt: 'Which of these should a client retry automatically: 422, 429, 503, 401, a timeout on GET?',
      answer: '429 (after Retry-After), 503 (with backoff) and the GET timeout. Not 422 or 401: the same request will fail the same way; the request itself must change.'
    }
  ],
  resources: [
    { title: 'Idempotent requests (Stripe docs)', url: 'https://docs.stripe.com/idempotency', note: 'A clear real-world description of idempotency keys; compare it with the code above.' },
    { title: 'Pagination (Stripe API reference)', url: 'https://docs.stripe.com/api/pagination', note: 'Find the cursor parameter and the "has more" field; map them onto the loop above.' }
  ]
}

export const LESSONS_A: { unitId: string; lesson: Lesson }[] = [
  { unitId: 'p01', lesson: journey },
  { unitId: 'p01', lesson: http },
  { unitId: 'p01', lesson: networkPanel },
  { unitId: 'p02', lesson: reproduce },
  { unitId: 'p02', lesson: errors },
  { unitId: 'p02', lesson: reliable }
]
