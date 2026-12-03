# Reps test harness.
#
# Shared by the in-browser Pyodide worker (public/python/worker.js) and the
# local content verifier (scripts/verify_driver.py), so a rep is graded by
# exactly the code that verified it.
#
# __reps_main(code, tests_json) -> JSON string:
#   { "stdout": str, "error": str|None, "errorLine": int|None,
#     "tests": [{ "name", "passed", "hidden", "call", "expected", "actual", "error", "stdout" }] }

import sys as _sys
import io as _io
import json as _json
import math as _math
import traceback as _traceback
from typing import List, Optional, Dict, Set, Tuple  # noqa: F401  (LeetCode-style signatures)


class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

    def __repr__(self):
        return f"ListNode({self.val})"


class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

    def __repr__(self):
        return f"TreeNode({self.val})"


def build_list(values):
    dummy = ListNode()
    cur = dummy
    for v in values:
        cur.next = ListNode(v)
        cur = cur.next
    return dummy.next


def list_to_array(node):
    out = []
    while node is not None:
        out.append(node.val)
        node = node.next
        if len(out) > 10000:
            raise RuntimeError("linked list looks like it has a cycle")
    return out


def build_tree(values):
    """Level-order list (None for gaps) -> TreeNode, LeetCode style."""
    if not values or values[0] is None:
        return None
    root = TreeNode(values[0])
    queue = [root]
    i = 1
    head = 0
    while head < len(queue) and i < len(values):
        node = queue[head]
        head += 1
        if i < len(values) and values[i] is not None:
            node.left = TreeNode(values[i])
            queue.append(node.left)
        i += 1
        if i < len(values) and values[i] is not None:
            node.right = TreeNode(values[i])
            queue.append(node.right)
        i += 1
    return root


def tree_to_array(root):
    """TreeNode -> level-order list with None gaps, trailing Nones trimmed."""
    if root is None:
        return []
    out = []
    queue = [root]
    head = 0
    while head < len(queue):
        node = queue[head]
        head += 1
        if node is None:
            out.append(None)
            continue
        out.append(node.val)
        queue.append(node.left)
        queue.append(node.right)
        if len(out) > 10000:
            raise RuntimeError("tree too large or has a cycle")
    while out and out[-1] is None:
        out.pop()
    return out


