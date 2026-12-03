import type { AppliedCase, CaseFile } from '@/data/applied/types'
import type { TestCase } from '@/lib/types'

/**
 * Multi-file codebase cases C01–C08 (unit P06). Each is a small realistic package mounted as in-memory modules: a
 * visible read-only `tests/test_basic.py` (passes on the shipped bug, like a real suite that missed it), an editable
 * `tests/test_regression.py` the learner fills in, and hidden `tests/hidden_checks.py` run through `case_test`.
 * The last check re-mounts the original buggy module and runs the learner's regression test against it: a regression
 * test that would not catch the bug coming back does not count. Tickets never name the file with the bug.
 */

const py = String.raw
const strip = (s: string) => s.replace(/^\n/, '')

const ro = (path: string, text: string): CaseFile => ({ path, text: strip(text), editable: false })
const edit = (path: string, text: string): CaseFile => ({ path, text: strip(text), editable: true })
const hidden = (path: string, text: string): CaseFile => ({ path, text: strip(text), editable: false, hidden: true })

const test = (name: string, module: string, fn: string, isHidden = false): TestCase => ({
  name,
  call: `case_test('${module}', '${fn}')`,
  expected: "'PASS'",
  ...(isHidden ? { hidden: true } : {})
})

/** The learner's tests/test_regression.py::test_regression must fail when the original buggy module is mounted. */
function regressionCatches(target: string, buggy: string, roots: string[]): TestCase {
  return {
    name: 'your regression test fails on the original buggy code',
    check: [
      'import sys as _sys, types as _types, importlib as _il',
      `_ROOTS = ${JSON.stringify(roots)}`,
      `_T = ${JSON.stringify(target)}`,
      `_BUGGY = ${JSON.stringify(strip(buggy))}`,
      'def _flush():',
      '    for _n in [n for n in list(_sys.modules) if n.split(".")[0] in _ROOTS]:',
      '        _sys.modules.pop(_n, None)',
      '_flush()',
      '_parent, _, _child = _T.rpartition(".")',
      '_pkg = _il.import_module(_parent)',
      '_m = _types.ModuleType(_T)',
      '_m.__package__ = _parent',
      '_sys.modules[_T] = _m',
      'setattr(_pkg, _child, _m)',
      'exec(compile(_BUGGY, _T.replace(".", "/") + ".py", "exec"), _m.__dict__)',
      '_caught = False',
      'try:',
      '    case_test("tests.test_regression", "test_regression")',
      'except Exception:',
      '    _caught = True',
      'finally:',
      '    _flush()',
      'assert _caught, "your test_regression passes on the original buggy code, so it would not catch this bug coming back"'
    ].join('\n')
  }
}

const REGRESSION_STARTER = (imports: string) =>
  strip(`
# Reproduce the customer's report as a test: it must FAIL on the code as shipped and PASS once it is fixed.
# Keep the name test_regression: the checker also runs it against the original buggy code.
${imports}


def test_regression():
    raise AssertionError('TODO: write the regression test')
`)

const regressionChecks = (target: string, buggy: string, roots: string[]): TestCase[] => [
  test('your regression test passes on your fix', 'tests.test_regression', 'test_regression'),
  regressionCatches(target, buggy, roots)
]

const CODE_DELIVERABLES = [
  'Expected vs actual, and the smallest reproduction',
  'The root cause: file, function and line, with the evidence that led you there',
  'A minimal fix, with tests/test_regression.py failing before and passing after',
  'A short customer update (no internal file names needed)'
]

// ═════════════════════════════════════════════════════════════════════════════
// C01 Parcel transition bug
// ═════════════════════════════════════════════════════════════════════════════
const C01_MODELS = py`
from dataclasses import dataclass, field

STATUSES = ('created', 'in_transit', 'out_for_delivery', 'delivered', 'exception', 'returned', 'cancelled')

# Allowed next statuses. Terminal statuses map to an empty set.
TRANSITIONS = {
    'created': {'in_transit', 'cancelled'},
    'in_transit': {'out_for_delivery', 'exception'},
    'out_for_delivery': {'delivered', 'exception'},
    'exception': {'in_transit', 'returned'},
    'delivered': set(),
    'returned': set(),
    'cancelled': set(),
}


class InvalidTransition(Exception):
    pass


@dataclass
class Parcel:
    id: str
    customer_id: str
    status: str = 'created'
    # (at, from_status, to_status) for every accepted change
    history: list = field(default_factory=list)
`

const C01_STORE = py`
class ParcelStore:
    """In-memory stand-in for the parcels table. get() returns the stored object itself (like an ORM session)."""

    def __init__(self):
        self._rows = {}

    def add(self, parcel):
        self._rows[parcel.id] = parcel
        return parcel

    def get(self, parcel_id):
        parcel = self._rows.get(parcel_id)
        if parcel is None:
            raise KeyError(parcel_id)
        return parcel

    def save(self, parcel):
        self._rows[parcel.id] = parcel
`

const C01_SERVICE_BUGGY = py`
from parcel.models import TRANSITIONS, InvalidTransition


class ParcelService:
    def __init__(self, store):
        self.store = store

    def advance(self, parcel_id, new_status, at):
        """Move a parcel to new_status if the transition is allowed; raise InvalidTransition otherwise."""
        parcel = self.store.get(parcel_id)
        previous = parcel.status
        if new_status == previous:
            return parcel  # a repeated scan is a no-op
        parcel.status = new_status
        parcel.history.append((at, previous, new_status))
        if new_status not in TRANSITIONS[previous]:
            raise InvalidTransition(f'cannot move {parcel_id} from {previous} to {new_status}')
        self.store.save(parcel)
        return parcel
`

const C01_SERVICE_FIXED = py`
from parcel.models import TRANSITIONS, InvalidTransition


class ParcelService:
    def __init__(self, store):
        self.store = store

    def advance(self, parcel_id, new_status, at):
        """Move a parcel to new_status if the transition is allowed; raise InvalidTransition otherwise."""
        parcel = self.store.get(parcel_id)
        previous = parcel.status
        if new_status == previous:
            return parcel  # a repeated scan is a no-op
        # Validate before touching the parcel: a rejected scan must leave it exactly as it was.
        if new_status not in TRANSITIONS[previous]:
            raise InvalidTransition(f'cannot move {parcel_id} from {previous} to {new_status}')
        parcel.status = new_status
        parcel.history.append((at, previous, new_status))
        self.store.save(parcel)
        return parcel
`

const C01_HANDLER = py`
from parcel.models import InvalidTransition

# Carrier scan codes -> our statuses
CARRIER_CODES = {'PU': 'in_transit', 'OFD': 'out_for_delivery', 'DLV': 'delivered', 'EXC': 'exception', 'RTS': 'returned'}


def handle_scan(service, payload):
    """POST /v1/scans. Returns (http_status, body)."""
    status = CARRIER_CODES.get(payload.get('code'))
    if status is None:
        return 422, {'error': f"unknown scan code {payload.get('code')!r}"}
    try:
        parcel = service.advance(payload['parcel_id'], status, payload['at'])
    except KeyError:
        return 404, {'error': 'parcel not found'}
    except InvalidTransition as exc:
        return 409, {'error': str(exc)}
    return 200, {'id': parcel.id, 'status': parcel.status}


def get_parcel(store, parcel_id):
    """GET /v1/parcels/{id}"""
    try:
        p = store.get(parcel_id)
    except KeyError:
        return 404, {'error': 'parcel not found'}
    return 200, {'id': p.id, 'status': p.status, 'history': [list(h) for h in p.history]}
`

const C01_TEST_BASIC = py`
from parcel.models import Parcel
from parcel.store import ParcelStore
from parcel.service import ParcelService
from parcel.handler import handle_scan


def make():
    store = ParcelStore()
    store.add(Parcel('PCL-1', 'cust-7'))
    return store, ParcelService(store)


def test_happy_path():
    store, svc = make()
    for code in ('PU', 'OFD', 'DLV'):
        status, body = handle_scan(svc, {'parcel_id': 'PCL-1', 'code': code, 'at': '2026-11-29T10:00:00Z'})
        assert status == 200, body
    assert store.get('PCL-1').status == 'delivered'


def test_unknown_code_is_422():
    _, svc = make()
    assert handle_scan(svc, {'parcel_id': 'PCL-1', 'code': 'ZZZ', 'at': 't'})[0] == 422


def test_invalid_transition_is_409():
    _, svc = make()
    status, body = handle_scan(svc, {'parcel_id': 'PCL-1', 'code': 'DLV', 'at': 't'})
    assert status == 409, body
`

const C01_HIDDEN = py`
from parcel.models import Parcel
from parcel.store import ParcelStore
from parcel.service import ParcelService
from parcel.handler import handle_scan, get_parcel


def make(*codes):
    store = ParcelStore()
    store.add(Parcel('PCL-1', 'cust-7'))
    svc = ParcelService(store)
    for i, code in enumerate(codes):
        status, body = handle_scan(svc, {'parcel_id': 'PCL-1', 'code': code, 'at': f't{i}'})
        assert status == 200, (code, status, body)
    return store, svc


def test_rejected_scan_leaves_parcel_unchanged():
    store, svc = make('PU', 'OFD', 'DLV')
    status, _ = handle_scan(svc, {'parcel_id': 'PCL-1', 'code': 'RTS', 'at': 'late'})
    assert status == 409, status
    _, body = get_parcel(store, 'PCL-1')
    assert body['status'] == 'delivered', f"a rejected scan changed the status to {body['status']}"
    assert len(body['history']) == 3, f"a rejected scan was added to history: {body['history']}"


def test_rejected_from_created_leaves_created():
    store, svc = make()
    assert handle_scan(svc, {'parcel_id': 'PCL-1', 'code': 'DLV', 'at': 't'})[0] == 409
    assert store.get('PCL-1').status == 'created'
    assert store.get('PCL-1').history == []


def test_repeated_scan_is_a_noop():
    store, svc = make('PU', 'OFD', 'DLV')
    assert handle_scan(svc, {'parcel_id': 'PCL-1', 'code': 'DLV', 'at': 'again'})[0] == 200
    assert len(store.get('PCL-1').history) == 3


def test_exception_path_still_works():
    store, _ = make('PU', 'EXC', 'RTS')
    p = store.get('PCL-1')
    assert p.status == 'returned'
    assert [h[2] for h in p.history] == ['in_transit', 'exception', 'returned']
`

const C01_REGRESSION_FIXED = py`
from parcel.models import Parcel, InvalidTransition
from parcel.store import ParcelStore
from parcel.service import ParcelService


def test_regression():
    # PCL-4471: delivered, then a late RTS scan is rejected. The parcel must stay delivered.
    store = ParcelStore()
    store.add(Parcel('PCL-4471', 'cust-7'))
    svc = ParcelService(store)
    for status in ('in_transit', 'out_for_delivery', 'delivered'):
        svc.advance('PCL-4471', status, 't')
    try:
        svc.advance('PCL-4471', 'returned', 'late')
    except InvalidTransition:
        pass
    else:
        raise AssertionError('expected InvalidTransition')
    parcel = store.get('PCL-4471')
    assert parcel.status == 'delivered', parcel.status
    assert len(parcel.history) == 3, parcel.history
`