# ---------------------------------------------------------------------------
# Graded SQL (data/exercises/course/sql.ts): the learner's QUERY runs against an in-memory SQLite database built from
# a named dataset; the expected rows come from running the reference query on the same data. Floats round to 2 places.
SQL_DATASETS = {
    "shop": """
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, signup_date TEXT, country TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER, amount REAL, status TEXT, created_at TEXT);
CREATE TABLE events (user_id INTEGER, event TEXT, ts TEXT);
CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, dept TEXT, salary INTEGER, manager_id INTEGER);
INSERT INTO users VALUES (1,'Ada','2026-01-03','US'),(2,'Ben','2026-01-10','UK'),(3,'Cy','2026-01-15','US'),
  (4,'Dee','2026-02-01','IN'),(5,'Eve','2026-02-07',NULL),(6,'Fay','2026-02-20','US');
INSERT INTO orders VALUES (101,1,30.0,'paid','2026-01-05'),(102,1,20.0,'paid','2026-02-02'),(103,2,15.5,'refunded','2026-01-12'),
  (104,3,50.0,'paid','2026-01-20'),(105,3,50.0,'paid','2026-01-20'),(106,4,NULL,'pending','2026-02-03'),
  (107,1,45.0,'paid','2026-03-01'),(108,6,12.0,'paid','2026-02-21'),(109,2,22.0,'paid','2026-03-04'),(110,9,5.0,'paid','2026-03-05');
INSERT INTO events VALUES (1,'visit','2026-01-03'),(1,'signup','2026-01-03'),(1,'cart','2026-01-04'),(1,'purchase','2026-01-05'),
  (2,'visit','2026-01-09'),(2,'signup','2026-01-10'),(2,'cart','2026-01-12'),(2,'purchase','2026-01-12'),
  (3,'visit','2026-01-15'),(3,'signup','2026-01-15'),(3,'purchase','2026-01-20'),
  (4,'visit','2026-02-01'),(4,'signup','2026-02-01'),(4,'cart','2026-02-03'),
  (5,'visit','2026-02-07'),(5,'signup','2026-02-07'),(6,'visit','2026-02-19'),(6,'signup','2026-02-20'),(6,'cart','2026-02-21'),
  (6,'purchase','2026-02-21'),(7,'visit','2026-02-22'),(1,'visit','2026-02-02'),(1,'visit','2026-03-01'),(2,'visit','2026-03-04'),
  (3,'visit','2026-02-16'),(6,'visit','2026-03-20');
INSERT INTO employees VALUES (1,'Ana','Eng',150,NULL),(2,'Bo','Eng',120,1),(3,'Cal','Eng',120,1),(4,'Dia','Sales',90,1),
  (5,'Eli','Sales',95,4),(6,'Flo','Sales',95,4),(7,'Gus','Ops',70,NULL);
""",
    "shop_hidden": """
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, signup_date TEXT, country TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER, amount REAL, status TEXT, created_at TEXT);
CREATE TABLE events (user_id INTEGER, event TEXT, ts TEXT);
CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, dept TEXT, salary INTEGER, manager_id INTEGER);
INSERT INTO users VALUES (1,'Kim','2026-01-01','US'),(2,'Lou','2026-01-01','US'),(3,'Max','2026-01-31','BR'),
  (4,'Ned','2026-02-01',NULL),(5,'Oz','2026-02-28','BR'),(6,'Pia','2026-03-01','US'),(7,'Quin','2026-03-02','UK');
INSERT INTO orders VALUES (1,1,10.0,'paid','2026-01-02'),(2,1,10.0,'paid','2026-01-02'),(3,1,99.99,'paid','2026-02-15'),
  (4,2,40.0,'refunded','2026-01-05'),(5,2,40.0,'paid','2026-01-06'),(6,3,NULL,'paid','2026-02-01'),(7,3,25.5,'paid','2026-03-03'),
  (8,5,60.0,'pending','2026-03-01'),(9,5,60.0,'paid','2026-03-02'),(10,6,15.0,'paid','2026-03-02'),(11,8,7.0,'paid','2026-03-03'),
  (12,6,15.0,'paid','2026-04-01');
INSERT INTO events VALUES (1,'visit','2026-01-01'),(1,'signup','2026-01-01'),(1,'cart','2026-01-02'),(1,'purchase','2026-01-02'),
  (2,'visit','2026-01-01'),(2,'signup','2026-01-01'),(2,'cart','2026-01-05'),(2,'cart','2026-01-06'),(2,'purchase','2026-01-06'),
  (3,'visit','2026-01-30'),(3,'signup','2026-01-31'),(3,'purchase','2026-02-01'),(4,'visit','2026-02-01'),(4,'signup','2026-02-01'),(4,'cart','2026-02-02'),
  (5,'visit','2026-02-28'),(5,'signup','2026-02-28'),(5,'cart','2026-03-01'),(5,'purchase','2026-03-02'),(6,'visit','2026-03-01'),
  (6,'signup','2026-03-01'),(6,'cart','2026-03-02'),(6,'purchase','2026-03-02'),(7,'signup','2026-03-02'),(8,'visit','2026-03-03'),
  (1,'visit','2026-02-15'),(2,'visit','2026-02-10'),(3,'visit','2026-03-03'),(1,'visit','2026-03-10'),(5,'visit','2026-03-30');
INSERT INTO employees VALUES (1,'Rae','Eng',200,NULL),(2,'Sol','Eng',180,1),(3,'Tia','Eng',180,1),(4,'Uma','Eng',150,2),
  (5,'Vic','Sales',100,NULL),(6,'Wes','Sales',100,5),(7,'Xan','Sales',110,5),(8,'Yul','Ops',90,1),(9,'Zed','Ops',NULL,8);
""",
}


def run_sql(query, dataset):
    import sqlite3

    q = (query or "").strip().rstrip(";").strip()
    if not any(line.strip() and not line.strip().startswith("--") for line in q.splitlines()):
        raise ValueError("QUERY is empty: write your SELECT between the triple quotes")
    con = sqlite3.connect(":memory:")
    con.executescript(_CASE_DATASETS.get(dataset) or SQL_DATASETS[dataset])
    rows = con.execute(q).fetchall()
    return [tuple(round(v, 2) if isinstance(v, float) else v for v in r) for r in rows]


# ---------------------------------------------------------------------------
# Applied cases (data/applied): a case's files are mounted as importable in-memory modules (no filesystem, no network),
# so a multi-file codebase, a mock API server (`_server.py` with handle(request)) and SQL datasets run through the same
# harness in the browser and in the local verifier. Every mount replaces the previous one (no state leaks across runs).
import importlib.abc as _abc
import importlib.util as _iutil

_CASE_FILES = {}
_CASE_DATASETS = {}
_CASE_MODULES = set()


def _module_name(path):
    p = path.strip().lstrip("./")
    if not p.endswith(".py") or ".." in p.split("/"):
        return None
    return p[:-3].replace("/", ".")


class _CaseFinder(_abc.MetaPathFinder, _abc.Loader):
    def find_spec(self, name, path=None, target=None):
        if name in _CASE_FILES:
            return _iutil.spec_from_loader(name, self, is_package=False)
        prefix = name + "."
        if any(m.startswith(prefix) for m in _CASE_FILES):
            spec = _iutil.spec_from_loader(name, self, is_package=True)
            return spec
        return None

    def create_module(self, spec):
        return None

    def exec_module(self, module):
        src = _CASE_FILES.get(module.__name__)
        if src is None:
            module.__path__ = []
            return
        exec(compile(src, module.__name__.replace(".", "/") + ".py", "exec"), module.__dict__)


_FINDER = _CaseFinder()


def case_mount(files, datasets=None):
    """files: {relative path: source}. Unmounts the previous case first."""
    for name in list(_CASE_MODULES):
        _sys.modules.pop(name, None)
    _CASE_MODULES.clear()
    _CASE_FILES.clear()
    _CASE_DATASETS.clear()
    for path, src in (files or {}).items():
        name = _module_name(path)
        if name:
            _CASE_FILES[name] = src
            parts = name.split(".")
            for i in range(1, len(parts) + 1):
                _CASE_MODULES.add(".".join(parts[:i]))
    for name in ("http_client", "_server"):
        _CASE_MODULES.add(name)
        _sys.modules.pop(name, None)
    _CASE_DATASETS.update(datasets or {})
    if _FINDER not in _sys.meta_path:
        _sys.meta_path.insert(0, _FINDER)
    _HTTP_LOG.clear()


def case_test(module, fn):
    """Run one test function from a mounted module: 'PASS', or the assertion/exception propagates."""
    mod = __import__(module, fromlist=["_"])
    getattr(mod, fn)()
    return "PASS"


_HTTP_LOG = []


class _Response:
    def __init__(self, status, headers, body):
        self.status_code = status
        self.headers = dict(headers or {})
        self.text = body if isinstance(body, str) else _json.dumps(body)
        self.ok = 200 <= status < 300

    def json(self):
        return _json.loads(self.text)

    def __repr__(self):
        return f"<Response [{self.status_code}]>"


def api_send(request):
    """One request to the mounted case server (`_server.handle`). request: {method, path, query, headers, body}.
    Returns {status, headers, body (text)}; nothing leaves the browser."""
    import _server

    req = {
        "method": str(request.get("method") or "GET").upper(),
        "path": str(request.get("path") or "/"),
        "query": {str(k): str(v) for k, v in (request.get("query") or {}).items()},
        "headers": {str(k).lower(): str(v) for k, v in (request.get("headers") or {}).items()},
        "body": request.get("body") if request.get("body") not in (None, "") else None,
    }
    out = _server.handle(req)
    status, headers, body = out[0], (out[1] if len(out) > 1 else {}), (out[2] if len(out) > 2 else "")
    if not isinstance(body, str):
        body = _json.dumps(body, indent=2)
    _HTTP_LOG.append({"request": req, "status": status})
    return {"status": int(status), "headers": {str(k): str(v) for k, v in (headers or {}).items()}, "body": body}


class _HttpClientModule:
    """`import http_client` inside a case: a requests-like client bound to the case's mock server. sleep() is simulated."""

    LOG = _HTTP_LOG
    SLEPT = []

    @staticmethod
    def request(method, path, params=None, headers=None, json=None, data=None, timeout=None):
        body = _json.dumps(json) if json is not None else data
        headers = dict(headers or {})
        if json is not None and not any(k.lower() == "content-type" for k in headers):
            headers["Content-Type"] = "application/json"  # as requests/httpx do
        r = api_send({"method": method, "path": path, "query": params or {}, "headers": headers, "body": body})
        return _Response(r["status"], r["headers"], r["body"])

    @classmethod
    def get(cls, path, **kw):
        return cls.request("GET", path, **kw)

    @classmethod
    def post(cls, path, **kw):
        return cls.request("POST", path, **kw)

    @classmethod
    def sleep(cls, seconds):
        cls.SLEPT.append(seconds)


def _install_http_client():
    import types

    mod = types.ModuleType("http_client")
    for k in ("request", "get", "post", "sleep"):
        setattr(mod, k, getattr(_HttpClientModule, k))
    mod.LOG = _HTTP_LOG
    mod.SLEPT = _HttpClientModule.SLEPT
    _HttpClientModule.SLEPT.clear()
    mod.Response = _Response
    _sys.modules["http_client"] = mod
    return mod


def case_run(files, datasets=None):
    """Mount and install the http client (the prelude every case run starts with)."""
    case_mount(files, datasets)
    _install_http_client()


_HELPERS = {
    "run_sql": run_sql,
    "case_run": case_run,
    "case_test": case_test,
    "api_send": api_send,
    "ListNode": ListNode,
    "TreeNode": TreeNode,
    "build_list": build_list,
    "list_to_array": list_to_array,
    "build_tree": build_tree,
    "tree_to_array": tree_to_array,
    "List": List,
    "Optional": Optional,
    "Dict": Dict,
    "Set": Set,
    "Tuple": Tuple,
}