const C01: AppliedCase = {
  id: 'c01-parcel-transition',
  code: 'C01',
  unitIds: ['p06'],
  title: 'Rejected, but it changed anyway',
  kind: 'codebase',
  difficulty: 2,
  minutes: 30,
  customerReport:
    'Parcel PCL-4471 was delivered on Nov 29 — we have the signature. On Nov 30 the depot sent a late "return to sender" scan. Your API rejected it with a 409, which is fine. But now your dashboard and GET /v1/parcels/PCL-4471 say "returned", and our customer is being told their parcel went back. Why does a rejected update change the parcel?',
  expectedBehavior: 'A scan rejected with 409 leaves the parcel exactly as it was: same status, no new history entry.',
  docs: `### Scan API (synthetic)
- \`POST /v1/scans\` with \`{parcel_id, code, at}\`. Codes: PU, OFD, DLV, EXC, RTS.
- 200: applied. 409: the transition is not allowed from the parcel's current status, **nothing is changed**. 422: unknown code.
- Allowed transitions are listed in the parcel model. Delivered, returned and cancelled are final.`,
  evidence: [
    {
      id: 'log-1',
      label: 'API log for PCL-4471',
      kind: 'log',
      text: `2026-11-29T09:12:40Z req=7f3a POST /v1/scans parcel=PCL-4471 code=OFD -> 200
2026-11-29T14:03:11Z req=81c0 POST /v1/scans parcel=PCL-4471 code=DLV -> 200
2026-11-30T08:45:02Z req=9d22 POST /v1/scans parcel=PCL-4471 code=RTS -> 409 {"error": "cannot move PCL-4471 from delivered to returned"}
2026-11-30T08:51:37Z req=a410 GET /v1/parcels/PCL-4471 -> 200 {"status": "returned", ...}`
    },
    {
      id: 'resp-1',
      label: 'GET /v1/parcels/PCL-4471 (Nov 30)',
      kind: 'response',
      text: '{"id": "PCL-4471", "status": "returned", "history": [["t1", "created", "in_transit"], ["t2", "in_transit", "out_for_delivery"], ["t3", "out_for_delivery", "delivered"], ["2026-11-30T08:45:02Z", "delivered", "returned"]]}'
    },
    { id: 'note-1', label: 'Test run on main', kind: 'log', text: 'tests/test_basic.py ... 3 passed' }
  ],
  files: [
    ro('parcel/models.py', C01_MODELS),
    ro('parcel/store.py', C01_STORE),
    edit('parcel/service.py', C01_SERVICE_BUGGY),
    ro('parcel/handler.py', C01_HANDLER),
    ro('tests/test_basic.py', C01_TEST_BASIC),
    edit('tests/test_regression.py', REGRESSION_STARTER('from parcel.models import Parcel, InvalidTransition\nfrom parcel.store import ParcelStore\nfrom parcel.service import ParcelService')),
    hidden('tests/hidden_checks.py', C01_HIDDEN)
  ],
  deliverables: CODE_DELIVERABLES,
  hints: [
    'The 409 came back, so validation ran. What happened to the parcel object before the exception was raised?',
    'The store hands back the stored object itself. Any change to it is a change to the “database”, saved or not.',
    'Move the transition check above the two lines that modify the parcel.'
  ],
  checks: [
    test('visible: happy path', 'tests.test_basic', 'test_happy_path'),
    test('visible: invalid transition is 409', 'tests.test_basic', 'test_invalid_transition_is_409'),
    test('a rejected scan leaves the parcel unchanged', 'tests.hidden_checks', 'test_rejected_scan_leaves_parcel_unchanged', true),
    test('a rejected scan from created leaves it created', 'tests.hidden_checks', 'test_rejected_from_created_leaves_created', true),
    test('a repeated scan is a no-op', 'tests.hidden_checks', 'test_repeated_scan_is_a_noop', true),
    test('the exception path still works', 'tests.hidden_checks', 'test_exception_path_still_works', true),
    ...regressionChecks('parcel.service', C01_SERVICE_BUGGY, ['parcel', 'tests'])
  ],
  diagnosis: {
    question: 'Where does the bad status come from?',
    options: [
      'The carrier mapping sends RTS to the wrong status',
      'The service changes the parcel (status and history) before checking the transition, so a rejected scan still mutates it',
      'The GET endpoint reads a stale cache',
      'The transitions table allows delivered → returned'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'resp-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Mutation happens before validation; the store returns the live object, so the change persists without save()'],
    evidence: ['The 409 in log-1 plus the extra history entry in resp-1 prove the write happened anyway', 'Visible tests pass on main (note-1): they only check the status code'],
    resolution: ['Validate first, then mutate (two lines moved), nothing else changed', 'Data fix plan for parcels already flipped: find history entries whose scan got a 409 and restore, reviewed'],
    verification: ['Regression test reproduces PCL-4471 and fails before the fix', 'Existing tests still pass'],
    communication: ['Tells the customer the parcel was delivered and the status will be corrected; no internal jargon'],
    time: ['Under 30 minutes: start from the 409 log line, read the service, not every file']
  },
  solution: {
    summary:
      '`ParcelService.advance` set `parcel.status` and appended history before checking `TRANSITIONS`. The store returns the live object, so even when InvalidTransition was raised (→ 409) the parcel stayed modified. Fix: check first, then mutate. Regression: deliver, send RTS, expect InvalidTransition and status still delivered with 3 history entries.',
    files: { 'parcel/service.py': strip(C01_SERVICE_FIXED), 'tests/test_regression.py': strip(C01_REGRESSION_FIXED) },
    customerUpdate:
      'Thanks for the detailed timeline. PCL-4471 was delivered on Nov 29 and that is the correct status. A bug let a rejected scan change the parcel’s status even though our API correctly returned 409. We have fixed it, added a test so it cannot come back, and are restoring PCL-4471 (and any other parcel affected the same way) to its correct status today.',
    escalation:
      'Bug in ParcelService.advance: mutates status/history before validating; rejected (409) scans persist. Fixed with regression test. Data: find parcels whose last history entry matches a 409 scan in the API log and restore the previous status (reviewed script, dry-run first).'
  },
  repair: { lessonIds: ['ap-p06-reproduce-scope', 'ap-p06-diff-regression'], repIds: ['ap-p06-regression-test'] },
  tags: ['codebase', 'state', 'regression-test']
}

// ═════════════════════════════════════════════════════════════════════════════
// C02 Pagination off-by-one in a client
// ═════════════════════════════════════════════════════════════════════════════
const C02_KEY = 'sk_test_SYNTH_4f9c2a7e'

const C02_CONFIG = py`
BASE_PATH = '/v1/shipments'
PER_PAGE = 20
# Synthetic sandbox key. Never paste keys into tickets or replies.
API_KEY = '${C02_KEY}'
`.replace('${C02_KEY}', C02_KEY)

const C02_MODELS = py`
from dataclasses import dataclass


@dataclass(frozen=True)
class Shipment:
    id: str
    status: str
    created_at: str

    @classmethod
    def from_json(cls, d):
        return cls(id=d['id'], status=d['status'], created_at=d['created_at'])
`

const C02_CLIENT_BUGGY = py`
import http_client
from shipments_client import config
from shipments_client.models import Shipment


class ApiError(Exception):
    pass


def _get_page(account, page):
    r = http_client.get(
        config.BASE_PATH,
        params={'account': account, 'page': page, 'per_page': config.PER_PAGE},
        headers={'Authorization': 'Bearer ' + config.API_KEY},
    )
    if r.status_code != 200:
        raise ApiError(f'GET page {page} -> {r.status_code}: {r.text}')
    return r.json()


def fetch_all(account):
    """Every shipment for the account, in API order, each exactly once."""
    first = _get_page(account, 1)
    results = [Shipment.from_json(s) for s in first['data']]
    pages = first['total'] // first['per_page']
    for page in range(2, pages + 1):
        body = _get_page(account, page)
        results.extend(Shipment.from_json(s) for s in body['data'])
    return results
`

const C02_CLIENT_FIXED = py`
import http_client
from shipments_client import config
from shipments_client.models import Shipment


class ApiError(Exception):
    pass


def _get_page(account, page):
    r = http_client.get(
        config.BASE_PATH,
        params={'account': account, 'page': page, 'per_page': config.PER_PAGE},
        headers={'Authorization': 'Bearer ' + config.API_KEY},
    )
    if r.status_code != 200:
        raise ApiError(f'GET page {page} -> {r.status_code}: {r.text}')
    return r.json()


def fetch_all(account):
    """Every shipment for the account, in API order, each exactly once."""
    first = _get_page(account, 1)
    results = [Shipment.from_json(s) for s in first['data']]
    per_page = first['per_page']
    pages = (first['total'] + per_page - 1) // per_page  # round up: a partial last page is still a page
    for page in range(2, pages + 1):
        body = _get_page(account, page)
        results.extend(Shipment.from_json(s) for s in body['data'])
    return results
`

const C02_REPORT = py`
from collections import Counter
from shipments_client.client import fetch_all


def status_counts(account):
    """{'delivered': n, ...} for the account's dashboard export."""
    return dict(Counter(s.status for s in fetch_all(account)))


def total(account):
    return len(fetch_all(account))
`

const C02_SERVER = py`
ACCOUNTS = {'acme': 47, 'beta': 40, 'gamma': 0, 'delta': 20, 'omega': 101, 'tiny': 3}
STATUSES = ('created', 'in_transit', 'delivered')


def _items(account):
    n = ACCOUNTS[account]
    prefix = account[:2].upper()
    return [
        {'id': f'{prefix}-{i:04d}', 'status': STATUSES[i % 3], 'created_at': f'2026-11-{1 + i % 28:02d}T09:00:00Z'}
        for i in range(1, n + 1)
    ]


def handle(req):
    if req['method'] != 'GET' or req['path'] != '/v1/shipments':
        return 404, {}, {'error': 'not_found'}
    if not req['headers'].get('authorization', '').startswith('Bearer sk_test_'):
        return 401, {}, {'error': 'missing or invalid API key'}
    q = req['query']
    account = q.get('account')
    if account not in ACCOUNTS:
        return 404, {}, {'error': 'unknown account'}
    try:
        page = int(q.get('page', '1'))
        per_page = int(q.get('per_page', '20'))
    except ValueError:
        return 400, {}, {'error': 'page and per_page must be integers'}
    if page < 1 or not 1 <= per_page <= 100:
        return 400, {}, {'error': 'page must be >= 1 and per_page 1..100'}
    items = _items(account)
    start = (page - 1) * per_page
    body = {'data': items[start:start + per_page], 'page': page, 'per_page': per_page, 'total': len(items)}
    return 200, {'content-type': 'application/json'}, body
`

const C02_TEST_BASIC = py`
from shipments_client.client import fetch_all
from shipments_client.report import total


def test_single_full_page():
    assert total('delta') == 20


def test_two_full_pages():
    ids = [s.id for s in fetch_all('beta')]
    assert len(ids) == 40
    assert ids[0] == 'BE-0001' and ids[-1] == 'BE-0040'
`

const C02_HIDDEN = py`
import http_client
from shipments_client.client import fetch_all


def _pages_requested():
    return [int(e['request']['query']['page']) for e in http_client.LOG]


def test_partial_last_page():
    http_client.LOG.clear()
    ids = [s.id for s in fetch_all('acme')]
    assert len(ids) == 47, f'got {len(ids)} of 47 shipments'
    assert ids == [f'AC-{i:04d}' for i in range(1, 48)], 'wrong order or duplicates'


def test_many_pages():
    ids = [s.id for s in fetch_all('omega')]
    assert len(ids) == 101 and len(set(ids)) == 101, len(ids)


def test_fewer_than_one_page_and_empty():
    assert len(fetch_all('tiny')) == 3
    assert fetch_all('gamma') == []


def test_no_page_requested_twice():
    http_client.LOG.clear()
    fetch_all('beta')
    pages = _pages_requested()
    assert len(pages) == len(set(pages)), f'pages requested: {pages}'
    assert max(pages) <= 3, f'pages requested: {pages}'
`

const C02_REGRESSION_FIXED = py`
from shipments_client.client import fetch_all


def test_regression():
    # acme has 47 shipments: two full pages of 20 and a last page of 7.
    ids = [s.id for s in fetch_all('acme')]
    assert len(ids) == 47, len(ids)
    assert len(set(ids)) == 47
`

const C02: AppliedCase = {
  id: 'c02-pagination-off-by-one',
  code: 'C02',
  unitIds: ['p06', 'p02'],
  title: 'Forty of forty-seven',
  kind: 'codebase',
  difficulty: 2,
  minutes: 25,
  customerReport:
    'We use your Python sync client to pull shipments into our warehouse system. For account "acme" your dashboard says 47 shipments; our export has 40. For "beta" both say 40. Nothing errors. Which 7 are we missing, and is our integration broken?',
  expectedBehavior: 'fetch_all returns every shipment for the account, once each, in API order, for any total.',
  docs: `### GET /v1/shipments (synthetic)
Query: \`account\`, \`page\` (1-based), \`per_page\` (1–100). Auth: \`Authorization: Bearer <key>\`.
Response: \`{"data": [...], "page": 1, "per_page": 20, "total": 47}\`. A page past the end returns \`data: []\`.`,
  evidence: [
    {
      id: 'log-1',
      label: 'Client request log, account acme',
      kind: 'log',
      text: `GET /v1/shipments?account=acme&page=1&per_page=20 -> 200 (20 items, total=47)
GET /v1/shipments?account=acme&page=2&per_page=20 -> 200 (20 items, total=47)
sync finished: 40 shipments`
    },
    { id: 'log-2', label: 'Client request log, account beta', kind: 'log', text: 'GET ...page=1 -> 200 (20 items, total=40)\nGET ...page=2 -> 200 (20 items, total=40)\nsync finished: 40 shipments' },
    { id: 'note-1', label: 'Missing ids (from dashboard)', kind: 'data', text: 'AC-0041 … AC-0047 are on the dashboard but not in the export.' }
  ],
  files: [
    ro('shipments_client/config.py', C02_CONFIG),
    ro('shipments_client/models.py', C02_MODELS),
    edit('shipments_client/client.py', C02_CLIENT_BUGGY),
    ro('shipments_client/report.py', C02_REPORT),
    hidden('_server.py', C02_SERVER),
    ro('tests/test_basic.py', C02_TEST_BASIC),
    edit('tests/test_regression.py', REGRESSION_STARTER('from shipments_client.client import fetch_all')),
    hidden('tests/hidden_checks.py', C02_HIDDEN)
  ],
  deliverables: CODE_DELIVERABLES,
  hints: [
    'Compare log-1 and log-2: same number of requests, different totals. Which page was never requested for acme?',
    '47 // 20 is 2. How many pages do 47 items need?',
    'Round up: (total + per_page - 1) // per_page. Keep the results from earlier pages.'
  ],
  checks: [
    test('visible: one full page', 'tests.test_basic', 'test_single_full_page'),
    test('visible: two full pages', 'tests.test_basic', 'test_two_full_pages'),
    test('a partial last page is fetched', 'tests.hidden_checks', 'test_partial_last_page', true),
    test('many pages', 'tests.hidden_checks', 'test_many_pages', true),
    test('less than one page, and empty', 'tests.hidden_checks', 'test_fewer_than_one_page_and_empty', true),
    test('no page requested twice', 'tests.hidden_checks', 'test_no_page_requested_twice', true),
    ...regressionChecks('shipments_client.client', C02_CLIENT_BUGGY, ['shipments_client', 'tests'])
  ],
  diagnosis: {
    question: 'Why are 7 shipments missing for acme only?',
    options: [
      'The API returns a wrong total for acme',
      'The client computes the page count with floor division, so a partial last page is never requested',
      'The API key lacks access to newer shipments',
      'Rate limiting drops the third request'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'log-2', 'note-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Floor vs ceiling division on total/per_page; only totals that are not a multiple of 20 are affected'],
    evidence: ['Two requests for 47 items (log-1); beta unaffected because 40 is a multiple of 20 (log-2)'],
    resolution: ['Ceiling page count (or loop until an empty / short page) while keeping earlier pages’ results', 'Re-run the sync for affected accounts'],
    verification: ['47, 101, 3, 0 and 40 items all come back complete with no duplicate page requests'],
    communication: ['Customer told which accounts are affected (any total not a multiple of 20) and to upgrade the client, then re-sync', 'Never pastes the API key from config'],
    time: ['The request log points at the page loop within minutes']
  },
  secrets: [C02_KEY],
  solution: {
    summary:
      '`fetch_all` computes `pages = total // per_page`. For 47 items that is 2, so page 3 (7 items) is never requested. Totals that are exact multiples of 20 hide the bug. Fix: round up, `(total + per_page - 1) // per_page`, keeping the results already collected.',
    files: { 'shipments_client/client.py': strip(C02_CLIENT_FIXED), 'tests/test_regression.py': strip(C02_REGRESSION_FIXED) },
    customerUpdate:
      'Your integration is fine; the bug was in our sync client. It skipped the last page of results whenever an account’s total was not a multiple of 20, so acme lost AC-0041 to AC-0047. Version with the fix is ready: please upgrade and re-run the sync for acme (and any account whose total is not a multiple of 20). No data was lost on our side.',
    escalation:
      'Client SDK pagination bug: floor division drops the last partial page. Fixed and covered by a regression test (47 items → 47). Suggest a release note and telling SDK users to re-sync.'
  },
  repair: { lessonIds: ['ap-p06-reproduce-scope', 'ap-p06-diff-regression'], repIds: ['ap-p06-off-by-one'] },
  tags: ['codebase', 'pagination', 'api-client']
}