_MAX_OUT = 20000


def _normalize_stdout(text):
    lines = [line.rstrip() for line in str(text).replace("\r\n", "\n").split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines)


def _short_repr(value):
    r = repr(value)
    return r if len(r) <= 600 else r[:600] + "…"


def _format_error(exc, origin="<your code>"):
    """One readable line plus the user's line number, no harness frames."""
    if isinstance(exc, SyntaxError) and exc.filename in ("<your code>", "<test>"):
        line = exc.lineno
        text = (exc.text or "").rstrip("\n")
        msg = f"SyntaxError: {exc.msg}"
        if line:
            msg = f"Line {line}: {msg}"
            if text.strip():
                msg += f"\n    {text.strip()}"
        return msg, line
    line = None
    for frame in _traceback.extract_tb(exc.__traceback__):
        if frame.filename == "<your code>":
            line = frame.lineno
    name = type(exc).__name__
    detail = str(exc)
    msg = f"{name}: {detail}" if detail else name
    if isinstance(exc, KeyError):
        msg = f"KeyError: {detail} (that key is not in the dict)"
    if isinstance(exc, RecursionError):
        msg = "RecursionError: maximum recursion depth exceeded (missing or unreachable base case?)"
    if line:
        msg = f"Line {line}: {msg}"
    return msg, line


def _equal(actual, expected, mode):
    if mode == "float":
        try:
            return _math.isclose(actual, expected, rel_tol=1e-6, abs_tol=1e-9)
        except TypeError:
            return False
    if mode == "unordered":
        try:
            return sorted(actual, key=repr) == sorted(expected, key=repr)
        except TypeError:
            return False
    if mode == "sorted-inner":
        try:
            a = sorted((sorted(x) for x in actual), key=repr)
            b = sorted((sorted(x) for x in expected), key=repr)
            return a == b
        except TypeError:
            return False
    # exact: a bool must come back as a bool, so `return 1` is not `True`
    if isinstance(expected, bool) or isinstance(actual, bool):
        return type(actual) is type(expected) and actual == expected
    return actual == expected


class _Capture:
    def __init__(self):
        self.buf = _io.StringIO()
        self.old = None

    def __enter__(self):
        self.old = _sys.stdout
        _sys.stdout = self.buf
        return self

    def __exit__(self, *exc):
        _sys.stdout = self.old
        return False

    def text(self):
        return self.buf.getvalue()[:_MAX_OUT]


def __reps_main(code, tests_json):
    tests = _json.loads(tests_json) if tests_json else []
    ns = {"__name__": "__main__"}
    ns.update(_HELPERS)
    result = {"stdout": "", "error": None, "errorLine": None, "tests": []}

    cap = _Capture()
    with cap:
        try:
            compiled = compile(code, "<your code>", "exec")
            exec(compiled, ns)
        except BaseException as exc:  # noqa: BLE001  (user code may raise anything)
            result["error"], result["errorLine"] = _format_error(exc)
    result["stdout"] = cap.text()

    for i, t in enumerate(tests):
        name = t.get("name") or (t.get("call") or ("output" if "stdout" in t else f"check {i + 1}"))
        entry = {
            "name": name,
            "hidden": bool(t.get("hidden")),
            "passed": False,
            "call": t.get("call"),
            "expected": None,
            "actual": None,
            "error": None,
            "stdout": "",
        }
        if result["error"] is not None:
            entry["error"] = "Not run: your code raised an error before the tests."
            result["tests"].append(entry)
            continue

        if "stdout" in t and t.get("call") is None:
            want = _normalize_stdout(t["stdout"])
            got = _normalize_stdout(result["stdout"])
            entry["expected"] = want
            entry["actual"] = got
            entry["passed"] = want == got
            result["tests"].append(entry)
            continue

        tcap = _Capture()
        with tcap:
            try:
                if t.get("check"):
                    exec(compile(t["check"], "<test>", "exec"), ns)
                    entry["passed"] = True
                else:
                    expected = eval(compile(t["expected"], "<test>", "eval"), ns)
                    entry["expected"] = _short_repr(expected)
                    actual = eval(compile(t["call"], "<test>", "eval"), ns)
                    entry["actual"] = _short_repr(actual)
                    entry["passed"] = bool(_equal(actual, expected, t.get("compare", "exact")))
            except AssertionError as exc:
                entry["error"] = f"Assertion failed{': ' + str(exc) if str(exc) else ''}"
            except BaseException as exc:  # noqa: BLE001
                entry["error"], _ = _format_error(exc)
        entry["stdout"] = tcap.text()
        result["tests"].append(entry)

    return _json.dumps(result)