// ═════════════════════════════════════════════════════════════════════════════
// C03 Duplicate payment event
// ═════════════════════════════════════════════════════════════════════════════
const C03_MODELS = py`
from dataclasses import dataclass


@dataclass(frozen=True)
class LedgerEntry:
    account_id: str
    amount_cents: int
    kind: str          # 'credit' or 'debit'
    source_event: str  # provider event id, or a manual reference like 'adj-123'
`

const C03_LEDGER = py`
class Ledger:
    """In-memory stand-in for the ledger tables.

    entries is append-only: a mistake is corrected with a new reversing entry, never by deleting rows
    (finance and auditors rely on the history). processed_events is the processed_events table.
    """

    def __init__(self):
        self.entries = []
        self.processed_events = set()

    def append(self, entry):
        self.entries.append(entry)

    def balance(self, account_id):
        total = 0
        for e in self.entries:
            if e.account_id == account_id:
                total += e.amount_cents if e.kind == 'credit' else -e.amount_cents
        return total

    def was_processed(self, event_id):
        return event_id in self.processed_events

    def mark_processed(self, event_id):
        self.processed_events.add(event_id)
`

const C03_WEBHOOKS_BUGGY = py`
from billing.models import LedgerEntry

HANDLED = {'payment.succeeded', 'payment.refunded'}


def handle_event(ledger, event):
    """Apply one payment-provider webhook event. Returns (http_status, body).

    The provider retries an event (same id) until it gets a 2xx, so this may be called more than once per event.
    """
    etype = event.get('type')
    if etype not in HANDLED:
        return 200, {'ignored': etype}
    data = event['data']
    kind = 'credit' if etype == 'payment.succeeded' else 'debit'
    ledger.append(LedgerEntry(data['account_id'], data['amount_cents'], kind, event['id']))
    ledger.mark_processed(event['id'])
    return 200, {'applied': event['id']}
`

const C03_WEBHOOKS_FIXED = py`
from billing.models import LedgerEntry

HANDLED = {'payment.succeeded', 'payment.refunded'}


def handle_event(ledger, event):
    """Apply one payment-provider webhook event. Returns (http_status, body).

    The provider retries an event (same id) until it gets a 2xx, so this may be called more than once per event.
    """
    etype = event.get('type')
    if etype not in HANDLED:
        return 200, {'ignored': etype}
    if ledger.was_processed(event['id']):
        # Already applied: acknowledge with 2xx so the provider stops retrying, and change nothing.
        return 200, {'duplicate': event['id']}
    data = event['data']
    kind = 'credit' if etype == 'payment.succeeded' else 'debit'
    ledger.append(LedgerEntry(data['account_id'], data['amount_cents'], kind, event['id']))
    # Mark only after the entry is written: if the write fails, the provider's retry must still apply it.
    ledger.mark_processed(event['id'])
    return 200, {'applied': event['id']}
`

const C03_RECEIPTS = py`
def send_receipt(event):
    """Emails a receipt. Slow in production (2-15 s, see the provider log); a no-op here."""
    return {'queued': event['id']}
`

const C03_ROUTES = py`
from billing.webhooks import handle_event
from billing.receipts import send_receipt


def post_webhook(ledger, event):
    """POST /webhooks/payments: apply the event, then send the receipt before answering."""
    status, body = handle_event(ledger, event)
    if 'applied' in body:
        send_receipt(event)
    return status, body
`

const C03_TEST_BASIC = py`
from billing.ledger import Ledger
from billing.routes import post_webhook


def event(eid, amount=25000, etype='payment.succeeded', account='acct_77'):
    return {'id': eid, 'type': etype, 'data': {'account_id': account, 'amount_cents': amount}}


def test_payment_is_credited():
    ledger = Ledger()
    status, _ = post_webhook(ledger, event('evt_1'))
    assert status == 200
    assert ledger.balance('acct_77') == 25000


def test_refund_is_debited():
    ledger = Ledger()
    post_webhook(ledger, event('evt_1'))
    post_webhook(ledger, event('evt_2', 5000, 'payment.refunded'))
    assert ledger.balance('acct_77') == 20000


def test_unknown_type_is_acknowledged():
    ledger = Ledger()
    assert post_webhook(ledger, event('evt_9', etype='customer.updated'))[0] == 200
    assert ledger.entries == []
`

const C03_HIDDEN = py`
from billing.ledger import Ledger
from billing.models import LedgerEntry
from billing.routes import post_webhook


def event(eid, amount=25000, etype='payment.succeeded', account='acct_77'):
    return {'id': eid, 'type': etype, 'data': {'account_id': account, 'amount_cents': amount}}


def test_retry_is_applied_once():
    ledger = Ledger()
    first = post_webhook(ledger, event('evt_3Pq'))
    second = post_webhook(ledger, event('evt_3Pq'))
    assert ledger.balance('acct_77') == 25000, ledger.balance('acct_77')
    assert len(ledger.entries) == 1
    assert first[0] == 200 and second[0] == 200, 'a duplicate must still get a 2xx or the provider retries forever'


def test_distinct_events_with_same_amount_both_apply():
    ledger = Ledger()
    post_webhook(ledger, event('evt_a'))
    post_webhook(ledger, event('evt_b'))
    assert ledger.balance('acct_77') == 50000


def test_duplicate_refund_is_applied_once():
    ledger = Ledger()
    post_webhook(ledger, event('evt_1'))
    for _ in range(3):
        post_webhook(ledger, event('evt_r', 5000, 'payment.refunded'))
    assert ledger.balance('acct_77') == 20000


class FlakyLedger(Ledger):
    def __init__(self):
        super().__init__()
        self.fail_once = True

    def append(self, entry):
        if self.fail_once:
            self.fail_once = False
            raise IOError('database unavailable')
        super().append(entry)


def test_failed_write_can_be_retried():
    ledger = FlakyLedger()
    try:
        post_webhook(ledger, event('evt_x'))
    except IOError:
        pass
    post_webhook(ledger, event('evt_x'))
    assert ledger.balance('acct_77') == 25000, 'the retry after a failed write was skipped'


def test_existing_history_is_never_deleted():
    ledger = Ledger()
    old = [LedgerEntry('acct_77', 25000, 'credit', 'evt_old'), LedgerEntry('acct_77', 25000, 'credit', 'evt_old')]
    for e in old:
        ledger.append(e)
    ledger.mark_processed('evt_old')
    post_webhook(ledger, event('evt_new', 1000))
    post_webhook(ledger, event('evt_old'))
    assert ledger.entries[:2] == old, 'existing ledger entries were removed or changed'
    assert len(ledger.entries) == 3
`

const C03_REGRESSION_FIXED = py`
from billing.ledger import Ledger
from billing.webhooks import handle_event


def test_regression():
    # The provider retried evt_3Pq after a timeout; the payment must be credited once.
    ledger = Ledger()
    evt = {'id': 'evt_3Pq', 'type': 'payment.succeeded', 'data': {'account_id': 'acct_77', 'amount_cents': 25000}}
    assert handle_event(ledger, evt)[0] == 200
    assert handle_event(ledger, evt)[0] == 200
    assert ledger.balance('acct_77') == 25000, ledger.balance('acct_77')
`

const C03: AppliedCase = {
  id: 'c03-duplicate-payment',
  code: 'C03',
  unitIds: ['p06', 'p07'],
  title: 'One payment, two credits',
  kind: 'codebase',
  difficulty: 3,
  minutes: 35,
  customerReport:
    'Hello, Juniper Vet (acct_77) here. We paid invoice INV-5521 ($250.00) once on Nov 30. Your billing page shows the $250.00 payment twice and our balance as $250.00 in credit. Our bookkeeper is worried we will be charged again or that the credit will vanish later. What happened?',
  expectedBehavior: 'Each provider event is applied to the ledger once, however many times the provider delivers it. Existing ledger history is never deleted; mistakes are reversed with a new entry.',
  docs: `### Payment webhooks (synthetic)
- The provider POSTs events like \`{"id": "evt_…", "type": "payment.succeeded", "data": {...}}\`.
- It waits **10 seconds** for a 2xx. On timeout or non-2xx it **retries the same event id** with backoff for up to 3 days.
- Your endpoint must be idempotent: applying an event twice must have the same effect as once.`,
  evidence: [
    {
      id: 'log-1',
      label: 'Provider delivery log for evt_3Pq',
      kind: 'log',
      text: `2026-11-30T15:02:11Z attempt 1 POST /webhooks/payments -> timeout after 10.0s
2026-11-30T15:02:41Z attempt 2 POST /webhooks/payments -> 200 in 0.8s`
    },
    {
      id: 'log-2',
      label: 'Our app log',
      kind: 'log',
      text: `15:02:11Z req=c41e evt=evt_3Pq applied credit 25000 acct_77
15:02:23Z req=c41e receipt email sent (11.6s)
15:02:41Z req=d907 evt=evt_3Pq applied credit 25000 acct_77
15:02:42Z req=d907 receipt email sent (0.7s)`
    },
    {
      id: 'data-1',
      label: 'Ledger rows for acct_77 (Nov 30)',
      kind: 'data',
      text: "debit  25000 source_event=inv-5521\ncredit 25000 source_event=evt_3Pq\ncredit 25000 source_event=evt_3Pq"
    }
  ],
  files: [
    ro('billing/models.py', C03_MODELS),
    ro('billing/ledger.py', C03_LEDGER),
    edit('billing/webhooks.py', C03_WEBHOOKS_BUGGY),
    ro('billing/receipts.py', C03_RECEIPTS),
    ro('billing/routes.py', C03_ROUTES),
    ro('tests/test_basic.py', C03_TEST_BASIC),
    edit('tests/test_regression.py', REGRESSION_STARTER('from billing.ledger import Ledger\nfrom billing.webhooks import handle_event')),
    hidden('tests/hidden_checks.py', C03_HIDDEN)
  ],
  deliverables: [
    ...CODE_DELIVERABLES,
    'A safe plan for the duplicate credit already in the ledger (a reviewed reversing entry, not a DELETE)'
  ],
  hints: [
    'Line up log-1 and log-2: why did attempt 1 time out even though our app applied the credit?',
    'The ledger already tracks processed event ids. Does the handler ever read them?',
    'Check `was_processed` before applying; acknowledge duplicates with 200; mark processed only after the entry is written.'
  ],
  checks: [
    test('visible: payment credited', 'tests.test_basic', 'test_payment_is_credited'),
    test('visible: refund debited', 'tests.test_basic', 'test_refund_is_debited'),
    test('a retried event is applied once (and still gets 200)', 'tests.hidden_checks', 'test_retry_is_applied_once', true),
    test('two real payments of the same amount both apply', 'tests.hidden_checks', 'test_distinct_events_with_same_amount_both_apply', true),
    test('a retried refund is applied once', 'tests.hidden_checks', 'test_duplicate_refund_is_applied_once', true),
    test('a failed write can be retried', 'tests.hidden_checks', 'test_failed_write_can_be_retried', true),
    test('existing ledger history is never deleted', 'tests.hidden_checks', 'test_existing_history_is_never_deleted', true),
    ...regressionChecks('billing.webhooks', C03_WEBHOOKS_BUGGY, ['billing', 'tests'])
  ],
  diagnosis: {
    question: 'What caused the second credit?',
    options: [
      'The customer paid twice',
      'The receipt email made the response slower than the provider’s 10 s timeout; the provider retried the same event and the handler applied it again because it never checks processed events',
      'The provider sent two different events for one payment',
      'The billing page double-renders the row'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'log-2', 'data-1'],
  decisions: ['fix', 'escalate'],
  lookFors: {
    diagnosis: ['Non-idempotent handler + retry after timeout; the slow receipt email is the trigger, not the root cause'],
    evidence: ['Same event id applied twice under two request ids (log-2); 11.6 s receipt vs 10 s timeout (log-1)', 'Duplicate rows share source_event (data-1)'],
    resolution: ['Dedupe on event id before applying; 200 for duplicates; mark after the write', 'Reverse the extra credit with a reviewed debit entry referencing evt_3Pq; never delete ledger rows', 'Follow-up: send the receipt asynchronously so the 2xx goes out fast'],
    verification: ['Regression test delivers the same event twice and asserts one credit', 'Checks the ledger for other duplicated source_event values'],
    communication: ['Customer: you were charged once; the duplicate credit is our error and will be reversed with a visible correcting entry; no second charge'],
    time: ['Logs first: the double “applied” line is the whole story']
  },
  solution: {
    summary:
      'Attempt 1 applied the credit, then spent 11.6 s on the receipt email, so the provider timed out at 10 s and retried evt_3Pq. `handle_event` never checks `ledger.was_processed`, so the retry credited again. Fix: return 200 `duplicate` when already processed, and mark processed only after the entry is written so a failed write can be retried. Correct the existing duplicate with a reviewed reversing debit; never delete ledger rows.',
    files: { 'billing/webhooks.py': strip(C03_WEBHOOKS_FIXED), 'tests/test_regression.py': strip(C03_REGRESSION_FIXED) },
    customerUpdate:
      'Thanks for checking with us. You paid INV-5521 once and will not be charged again. The second $250.00 credit was our system recording the same payment twice. We are adding a correcting entry today, so you will see the duplicate credit reversed on your billing page and a balance of $0.00. We have also fixed the cause so it cannot recur.',
    escalation:
      'Payment webhook handler is not idempotent. evt_3Pq (acct_77) applied twice: attempt 1 exceeded the 10 s timeout due to the synchronous receipt email. Fix shipped with regression test. Data: list source_event values with >1 credit; for each, a finance-approved reversing debit (no deletes). Follow-up: move receipts to a background job.'
  },
  repair: { lessonIds: ['ap-p06-reproduce-scope', 'ap-p06-diff-regression'], repIds: ['ap-p06-correlation-id'] },
  tags: ['codebase', 'idempotency', 'webhooks', 'payments']
}

// ═════════════════════════════════════════════════════════════════════════════
// C04 Timezone cutoff drops events
// ═════════════════════════════════════════════════════════════════════════════
const C04_MODELS = py`
from dataclasses import dataclass


@dataclass(frozen=True)
class Event:
    account_id: str
    kind: str
    ts: str  # ISO 8601 as sent by the SDK, e.g. '2026-11-30T23:30:00+09:00', '...Z', or no offset (= UTC)
`

const C04_DAILY_BUGGY = py`
from datetime import datetime, timezone


def parse_ts(ts):
    """SDK timestamps are ISO 8601, with an offset (+09:00, -05:00, Z) or without one (then UTC)."""
    return datetime.fromisoformat(ts)


def usage_day(ts):
    """The billing day an event belongs to, 'YYYY-MM-DD'. Billing days are UTC days."""
    return parse_ts(ts).date().isoformat()


def daily_counts(events, day):
    """{account_id: count} of events on one UTC billing day."""
    counts = {}
    for e in events:
        if usage_day(e.ts) == day:
            counts[e.account_id] = counts.get(e.account_id, 0) + 1
    return counts
`

const C04_DAILY_FIXED = py`
from datetime import datetime, timezone


def parse_ts(ts):
    """SDK timestamps are ISO 8601, with an offset (+09:00, -05:00, Z) or without one (then UTC)."""
    dt = datetime.fromisoformat(ts.replace('Z', '+00:00'))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def usage_day(ts):
    """The billing day an event belongs to, 'YYYY-MM-DD'. Billing days are UTC days."""
    return parse_ts(ts).date().isoformat()


def daily_counts(events, day):
    """{account_id: count} of events on one UTC billing day."""
    counts = {}
    for e in events:
        if usage_day(e.ts) == day:
            counts[e.account_id] = counts.get(e.account_id, 0) + 1
    return counts
`

const C04_REPORT = py`
from usage.daily import daily_counts
from usage.fixtures import EVENTS


def report(day):
    """The 'Daily usage' dashboard row for each account."""
    return [{'account': a, 'day': day, 'events': n} for a, n in sorted(daily_counts(EVENTS, day).items())]
`

const C04_FIXTURES = py`
from usage.models import Event

# acct_tokyo's servers stamp events in Japan time (+09:00). acct_ldn sends UTC with Z.
EVENTS = [
    Event('acct_tokyo', 'sync', '2026-11-30T10:00:00+09:00'),  # 01:00 UTC Nov 30
    Event('acct_tokyo', 'sync', '2026-11-30T20:00:00+09:00'),  # 11:00 UTC Nov 30
    Event('acct_tokyo', 'sync', '2026-12-01T07:30:00+09:00'),  # 22:30 UTC Nov 30
    Event('acct_tokyo', 'sync', '2026-12-01T08:45:00+09:00'),  # 23:45 UTC Nov 30
    Event('acct_tokyo', 'sync', '2026-12-01T09:00:00+09:00'),  # 00:00 UTC Dec 1
    Event('acct_ldn', 'sync', '2026-11-30T12:00:00Z'),
    Event('acct_ldn', 'sync', '2026-11-30T23:59:59Z'),
]
`

const C04_TEST_BASIC = py`
from usage.daily import daily_counts
from usage.models import Event


def test_utc_events():
    events = [Event('a', 'sync', '2026-11-30T12:00:00+00:00'), Event('a', 'sync', '2026-12-01T00:00:00+00:00')]
    assert daily_counts(events, '2026-11-30') == {'a': 1}


def test_naive_is_utc():
    assert daily_counts([Event('a', 'sync', '2026-11-30T08:00:00')], '2026-11-30') == {'a': 1}
`

const C04_HIDDEN = py`
from usage.daily import daily_counts, usage_day
from usage.models import Event
from usage.report import report


def test_positive_offset_late_utc_evening():
    # 08:45 on Dec 1 in Tokyo is 23:45 UTC on Nov 30
    assert usage_day('2026-12-01T08:45:00+09:00') == '2026-11-30'


def test_negative_offset_crosses_midnight():
    # 21:00 on Nov 30 in New York (-05:00) is 02:00 UTC on Dec 1
    assert usage_day('2026-11-30T21:00:00-05:00') == '2026-12-01'


def test_z_suffix_and_naive():
    assert usage_day('2026-11-30T23:59:59Z') == '2026-11-30'
    assert usage_day('2026-12-01T00:00:00Z') == '2026-12-01'
    assert usage_day('2026-11-30T23:59:59') == '2026-11-30'


def test_midnight_boundaries_with_offsets():
    assert usage_day('2026-12-01T09:00:00+09:00') == '2026-12-01'
    assert usage_day('2026-12-01T08:59:59+09:00') == '2026-11-30'
    assert usage_day('2026-12-01T00:59:59+01:00') == '2026-11-30'


def test_tokyo_report():
    rows = {r['account']: r['events'] for r in report('2026-11-30')}
    assert rows == {'acct_tokyo': 4, 'acct_ldn': 2}, rows


def test_counts_mixed_offsets():
    events = [Event('x', 'sync', '2026-11-30T19:30:00-05:00'), Event('x', 'sync', '2026-12-01T00:30:00-05:00')]
    assert daily_counts(events, '2026-12-01') == {'x': 2}
`

const C04_REGRESSION_FIXED = py`
from usage.daily import daily_counts
from usage.models import Event


def test_regression():
    # Edge: 08:45 Dec 1 in Tokyo is 23:45 UTC Nov 30, so it belongs to Nov 30. 09:00 Tokyo is exactly midnight UTC: Dec 1.
    events = [Event('acct_tokyo', 'sync', '2026-12-01T08:45:00+09:00'), Event('acct_tokyo', 'sync', '2026-12-01T09:00:00+09:00')]
    assert daily_counts(events, '2026-11-30') == {'acct_tokyo': 1}
    assert daily_counts(events, '2026-12-01') == {'acct_tokyo': 1}
`

const C04: AppliedCase = {
  id: 'c04-timezone-cutoff',
  code: 'C04',
  unitIds: ['p06', 'p07'],
  title: 'The sync jobs that vanished at midnight',
  kind: 'codebase',
  difficulty: 3,
  minutes: 30,
  customerReport:
    'Our usage dashboard (acct_tokyo) shows 2 sync jobs on Nov 30. Your docs say usage days are UTC days, and our job log shows 4 runs on Nov 30 UTC. The two missing ones are our late-evening UTC runs. We are billed on these numbers, so we need them right.',
  expectedBehavior: 'Every event is counted on its UTC day, whatever offset the SDK stamped it with.',
  docs: `### Usage days (synthetic)
- Billing and the daily usage dashboard use **UTC days**.
- SDKs send ISO 8601 timestamps with the server's local offset (e.g. \`+09:00\`), with \`Z\`, or with no offset (treated as UTC).`,
  evidence: [
    {
      id: 'log-1',
      label: 'Customer job log (UTC)',
      kind: 'log',
      text: `2026-11-30T01:00:00Z sync ok
2026-11-30T11:00:00Z sync ok
2026-11-30T22:30:00Z sync ok
2026-11-30T23:45:00Z sync ok
2026-12-01T00:00:00Z sync ok`
    },
    {
      id: 'data-1',
      label: 'Raw events as received',
      kind: 'data',
      text: `acct_tokyo sync 2026-11-30T10:00:00+09:00
acct_tokyo sync 2026-11-30T20:00:00+09:00
acct_tokyo sync 2026-12-01T07:30:00+09:00
acct_tokyo sync 2026-12-01T08:45:00+09:00
acct_tokyo sync 2026-12-01T09:00:00+09:00`
    },
    { id: 'resp-1', label: 'Dashboard rows for Nov 30', kind: 'response', text: '[{"account": "acct_ldn", "day": "2026-11-30", "events": 2}, {"account": "acct_tokyo", "day": "2026-11-30", "events": 2}]' }
  ],
  files: [
    ro('usage/models.py', C04_MODELS),
    edit('usage/daily.py', C04_DAILY_BUGGY),
    ro('usage/report.py', C04_REPORT),
    ro('usage/fixtures.py', C04_FIXTURES),
    ro('tests/test_basic.py', C04_TEST_BASIC),
    edit('tests/test_regression.py', REGRESSION_STARTER('from usage.daily import daily_counts\nfrom usage.models import Event')),
    hidden('tests/hidden_checks.py', C04_HIDDEN)
  ],
  deliverables: CODE_DELIVERABLES,
  hints: [
    'Convert each raw event in data-1 to UTC by hand. Which two land on Nov 30 UTC but have “12-01” in the text?',
    '`datetime.fromisoformat(...).date()` gives the date in the timestamp’s own offset, not in UTC.',
    'Convert to UTC with `.astimezone(timezone.utc)` before `.date()`; treat a missing offset as UTC; add an edge test at exactly midnight UTC.'
  ],
  checks: [
    test('visible: UTC events', 'tests.test_basic', 'test_utc_events'),
    test('visible: no offset means UTC', 'tests.test_basic', 'test_naive_is_utc'),
    test('+09:00 late UTC evening', 'tests.hidden_checks', 'test_positive_offset_late_utc_evening', true),
    test('-05:00 crosses UTC midnight', 'tests.hidden_checks', 'test_negative_offset_crosses_midnight', true),
    test('Z suffix and no offset', 'tests.hidden_checks', 'test_z_suffix_and_naive', true),
    test('midnight boundaries with offsets', 'tests.hidden_checks', 'test_midnight_boundaries_with_offsets', true),
    test('the Tokyo report shows 4', 'tests.hidden_checks', 'test_tokyo_report', true),
    test('mixed offsets', 'tests.hidden_checks', 'test_counts_mixed_offsets', true),
    ...regressionChecks('usage.daily', C04_DAILY_BUGGY, ['usage', 'tests'])
  ],
  diagnosis: {
    question: 'Why are two Nov 30 runs missing?',
    options: [
      'The SDK dropped the events',
      'The day is taken from the timestamp’s local date (+09:00), not its UTC date, so late-UTC events land on Dec 1',
      'The dashboard caches yesterday’s numbers',
      'The jobs ran twice and were deduplicated'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'data-1', 'resp-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Local date vs UTC date; only non-UTC offsets are affected, which is why the visible tests pass'],
    evidence: ['Converts 07:30+09:00 and 08:45+09:00 to 22:30Z and 23:45Z (data-1 vs log-1)'],
    resolution: ['Normalise to UTC at parse time; naive = UTC; no hard-coded offsets', 'Recompute affected days for accounts that send offsets'],
    verification: ['Edge tests at exactly 00:00:00 UTC and one second before, with positive and negative offsets'],
    communication: ['Tells the customer the 2 missing runs were counted on Dec 1 instead; totals over the month were not lost, but daily figures and any daily caps were wrong'],
    time: ['Convert two timestamps by hand before reading code']
  },
  solution: {
    summary:
      '`parse_ts` keeps the SDK’s offset and `usage_day` takes `.date()` in that offset. 2026-12-01T07:30+09:00 is 22:30 UTC on Nov 30 but was counted on Dec 1. Fix: parse (accepting Z), treat naive as UTC, convert with `.astimezone(timezone.utc)`, then take the date. Edge test at 08:45+09:00 and exactly 09:00+09:00.',
    files: { 'usage/daily.py': strip(C04_DAILY_FIXED), 'tests/test_regression.py': strip(C04_REGRESSION_FIXED) },
    customerUpdate:
      'You are right: you ran 4 sync jobs on Nov 30 (UTC). We were counting each event on the calendar date in your servers’ timezone instead of UTC, so your 22:30 and 23:45 UTC runs were counted on Dec 1. Nothing was lost, but the daily split was wrong. We have fixed it and are recalculating your daily usage; corrected figures will show on your dashboard and invoice.',
    escalation:
      'Usage day bucketing used the event’s local offset instead of UTC. Affects any account whose SDK sends non-UTC offsets. Fix + edge tests shipped. Need a backfill of daily_usage for affected accounts since the SDK change, and a check of any daily-cap alerts triggered on wrong days.'
  },
  repair: { lessonIds: ['ap-p06-diff-regression', 'ap-p04-time-scope'], repIds: ['ap-p06-regression-test'] },
  tags: ['codebase', 'timezones', 'edge-cases']
}

// ═════════════════════════════════════════════════════════════════════════════
// C05 Malformed response handling
// ═════════════════════════════════════════════════════════════════════════════
const C05_MODELS = py`
from dataclasses import dataclass
from typing import Optional


class MalformedResult(Exception):
    """The lab partner sent a payload that breaks the contract. It goes to the dead-letter queue for review."""


@dataclass(frozen=True)
class LabResult:
    id: str
    marker: str
    value: Optional[float]
    unit: Optional[str]
    status: str  # 'final' or 'pending'
`

const C05_PARSER_BUGGY = py`
from labs_client.models import LabResult, MalformedResult


def parse_result(payload):
    """One result object from GET /v1/results -> LabResult. Raises MalformedResult if it breaks the contract."""
    value = payload.get('value')
    if not value:
        return LabResult(payload['id'], payload['marker'], None, payload.get('unit'), 'pending')
    return LabResult(payload['id'], payload['marker'], float(value), payload.get('unit'), 'final')
`

const C05_PARSER_FIXED = py`
from labs_client.models import LabResult, MalformedResult


def parse_result(payload):
    """One result object from GET /v1/results -> LabResult. Raises MalformedResult if it breaks the contract."""
    for key in ('id', 'marker'):
        if key not in payload:
            raise MalformedResult(f'missing {key}')
    if 'value' not in payload:
        raise MalformedResult('missing value')  # absent is a contract break, not "pending"
    value = payload['value']
    if value is None:
        return LabResult(payload['id'], payload['marker'], None, payload.get('unit'), 'pending')
    # bool is a subclass of int in Python, so reject it explicitly
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise MalformedResult(f'value must be a number or null, got {type(value).__name__}')
    return LabResult(payload['id'], payload['marker'], float(value), payload.get('unit'), 'final')
`

const C05_SYNC = py`
from labs_client.models import MalformedResult
from labs_client.parser import parse_result


def sync_batch(payloads):
    """Parse a page of results. Good ones are stored; malformed ones go to the dead-letter list with a reason."""
    results, dead_letter = [], []
    for p in payloads:
        try:
            results.append(parse_result(p))
        except MalformedResult as exc:
            dead_letter.append({'id': p.get('id'), 'reason': str(exc)})
    return results, dead_letter
`

const C05_FIXTURES = py`
# Synthetic payloads captured from the partner sandbox on Nov 30 (no patient data: sample ids only).
PAGE_NOV30 = [
    {'id': 'smp_101', 'marker': 'vitamin_d', 'value': 31.5, 'unit': 'ng/mL'},
    {'id': 'smp_102', 'marker': 'vitamin_d', 'value': None, 'unit': 'ng/mL'},
    {'id': 'smp_103', 'marker': 'crp', 'value': 0, 'unit': 'mg/L'},
    {'id': 'smp_104', 'marker': 'ferritin', 'unit': 'ng/mL'},
    {'id': 'smp_105', 'marker': 'hba1c', 'value': '5.4', 'unit': '%'},
]
`

const C05_TEST_BASIC = py`
from labs_client.parser import parse_result


def test_final_value():
    r = parse_result({'id': 'smp_1', 'marker': 'vitamin_d', 'value': 31.5, 'unit': 'ng/mL'})
    assert r.status == 'final' and r.value == 31.5


def test_null_is_pending():
    r = parse_result({'id': 'smp_2', 'marker': 'vitamin_d', 'value': None, 'unit': 'ng/mL'})
    assert r.status == 'pending' and r.value is None
`

const C05_HIDDEN = py`
from labs_client.models import MalformedResult
from labs_client.parser import parse_result
from labs_client.sync import sync_batch
from labs_client.fixtures import PAGE_NOV30


def _raises(payload):
    try:
        parse_result(payload)
    except MalformedResult:
        return True
    return False


def test_zero_is_a_final_value():
    r = parse_result({'id': 'smp_3', 'marker': 'crp', 'value': 0, 'unit': 'mg/L'})
    assert r.status == 'final' and r.value == 0.0, r


def test_missing_value_is_malformed():
    assert _raises({'id': 'smp_4', 'marker': 'ferritin', 'unit': 'ng/mL'}), 'a missing value key was accepted'


def test_wrong_types_are_malformed():
    assert _raises({'id': 'smp_5', 'marker': 'hba1c', 'value': '5.4', 'unit': '%'}), 'a string value was accepted'
    assert _raises({'id': 'smp_6', 'marker': 'hba1c', 'value': True, 'unit': '%'}), 'a boolean value was accepted'
    assert _raises({'id': 'smp_7', 'marker': 'hba1c', 'value': [5.4], 'unit': '%'}), 'a list value was accepted'


def test_int_value_is_final_float():
    r = parse_result({'id': 'smp_8', 'marker': 'ldl', 'value': 7, 'unit': 'mmol/L'})
    assert r.status == 'final' and r.value == 7.0 and isinstance(r.value, float)


def test_missing_id_is_malformed_not_a_crash():
    assert _raises({'marker': 'crp', 'value': 1.0}), 'a missing id should be MalformedResult, not KeyError'


def test_batch_routes_bad_payloads():
    results, dead = sync_batch(PAGE_NOV30)
    assert [(r.id, r.status) for r in results] == [('smp_101', 'final'), ('smp_102', 'pending'), ('smp_103', 'final')], results
    assert [d['id'] for d in dead] == ['smp_104', 'smp_105'], dead
`

const C05_REGRESSION_FIXED = py`
from labs_client.models import MalformedResult
from labs_client.parser import parse_result


def test_regression():
    # smp_103: a real 0 reading must be final, not pending.
    assert parse_result({'id': 'smp_103', 'marker': 'crp', 'value': 0, 'unit': 'mg/L'}).status == 'final'
    # smp_104: no value key at all is a contract break.
    try:
        parse_result({'id': 'smp_104', 'marker': 'ferritin', 'unit': 'ng/mL'})
    except MalformedResult:
        pass
    else:
        raise AssertionError('missing value should raise MalformedResult')
`

const C05: AppliedCase = {
  id: 'c05-malformed-response',
  code: 'C05',
  unitIds: ['p06', 'p02'],
  title: 'Pending forever',
  kind: 'codebase',
  difficulty: 3,
  minutes: 30,
  customerReport:
    'Clinic operations here. Since the Nov 30 sync, some samples have shown "Pending" for two days, although the lab tells us results were sent. One of them is a CRP result the lab says was 0. Another came through as a final value even though the lab says their system sent it as text by mistake. We need to trust this screen.',
  expectedBehavior: '`value: null` means pending; a number (including 0) is final; a missing `value` key or a non-number value is malformed and goes to the dead-letter list for review.',
  docs: `### Results API contract (synthetic partner)
| \`value\` | Meaning |
|---|---|
| number (int or float, including 0) | final result |
| \`null\` | pending: the lab has not finished |
| key absent | **contract break**: send to dead-letter, alert the partner |
| any other type (string, bool, list) | **contract break** |`,
  evidence: [
    { id: 'data-1', label: 'Raw page from the partner sandbox, Nov 30', kind: 'response', text: `[{"id": "smp_101", "marker": "vitamin_d", "value": 31.5, "unit": "ng/mL"},
 {"id": "smp_102", "marker": "vitamin_d", "value": null, "unit": "ng/mL"},
 {"id": "smp_103", "marker": "crp", "value": 0, "unit": "mg/L"},
 {"id": "smp_104", "marker": "ferritin", "unit": "ng/mL"},
 {"id": "smp_105", "marker": "hba1c", "value": "5.4", "unit": "%"}]` },
    { id: 'log-1', label: 'Sync log', kind: 'log', text: 'sync page=1 parsed=5 final=2 pending=3 dead_letter=0' },
    { id: 'note-1', label: 'Partner status note', kind: 'note', text: 'Partner: a release on Nov 30 omitted the value key for some ferritin results and sent hba1c as strings. Fixed on their side Dec 1.' }
  ],
  files: [
    ro('labs_client/models.py', C05_MODELS),
    edit('labs_client/parser.py', C05_PARSER_BUGGY),
    ro('labs_client/sync.py', C05_SYNC),
    ro('labs_client/fixtures.py', C05_FIXTURES),
    ro('tests/test_basic.py', C05_TEST_BASIC),
    edit('tests/test_regression.py', REGRESSION_STARTER('from labs_client.models import MalformedResult\nfrom labs_client.parser import parse_result')),
    hidden('tests/hidden_checks.py', C05_HIDDEN)
  ],
  deliverables: CODE_DELIVERABLES,
  hints: [
    'log-1 says 2 final, 3 pending, 0 dead-letter. By the contract, what should those numbers be for data-1?',
    '`payload.get(\'value\')` cannot tell “absent” from “null”. And `not value` is true for 0.',
    'Check `\'value\' in payload` first, then `is None`, then the type (remember bool is an int in Python).'
  ],
  checks: [
    test('visible: a final value', 'tests.test_basic', 'test_final_value'),
    test('visible: null is pending', 'tests.test_basic', 'test_null_is_pending'),
    test('0 is a final value', 'tests.hidden_checks', 'test_zero_is_a_final_value', true),
    test('a missing value is malformed', 'tests.hidden_checks', 'test_missing_value_is_malformed', true),
    test('wrong types are malformed', 'tests.hidden_checks', 'test_wrong_types_are_malformed', true),
    test('an int becomes a float', 'tests.hidden_checks', 'test_int_value_is_final_float', true),
    test('a missing id is malformed, not a crash', 'tests.hidden_checks', 'test_missing_id_is_malformed_not_a_crash', true),
    test('the Nov 30 page is routed correctly', 'tests.hidden_checks', 'test_batch_routes_bad_payloads', true),
    ...regressionChecks('labs_client.parser', C05_PARSER_BUGGY, ['labs_client', 'tests'])
  ],
  diagnosis: {
    question: 'Why are results stuck as pending, and why did a text value pass?',
    options: [
      'The partner sends everything as null until the next day',
      'The parser treats any falsy or absent value as pending (so 0 and a missing key become pending) and float() silently converts strings',
      'The screen caches the first status it sees',
      'The sync job stopped after page 1'
    ],
    answer: 1
  },
  keyEvidence: ['data-1', 'log-1', 'note-1'],
  decisions: ['fix', 'escalate'],
  lookFors: {
    diagnosis: ['Three distinct states collapsed: missing key vs null vs 0; plus silent type coercion'],
    evidence: ['Expected counts for data-1 are final 2, pending 1, dead-letter 2 vs log-1', 'Partner note (note-1) confirms their side sent bad payloads'],
    resolution: ['Parser distinguishes absent, null, number, wrong type; rejects bool', 'Re-process Nov 30 samples; escalate the contract breaks to the partner with sample ids only'],
    verification: ['Tests for 0, null, missing, "5.4", True, int'],
    communication: ['Clinic told which samples were mis-shown and that smp_103 is final; no clinical interpretation, no patient data in the reply'],
    time: ['Compare the contract table with the parser line by line']
  },
  solution: {
    summary:
      '`parse_result` used `payload.get(\'value\')` and `if not value`, so a missing key and a real 0 both became “pending”, and `float("5.4")` quietly accepted a string. Fix: missing key → MalformedResult, None → pending, bool or non-number → MalformedResult, numbers (incl. 0) → final float; missing id/marker → MalformedResult so the batch does not crash.',
    files: { 'labs_client/parser.py': strip(C05_PARSER_FIXED), 'tests/test_regression.py': strip(C05_REGRESSION_FIXED) },
    customerUpdate:
      'Thank you for flagging this. Our importer was treating some results incorrectly: a result of exactly 0 (sample smp_103) was shown as pending, and two results the lab sent in the wrong format were not held for review. We have fixed the importer and re-processed the Nov 30 results. smp_103 now shows its final result; smp_104 and smp_105 are held while we confirm the correct values with the lab, and we will update you when they arrive.',
    escalation:
      'Partner contract breaks on Nov 30: smp_104 missing value key; smp_105 value sent as string. Our parser masked both (fixed, tests added). Ask partner to confirm the corrected payloads for those sample ids; re-sync after.'
  },
  repair: { lessonIds: ['ap-p06-traceback-pdb', 'ap-p06-diff-regression'], repIds: ['ap-p06-next-step'] },
  tags: ['codebase', 'validation', 'api-client', 'healthtech']
}

// ═════════════════════════════════════════════════════════════════════════════
// C06 Repository filter leaks the wrong tenant
// ═════════════════════════════════════════════════════════════════════════════
const C06_DB = py`
import sqlite3

SCHEMA = """
CREATE TABLE contacts (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL);
"""

SEED = [
    (1, 'Ana Diaz', 'ana.diaz@lumen.example'),
    (1, 'Ben Ode', 'ben@lumen.example'),
    (1, 'Dee Park', 'dee@lumen.example'),
    (2, 'Ana Brook', 'ana.brook@oakridge.example'),
    (2, 'Cy Lee', 'cy@oakridge.example'),
    (2, 'Ben Hale', 'bhale@oakridge.example'),
]


def connect(seed=True):
    conn = sqlite3.connect(':memory:')
    conn.executescript(SCHEMA)
    if seed:
        conn.executemany('INSERT INTO contacts (org_id, name, email) VALUES (?, ?, ?)', SEED)
    return conn
`

const C06_MODELS = py`
from dataclasses import dataclass


@dataclass(frozen=True)
class Contact:
    id: int
    org_id: int
    name: str
    email: str


@dataclass(frozen=True)
class User:
    id: int
    org_id: int
`

const C06_REPO_BUGGY = py`
from crm.models import Contact


class ContactRepository:
    def __init__(self, conn):
        self.conn = conn

    def list_for_org(self, org_id, search=None, limit=50):
        """Contacts of one org, optionally filtered by a search term on name or email."""
        sql = 'SELECT id, org_id, name, email FROM contacts WHERE org_id = ?'
        params = [org_id]
        if search:
            sql += ' AND name LIKE ? OR email LIKE ?'
            like = f'%{search}%'
            params += [like, like]
        sql += ' ORDER BY name, id LIMIT ?'
        params.append(limit)
        return [Contact(*row) for row in self.conn.execute(sql, params)]

    def get(self, org_id, contact_id):
        row = self.conn.execute(
            'SELECT id, org_id, name, email FROM contacts WHERE id = ? AND org_id = ?', (contact_id, org_id)
        ).fetchone()
        return Contact(*row) if row else None
`

const C06_REPO_FIXED = py`
from crm.models import Contact


class ContactRepository:
    def __init__(self, conn):
        self.conn = conn

    def list_for_org(self, org_id, search=None, limit=50):
        """Contacts of one org, optionally filtered by a search term on name or email."""
        sql = 'SELECT id, org_id, name, email FROM contacts WHERE org_id = ?'
        params = [org_id]
        if search:
            # Parentheses: AND binds tighter than OR, so without them the email match ignored org_id.
            sql += ' AND (name LIKE ? OR email LIKE ?)'
            like = f'%{search}%'
            params += [like, like]
        sql += ' ORDER BY name, id LIMIT ?'
        params.append(limit)
        return [Contact(*row) for row in self.conn.execute(sql, params)]

    def get(self, org_id, contact_id):
        row = self.conn.execute(
            'SELECT id, org_id, name, email FROM contacts WHERE id = ? AND org_id = ?', (contact_id, org_id)
        ).fetchone()
        return Contact(*row) if row else None
`

const C06_SERVICE = py`
from crm.repository import ContactRepository


class ContactService:
    def __init__(self, conn):
        self.repo = ContactRepository(conn)

    def search(self, user, q=None):
        """GET /v1/contacts?q=... : always scoped to the caller's org."""
        return self.repo.list_for_org(user.org_id, search=(q or '').strip() or None)

    def show(self, user, contact_id):
        return self.repo.get(user.org_id, contact_id)
`

const C06_TEST_BASIC = py`
from crm.db import connect
from crm.models import User
from crm.service import ContactService


def test_list_without_search_is_scoped():
    svc = ContactService(connect())
    names = [c.name for c in svc.search(User(10, 1))]
    assert names == ['Ana Diaz', 'Ben Ode', 'Dee Park'], names


def test_search_by_name():
    svc = ContactService(connect())
    assert [c.name for c in svc.search(User(10, 1), 'dee')] == ['Dee Park']


def test_show_other_org_is_none():
    svc = ContactService(connect())
    assert svc.show(User(10, 1), 4) is None
`

const C06_HIDDEN = py`
from crm.db import connect
from crm.models import User
from crm.service import ContactService


def test_search_matching_other_org_email_stays_in_org():
    svc = ContactService(connect())
    found = svc.search(User(10, 1), 'ana')
    assert all(c.org_id == 1 for c in found), [c.email for c in found]
    assert [c.name for c in found] == ['Ana Diaz'], [c.name for c in found]


def test_search_by_domain_is_isolated():
    svc = ContactService(connect())
    assert svc.search(User(10, 1), 'oakridge') == []
    assert len(svc.search(User(20, 2), 'oakridge')) == 3


def test_isolation_both_directions():
    svc = ContactService(connect())
    for org, term in ((1, 'ben'), (2, 'ben'), (2, 'lumen'), (1, 'example')):
        for c in svc.search(User(1, org), term):
            assert c.org_id == org, (org, term, c)


def test_search_still_matches_email():
    svc = ContactService(connect())
    assert [c.name for c in svc.search(User(20, 2), 'bhale')] == ['Ben Hale']
`

const C06_REGRESSION_FIXED = py`
from crm.db import connect
from crm.models import User
from crm.service import ContactService


def test_regression():
    # Org 1 searching "ana" must never see org 2's Ana Brook (her email also contains "ana").
    svc = ContactService(connect())
    found = svc.search(User(10, 1), 'ana')
    assert {c.org_id for c in found} == {1}, found
`

const C06_LEAKED = 'ana.brook@oakridge.example'

const C06: AppliedCase = {
  id: 'c06-tenant-leak',
  code: 'C06',
  unitIds: ['p06', 'p04'],
  title: 'Someone else’s contact in our search',
  kind: 'codebase',
  difficulty: 3,
  minutes: 30,
  customerReport:
    'Admin at Lumen Physio (org 1). I searched our contacts for "ana" and got two results: our Ana Diaz, and an "Ana Brook" with an email at another clinic’s domain. We have never had that contact. Searching "dee" looks fine. Is our contact list mixed with another customer’s?',
  expectedBehavior: 'Search returns only the caller’s org’s contacts whose name or email matches.',
  docs: `### Contacts API (synthetic)
\`GET /v1/contacts?q=term\` searches name and email within **your organisation only**. Tenancy is enforced in the repository layer by \`org_id\`.`,
  evidence: [
    {
      id: 'log-1',
      label: 'API log (redacted)',
      kind: 'log',
      text: `2026-12-01T09:14:02Z req=5be1 org=1 user=10 GET /v1/contacts?q=dee -> 200 (1 result)
2026-12-01T09:14:20Z req=5c07 org=1 user=10 GET /v1/contacts?q=ana -> 200 (2 results; result org_ids=[1, 2])`
    },
    { id: 'resp-1', label: 'Response for q=ana (internal view)', kind: 'response', text: `[{"id": 1, "org_id": 1, "name": "Ana Diaz", "email": "ana.diaz@lumen.example"},
 {"id": 4, "org_id": 2, "name": "Ana Brook", "email": "${C06_LEAKED}"}]` },
    { id: 'note-1', label: 'Recent change', kind: 'note', text: 'Nov 27: “search contacts by email as well as name” shipped.' }
  ],
  files: [
    ro('crm/db.py', C06_DB),
    ro('crm/models.py', C06_MODELS),
    edit('crm/repository.py', C06_REPO_BUGGY),
    ro('crm/service.py', C06_SERVICE),
    ro('tests/test_basic.py', C06_TEST_BASIC),
    edit('tests/test_regression.py', REGRESSION_STARTER('from crm.db import connect\nfrom crm.models import User\nfrom crm.service import ContactService')),
    hidden('tests/hidden_checks.py', C06_HIDDEN)
  ],
  deliverables: [...CODE_DELIVERABLES, 'An internal escalation: this is a cross-tenant data exposure'],
  hints: [
    '“dee” works and “ana” leaks. What does the leaked contact match on: name, or email?',
    'Write out the WHERE clause the repository builds with a search term. How does SQL group `a AND b OR c`?',
    'Wrap the two LIKEs in parentheses. Do not filter the results in Python instead: the query itself must be scoped.'
  ],
  checks: [
    test('visible: list is scoped', 'tests.test_basic', 'test_list_without_search_is_scoped'),
    test('visible: search by name', 'tests.test_basic', 'test_search_by_name'),
    test('search stays in the org when another org’s email matches', 'tests.hidden_checks', 'test_search_matching_other_org_email_stays_in_org', true),
    test('search by domain is isolated', 'tests.hidden_checks', 'test_search_by_domain_is_isolated', true),
    test('isolation in both directions', 'tests.hidden_checks', 'test_isolation_both_directions', true),
    test('email search still works', 'tests.hidden_checks', 'test_search_still_matches_email', true),
    ...regressionChecks('crm.repository', C06_REPO_BUGGY, ['crm', 'tests'])
  ],
  diagnosis: {
    question: 'Why does org 1 see org 2’s contact?',
    options: [
      'The user belongs to both orgs',
      'Operator precedence: `org_id = ? AND name LIKE ? OR email LIKE ?` is `(org AND name) OR email`, so any email match from any org is returned',
      'The service passes the wrong org_id',
      'The contact was imported into the wrong org'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'resp-1', 'note-1'],
  decisions: ['fix', 'escalate'],
  lookFors: {
    diagnosis: ['AND/OR precedence in the search clause; introduced with the Nov 27 email-search change'],
    evidence: ['log-1 shows result org_ids [1, 2]; the leaked row matched only on email (resp-1)'],
    resolution: ['Parenthesise the OR inside the org filter; no post-filtering in Python as the fix', 'Escalate as a data exposure: since Nov 27, any search could return other tenants’ contacts; security/privacy decide on notification'],
    verification: ['Isolation tests in both directions and a domain search', 'Audit query of logs for responses with foreign org_ids'],
    communication: ['Customer told plainly: a search bug since Nov 27 could show other organisations’ contacts; your data was not changed; fixed; we are reviewing access', 'Does not repeat the other clinic’s contact details'],
    time: ['Read the SQL string before anything else']
  },
  secrets: [C06_LEAKED],
  solution: {
    summary:
      'The search clause is built as `WHERE org_id = ? AND name LIKE ? OR email LIKE ?`. AND binds tighter than OR, so it means `(org AND name) OR email`: any contact in any org whose email matches is returned. Fix: `AND (name LIKE ? OR email LIKE ?)`. Add isolation tests in both directions and escalate as a cross-tenant exposure.',
    files: { 'crm/repository.py': strip(C06_REPO_FIXED), 'tests/test_regression.py': strip(C06_REGRESSION_FIXED) },
    customerUpdate:
      'Thank you for reporting this. Your contact list itself is not mixed with anyone else’s, and nothing in your data was changed. A bug in contact search, introduced on Nov 27, could return contacts from other organisations when the search term matched their email. We have fixed it and are reviewing which searches were affected. We take this seriously and will follow up with what we find.',
    escalation:
      'SECURITY: cross-tenant read in contact search since Nov 27 (email search change). Cause: AND/OR precedence in ContactRepository.list_for_org. Fixed with isolation tests. Needed: log audit for /v1/contacts responses containing foreign org_ids since Nov 27, list of affected orgs, privacy/legal decision on notification. Do not share contact details across tenants in tickets.'
  },
  repair: { lessonIds: ['ap-p06-diff-regression', 'ap-p04-time-scope'], repIds: ['ap-p06-read-traceback'] },
  tags: ['codebase', 'tenancy', 'sql', 'security']
}

// ═════════════════════════════════════════════════════════════════════════════
// C07 Stale cache / wrong invalidation
// ═════════════════════════════════════════════════════════════════════════════
const C07_CONFIG = py`
CURRENCIES = ('USD', 'EUR', 'GBP')
# Fixed synthetic FX rates (per 1 USD)
FX = {'USD': 1.0, 'EUR': 0.9, 'GBP': 0.8}
CACHE_TTL_SECONDS = 300
`

const C07_CACHE = py`
class TTLCache:
    """A tiny shared cache (stands in for Redis). Shared by every SKU: about 40k keys in production."""

    def __init__(self, clock):
        self.clock = clock  # callable returning seconds
        self._data = {}

    def get(self, key):
        item = self._data.get(key)
        if item is None:
            return None
        value, expires = item
        if self.clock() >= expires:
            del self._data[key]
            return None
        return value

    def set(self, key, value, ttl):
        self._data[key] = (value, self.clock() + ttl)

    def delete(self, key):
        """Returns True if a key was removed."""
        return self._data.pop(key, None) is not None

    def keys(self):
        return list(self._data)

    def clear(self):
        self._data.clear()
`

const C07_STORE = py`
from catalog import config


class PriceStore:
    """The prices table (USD cents). Counts reads so we can see cache misses."""

    def __init__(self, prices):
        self._usd = dict(prices)
        self.reads = 0

    def price_in(self, sku, currency):
        self.reads += 1
        return round(self._usd[sku] * config.FX[currency])

    def set_price(self, sku, usd_cents):
        self._usd[sku] = usd_cents
`

const C07_SERVICE_BUGGY = py`
from catalog import config


class PriceService:
    def __init__(self, store, cache):
        self.store = store
        self.cache = cache

    def _key(self, sku, currency):
        return f'price:{sku}:{currency}'

    def get_price(self, sku, currency='USD'):
        key = self._key(sku, currency)
        cached = self.cache.get(key)
        if cached is not None:
            return cached
        cents = self.store.price_in(sku, currency)
        self.cache.set(key, cents, config.CACHE_TTL_SECONDS)
        return cents

    def update_price(self, sku, usd_cents):
        self.store.set_price(sku, usd_cents)
        self.cache.delete(f'price:{sku}')  # drop the cached price
`

const C07_SERVICE_FIXED = py`
from catalog import config


class PriceService:
    def __init__(self, store, cache):
        self.store = store
        self.cache = cache

    def _key(self, sku, currency):
        return f'price:{sku}:{currency}'

    def get_price(self, sku, currency='USD'):
        key = self._key(sku, currency)
        cached = self.cache.get(key)
        if cached is not None:
            return cached
        cents = self.store.price_in(sku, currency)
        self.cache.set(key, cents, config.CACHE_TTL_SECONDS)
        return cents

    def update_price(self, sku, usd_cents):
        self.store.set_price(sku, usd_cents)
        # Drop exactly the keys get_price writes for this SKU: one per currency.
        for currency in config.CURRENCIES:
            self.cache.delete(self._key(sku, currency))
`

const C07_TEST_BASIC = py`
from catalog.cache import TTLCache
from catalog.store import PriceStore
from catalog.service import PriceService


class Clock:
    def __init__(self):
        self.t = 0

    def __call__(self):
        return self.t


def make():
    clock = Clock()
    store = PriceStore({'MUG-01': 2200, 'TEE-02': 1500})
    return clock, store, PriceService(store, TTLCache(clock))


def test_prices_in_currencies():
    _, _, svc = make()
    assert svc.get_price('MUG-01') == 2200
    assert svc.get_price('MUG-01', 'EUR') == 1980


def test_second_read_is_cached():
    _, store, svc = make()
    svc.get_price('MUG-01')
    svc.get_price('MUG-01')
    assert store.reads == 1
`

const C07_HIDDEN = py`
from catalog.cache import TTLCache
from catalog.store import PriceStore
from catalog.service import PriceService


class Clock:
    def __init__(self):
        self.t = 0

    def __call__(self):
        return self.t


def make():
    clock = Clock()
    store = PriceStore({'MUG-01': 2200, 'TEE-02': 1500})
    return clock, store, PriceService(store, TTLCache(clock))


def test_update_is_visible_immediately_in_every_currency():
    _, _, svc = make()
    for cur in ('USD', 'EUR', 'GBP'):
        svc.get_price('MUG-01', cur)
    svc.update_price('MUG-01', 2400)
    assert svc.get_price('MUG-01') == 2400
    assert svc.get_price('MUG-01', 'EUR') == 2160
    assert svc.get_price('MUG-01', 'GBP') == 1920


def test_cache_still_serves_repeat_reads():
    _, store, svc = make()
    svc.update_price('MUG-01', 2400)
    svc.get_price('MUG-01', 'EUR')
    before = store.reads
    for _ in range(5):
        svc.get_price('MUG-01', 'EUR')
    assert store.reads == before, 'the cache was bypassed'


def test_other_skus_stay_cached():
    _, store, svc = make()
    svc.get_price('TEE-02')
    svc.get_price('TEE-02', 'EUR')
    before = store.reads
    svc.update_price('MUG-01', 2400)
    svc.get_price('TEE-02')
    svc.get_price('TEE-02', 'EUR')
    assert store.reads == before, 'updating one SKU evicted others (the cache is shared by 40k SKUs)'


def test_ttl_still_expires():
    clock, store, svc = make()
    svc.get_price('MUG-01')
    clock.t = 301
    svc.get_price('MUG-01')
    assert store.reads == 2
`

const C07_REGRESSION_FIXED = py`
from catalog.cache import TTLCache
from catalog.store import PriceStore
from catalog.service import PriceService


def test_regression():
    # MUG-01 is cached in EUR, then repriced: the next EUR read must show the new price, not the cached one.
    store = PriceStore({'MUG-01': 2200})
    svc = PriceService(store, TTLCache(lambda: 0))
    assert svc.get_price('MUG-01', 'EUR') == 1980
    svc.update_price('MUG-01', 2400)
    assert svc.get_price('MUG-01', 'EUR') == 2160
    assert svc.get_price('MUG-01', 'USD') == 2400
`

const C07: AppliedCase = {
  id: 'c07-stale-cache',
  code: 'C07',
  unitIds: ['p06'],
  title: 'The old price for five minutes',
  kind: 'codebase',
  difficulty: 3,
  minutes: 30,
  customerReport:
    'We raised the price of MUG-01 from $22.00 to $24.00 at 10:02 using your dashboard. Until about 10:07, checkout kept charging $22.00 (and €19.80 in our EU store). We run flash sales where prices change on the minute, so five minutes of wrong prices is a real problem.',
  expectedBehavior: 'After a price update, the next read in every currency shows the new price. Unchanged SKUs stay cached.',
  docs: `### Pricing (synthetic)
- Prices are stored in USD cents and converted per currency on read. Reads are cached for 5 minutes.
- Updating a price must make the new price visible **immediately**.`,
  evidence: [
    {
      id: 'log-1',
      label: 'Pricing service log',
      kind: 'log',
      text: `10:02:14 update_price sku=MUG-01 usd_cents=2400
10:02:14 cache.delete key=price:MUG-01 -> not found
10:03:40 cache.get key=price:MUG-01:USD -> hit 2200
10:04:05 cache.get key=price:MUG-01:EUR -> hit 1980
10:07:02 cache.get key=price:MUG-01:USD -> miss (expired); store read 2400`
    },
    { id: 'cfg-1', label: 'Cache settings', kind: 'config', text: 'CACHE_TTL_SECONDS = 300' },
    { id: 'note-1', label: 'Change history', kind: 'note', text: 'Oct 20: multi-currency pricing added (cache key now includes currency).' }
  ],
  files: [
    ro('catalog/config.py', C07_CONFIG),
    ro('catalog/cache.py', C07_CACHE),
    ro('catalog/store.py', C07_STORE),
    edit('catalog/service.py', C07_SERVICE_BUGGY),
    ro('tests/test_basic.py', C07_TEST_BASIC),
    edit('tests/test_regression.py', REGRESSION_STARTER('from catalog.cache import TTLCache\nfrom catalog.store import PriceStore\nfrom catalog.service import PriceService')),
    hidden('tests/hidden_checks.py', C07_HIDDEN)
  ],
  deliverables: CODE_DELIVERABLES,
  hints: [
    'log-1: what key does the update delete, and what keys do the reads hit?',
    'Five minutes is the TTL (cfg-1): the stale value lives until it expires on its own.',
    'Delete the same keys that get_price writes, one per currency. Do not disable the cache or clear the whole cache.'
  ],
  checks: [
    test('visible: prices in currencies', 'tests.test_basic', 'test_prices_in_currencies'),
    test('visible: second read is cached', 'tests.test_basic', 'test_second_read_is_cached'),
    test('an update is visible immediately in every currency', 'tests.hidden_checks', 'test_update_is_visible_immediately_in_every_currency', true),
    test('the cache still serves repeat reads', 'tests.hidden_checks', 'test_cache_still_serves_repeat_reads', true),
    test('other SKUs stay cached', 'tests.hidden_checks', 'test_other_skus_stay_cached', true),
    test('TTL still expires', 'tests.hidden_checks', 'test_ttl_still_expires', true),
    ...regressionChecks('catalog.service', C07_SERVICE_BUGGY, ['catalog', 'tests'])
  ],
  diagnosis: {
    question: 'Why does the old price survive the update?',
    options: [
      'The dashboard saves the price five minutes late',
      'The update deletes `price:{sku}`, but reads are cached under `price:{sku}:{currency}`, so nothing is invalidated and the stale value lives until the TTL',
      'The FX rate is cached separately',
      'The TTL is too long; it should be 10 seconds'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'cfg-1', 'note-1'],
  decisions: ['fix'],
  lookFors: {
    diagnosis: ['Key mismatch after the Oct 20 multi-currency change; the delete reports “not found”'],
    evidence: ['log-1: delete of price:MUG-01 not found, then hits on price:MUG-01:USD/EUR until expiry at 10:07'],
    resolution: ['Invalidate each currency key for the SKU (or a shared helper that builds keys for both read and delete)', 'Not: shortening the TTL, disabling the cache, or clearing all 40k keys'],
    verification: ['Regression test: cached EUR read, update, next EUR read shows the new price', 'Repeat reads still hit the cache'],
    communication: ['Customer told the update itself worked, prices were stale for up to 5 minutes, fixed; offer to check orders charged at the old price in the window'],
    time: ['The log line “not found” is the clue; under 30 minutes']
  },
  solution: {
    summary:
      'Since multi-currency pricing, `get_price` caches under `price:{sku}:{currency}` but `update_price` still deletes `price:{sku}`, which never exists (log-1: not found). Stale prices lived until the 300 s TTL. Fix: delete `_key(sku, c)` for every currency in config. The cache and the other SKUs’ entries stay intact.',
    files: { 'catalog/service.py': strip(C07_SERVICE_FIXED), 'tests/test_regression.py': strip(C07_REGRESSION_FIXED) },
    customerUpdate:
      'Your price change was saved correctly at 10:02, but our checkout kept showing the previous price for up to five minutes because an old copy of it was not cleared. We have fixed this so updates show immediately in every currency. If you would like, we can list the MUG-01 orders charged $22.00/€19.80 between 10:02 and 10:07 so you can decide on any adjustments.',
    escalation:
      'Pricing cache invalidation broken since Oct 20: update_price deletes price:{sku}, reads use price:{sku}:{currency}. All repricings stale up to TTL (5 min). Fixed with regression test. Consider a list of orders placed within 5 min after any price change since Oct 20 for affected merchants.'
  },
  repair: { lessonIds: ['ap-p06-reproduce-scope', 'ap-p06-diff-regression'], repIds: ['ap-p06-correlation-id'] },
  tags: ['codebase', 'cache', 'invalidation']
}

// ═════════════════════════════════════════════════════════════════════════════
// C08 External dependency error swallowed
// ═════════════════════════════════════════════════════════════════════════════
const C08_TOKEN = 'gw_live_SYNTH_7d1e90b2'

const C08_CONFIG = py`
MAX_ATTEMPTS = 3
# Seconds to wait before attempt 2 and attempt 3 (no wait after the last attempt).
BACKOFF_SECONDS = (1, 4)
GATEWAY_URL = 'https://sms-gateway.invalid/v2/messages'
GATEWAY_TOKEN = 'TOKEN_PLACEHOLDER'  # synthetic; never log or paste it
`.replace('TOKEN_PLACEHOLDER', C08_TOKEN)

const C08_GATEWAY = py`
class GatewayError(Exception):
    pass


class TransientGatewayError(GatewayError):
    """Timeouts, 429 and 5xx from the SMS provider: worth retrying."""


class PermanentGatewayError(GatewayError):
    """4xx such as an invalid phone number: retrying will never help."""


class SmsGateway:
    """The real client calls the provider over HTTPS. Tests use fakes with the same send() signature."""

    def send(self, to, body):
        raise NotImplementedError('network calls are not available here')
`

const C08_SENDER_BUGGY = py`
import logging

from notify import config

log = logging.getLogger('notify.sender')


class DeliveryFailed(Exception):
    """A reminder could not be delivered after every allowed attempt."""


def send_reminder(gateway, to, body, sleep):
    """Send one appointment reminder.

    Returns {'status': 'sent', 'receipt': id} or {'status': 'rejected', 'reason': str} (provider refused it).
    Raises DeliveryFailed when the provider kept failing.
    """
    for attempt in range(config.MAX_ATTEMPTS):
        try:
            receipt = gateway.send(to, body)
            return {'status': 'sent', 'receipt': receipt['id']}
        except Exception as exc:
            log.warning('send failed (attempt %d): %s', attempt + 1, exc)
            sleep(config.BACKOFF_SECONDS[0])
    return {'status': 'sent', 'receipt': None}
`

const C08_SENDER_FIXED = py`
import logging

from notify import config
from notify.gateway import PermanentGatewayError, TransientGatewayError

log = logging.getLogger('notify.sender')


class DeliveryFailed(Exception):
    """A reminder could not be delivered after every allowed attempt."""


def send_reminder(gateway, to, body, sleep):
    """Send one appointment reminder.

    Returns {'status': 'sent', 'receipt': id} or {'status': 'rejected', 'reason': str} (provider refused it).
    Raises DeliveryFailed when the provider kept failing.
    """
    for attempt in range(config.MAX_ATTEMPTS):
        try:
            receipt = gateway.send(to, body)
        except PermanentGatewayError as exc:
            # Retrying cannot help: report it, do not retry.
            return {'status': 'rejected', 'reason': str(exc)}
        except TransientGatewayError as exc:
            log.warning('send failed (attempt %d of %d): %s', attempt + 1, config.MAX_ATTEMPTS, exc)
            if attempt + 1 == config.MAX_ATTEMPTS:
                raise DeliveryFailed(f'gave up after {config.MAX_ATTEMPTS} attempts') from exc
            sleep(config.BACKOFF_SECONDS[attempt])
            continue
        # Anything else (a bug, a malformed receipt) is not caught: it should fail loudly, not be retried.
        return {'status': 'sent', 'receipt': receipt['id']}
`

const C08_JOBS = py`
from notify.sender import DeliveryFailed, send_reminder


def run_reminder_job(job, gateway, sleep):
    """The job runner: marks each reminder job done, rejected or failed (failed jobs are alerted on and retried later)."""
    try:
        result = send_reminder(gateway, job['to'], job['body'], sleep)
    except DeliveryFailed as exc:
        job['state'] = 'failed'
        job['error'] = str(exc)
        return job
    job['state'] = 'done' if result['status'] == 'sent' else 'rejected'
    job['result'] = result
    return job
`

const C08_TEST_BASIC = py`
from notify.jobs import run_reminder_job


class OkGateway:
    def __init__(self):
        self.calls = 0

    def send(self, to, body):
        self.calls += 1
        return {'id': f'msg_{self.calls}'}


def test_sends_once():
    gw, slept = OkGateway(), []
    job = run_reminder_job({'to': '+15550100', 'body': 'Reminder: appointment tomorrow 9:00'}, gw, slept.append)
    assert job['state'] == 'done' and job['result']['receipt'] == 'msg_1'
    assert gw.calls == 1 and slept == []
`

const C08_HIDDEN = py`
from notify.gateway import PermanentGatewayError, TransientGatewayError
from notify.jobs import run_reminder_job
from notify.sender import DeliveryFailed, send_reminder


class ScriptedGateway:
    """Plays back outcomes: an exception instance is raised, a dict is returned as the receipt."""

    def __init__(self, *outcomes):
        self.outcomes = list(outcomes)
        self.calls = 0

    def send(self, to, body):
        self.calls += 1
        out = self.outcomes.pop(0)
        if isinstance(out, Exception):
            raise out
        return out


def test_transient_then_success():
    gw, slept = ScriptedGateway(TransientGatewayError('503'), TransientGatewayError('timeout'), {'id': 'msg_9'}), []
    r = send_reminder(gw, '+15550101', 'hi', slept.append)
    assert r == {'status': 'sent', 'receipt': 'msg_9'}, r
    assert gw.calls == 3 and slept == [1, 4], (gw.calls, slept)


def test_exhausted_retries_fail_loudly():
    gw, slept = ScriptedGateway(*[TransientGatewayError('503')] * 3), []
    try:
        send_reminder(gw, '+15550102', 'hi', slept.append)
    except DeliveryFailed as exc:
        assert isinstance(exc.__cause__, TransientGatewayError), 'chain the last provider error: raise ... from exc'
    else:
        raise AssertionError('three provider failures were reported as success')
    assert gw.calls == 3, gw.calls
    assert slept == [1, 4], f'sleeps {slept}: wait between attempts, not after the last one'


def test_job_marked_failed_when_provider_down():
    gw = ScriptedGateway(*[TransientGatewayError('503')] * 3)
    job = run_reminder_job({'to': '+15550103', 'body': 'hi'}, gw, lambda s: None)
    assert job['state'] == 'failed', job


def test_permanent_error_not_retried():
    gw, slept = ScriptedGateway(PermanentGatewayError('invalid number')), []
    r = send_reminder(gw, '+1555', 'hi', slept.append)
    assert r['status'] == 'rejected' and 'invalid number' in r['reason'], r
    assert gw.calls == 1 and slept == [], (gw.calls, slept)
    job = run_reminder_job({'to': '+1555', 'body': 'hi'}, ScriptedGateway(PermanentGatewayError('invalid number')), lambda s: None)
    assert job['state'] == 'rejected', job


def test_programming_errors_are_not_swallowed_or_retried():
    gw = ScriptedGateway({'no_id': True}, {'id': 'x'}, {'id': 'y'})
    try:
        send_reminder(gw, '+15550104', 'hi', lambda s: None)
    except DeliveryFailed:
        raise AssertionError('a malformed receipt is a bug, not a provider outage')
    except Exception:
        pass
    else:
        raise AssertionError('a malformed receipt was reported as sent')
    assert gw.calls == 1, f'retried a non-provider error {gw.calls} times'
`

const C08_REGRESSION_FIXED = py`
from notify.gateway import TransientGatewayError
from notify.sender import DeliveryFailed, send_reminder


class DownGateway:
    def send(self, to, body):
        raise TransientGatewayError('503 Service Unavailable')


def test_regression():
    # Nov 30: the provider returned 503 for every attempt, and the job was marked done.
    try:
        send_reminder(DownGateway(), '+15550100', 'Reminder', lambda s: None)
    except DeliveryFailed:
        return
    raise AssertionError('a provider outage was reported as sent')
`

const C08: AppliedCase = {
  id: 'c08-swallowed-dependency-error',
  code: 'C08',
  unitIds: ['p06'],
  title: 'Reminders “sent” during the outage',
  kind: 'codebase',
  difficulty: 4,
  minutes: 40,
  customerReport:
    'Riverside Dental here. On Nov 30 about a dozen patients told us they never got their appointment reminder text. Your dashboard says every reminder that day was "Sent". Did they go out or not? We need to know who to call.',
  expectedBehavior: 'Transient provider errors are retried with backoff up to the limit, then the job is marked failed (and alerted). Permanent errors are not retried and are reported as rejected. Unexpected errors are not swallowed.',
  docs: `### Reminder delivery (synthetic)
- Up to **3 attempts**; wait 1 s before attempt 2 and 4 s before attempt 3.
- Retry only transient provider errors (timeouts, 429, 5xx). Never retry a 4xx such as an invalid number.
- If every attempt fails the job must end **failed** so the on-call alert fires and the batch retry picks it up.`,
  evidence: [
    {
      id: 'log-1',
      label: 'Worker log, Nov 30 (job 88412)',
      kind: 'log',
      text: `08:00:01 WARNING notify.sender send failed (attempt 1): 503 Service Unavailable
08:00:02 WARNING notify.sender send failed (attempt 2): 503 Service Unavailable
08:00:03 WARNING notify.sender send failed (attempt 3): 503 Service Unavailable
08:00:04 INFO jobs job=88412 state=done receipt=None`
    },
    { id: 'log-2', label: 'Provider status page', kind: 'note', text: 'SMS provider incident: elevated 503s 07:55–08:40 UTC Nov 30. Resolved.' },
    { id: 'log-3', label: 'Another job the same morning', kind: 'log', text: '08:12:40 WARNING notify.sender send failed (attempt 1): 400 invalid number\n08:12:41 WARNING notify.sender send failed (attempt 2): 400 invalid number\n08:12:42 WARNING notify.sender send failed (attempt 3): 400 invalid number\n08:12:43 INFO jobs job=88530 state=done receipt=None' },
    { id: 'data-1', label: 'Jobs on Nov 30', kind: 'data', text: '412 reminder jobs state=done; 37 of them have receipt=None' }
  ],
  files: [
    ro('notify/config.py', C08_CONFIG),
    ro('notify/gateway.py', C08_GATEWAY),
    edit('notify/sender.py', C08_SENDER_BUGGY),
    ro('notify/jobs.py', C08_JOBS),
    ro('tests/test_basic.py', C08_TEST_BASIC),
    edit('tests/test_regression.py', REGRESSION_STARTER('from notify.gateway import TransientGatewayError\nfrom notify.sender import DeliveryFailed, send_reminder')),
    hidden('tests/hidden_checks.py', C08_HIDDEN)
  ],
  deliverables: [...CODE_DELIVERABLES, 'Which jobs need re-sending and how you found them (without exposing patient phone numbers)'],
  hints: [
    'log-1 ends “state=done receipt=None”. What does the sender return after the last failed attempt?',
    'log-3: an invalid number was retried three times. Which errors deserve a retry?',
    'Catch PermanentGatewayError (→ rejected, no retry) and TransientGatewayError (→ sleep BACKOFF_SECONDS[attempt], retry; on the last attempt raise DeliveryFailed from exc). Let anything else propagate.'
  ],
  checks: [
    test('visible: sends once', 'tests.test_basic', 'test_sends_once'),
    test('transient errors are retried with backoff', 'tests.hidden_checks', 'test_transient_then_success', true),
    test('exhausted retries fail loudly (chained)', 'tests.hidden_checks', 'test_exhausted_retries_fail_loudly', true),
    test('the job is marked failed during an outage', 'tests.hidden_checks', 'test_job_marked_failed_when_provider_down', true),
    test('a permanent error is not retried', 'tests.hidden_checks', 'test_permanent_error_not_retried', true),
    test('programming errors are not swallowed or retried', 'tests.hidden_checks', 'test_programming_errors_are_not_swallowed_or_retried', true),
    ...regressionChecks('notify.sender', C08_SENDER_BUGGY, ['notify', 'tests'])
  ],
  diagnosis: {
    question: 'Why does the dashboard say “Sent” for reminders that never arrived?',
    options: [
      'The provider delivered them late',
      'The sender catches every exception, retries even permanent errors, and after the last failure returns status “sent” with no receipt, so the job is marked done',
      'The patients’ phones blocked the messages',
      'The dashboard reads the wrong column'
    ],
    answer: 1
  },
  keyEvidence: ['log-1', 'log-2', 'data-1'],
  decisions: ['fix', 'workaround'],
  lookFors: {
    diagnosis: ['Swallowed failure (returns success after exhausting retries); retry boundary wrong (retries 4xx, sleeps after last attempt, constant backoff)'],
    evidence: ['log-1 three 503s then done/receipt=None; provider incident window (log-2); 37 jobs with receipt=None (data-1)', 'log-3 shows a permanent error retried'],
    resolution: ['Retry only transient errors, backoff per attempt, raise DeliveryFailed from the last error; permanent → rejected', 'Workaround for the customer: list of their jobs with receipt=None to re-send or call (shared securely, no numbers in the ticket)'],
    verification: ['Tests for success, transient-then-success, exhausted, permanent, malformed receipt'],
    communication: ['Customer: those reminders were not sent; our status was wrong; we will re-send / give the list; no promise beyond what is verified'],
    time: ['The last log line answers “did they go out”; then read the sender']
  },
  secrets: [C08_TOKEN],
  solution: {
    summary:
      '`send_reminder` catches every exception, sleeps a constant 1 s even after the last attempt, retries permanent 4xx errors, and after three failures returns `{"status": "sent", "receipt": None}`, so the job runner marks it done. Fix: permanent → rejected without retry; transient → sleep BACKOFF_SECONDS[attempt] and retry, raising DeliveryFailed from the last error; anything else propagates. The 37 Nov 30 jobs with receipt=None were never delivered.',
    files: { 'notify/sender.py': strip(C08_SENDER_FIXED), 'tests/test_regression.py': strip(C08_REGRESSION_FIXED) },
    customerUpdate:
      'Thank you for telling us. Some of your Nov 30 reminders were not delivered: our SMS provider had an outage that morning and our system wrongly marked those messages as sent. We have fixed that so failures are shown and retried properly. I am sending you, through your secure dashboard messages, the list of affected appointments so you can contact those patients; we can also re-send the reminders if they are still relevant.',
    escalation:
      'notify.sender swallows provider failures: after 3 attempts returns status=sent (receipt=None), retries permanent 4xx, sleeps after the final attempt. Nov 30 provider incident 07:55–08:40: 37 jobs marked done without delivery. Fixed with tests. Need: re-send/notify plan per affected clinic, alert on receipt=None until deployed. Do not include phone numbers or the gateway token in tickets.'
  },
  repair: { lessonIds: ['ap-p06-traceback-pdb', 'ap-p06-reproduce-scope'], repIds: ['ap-p06-next-step'] },
  tags: ['codebase', 'retries', 'error-handling', 'healthtech']
}

export const CASES_CODE: AppliedCase[] = [C01, C02, C03, C04, C05, C06, C07, C08]
