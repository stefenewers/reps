"""Reps live-debugging harness: runs a practice service (labs/*) inside Pyodide.

Pyodide has no threads, so FastAPI's TestClient cannot run. This file installs a thread-free stand-in for it (sync
endpoints run inline, the ASGI app runs on a small event loop with no I/O), then offers two calls to the worker:

  __lab_pytest(files_json, args_json)  -> json {code, out, tests: [{id, outcome, message}]}
  __lab_request(files_json, req_json)  -> json {status, headers, body, logs, ms} for each request sent

Files are a {path: text} map: the whole lab (app/, tests/, pytest.ini) as the learner currently has it.
"""
import asyncio
import contextlib
import hashlib
import io
import json
import logging
import os
import shutil
import sys
import time
import types

import anyio.to_thread
import httpx
import starlette.concurrency


async def _inline(func, *args, **kwargs):
    return func(*args)


async def _inline_pool(func, *args, **kwargs):
    return func(*args, **kwargs)


anyio.to_thread.run_sync = _inline
starlette.concurrency.run_in_threadpool = _inline_pool
import fastapi.dependencies.utils  # noqa: E402
import fastapi.routing  # noqa: E402

fastapi.routing.run_in_threadpool = _inline_pool
fastapi.dependencies.utils.run_in_threadpool = _inline_pool


class _NoSelector:
    def select(self, timeout=None):
        return []

    def close(self):
        pass


class _PlainLoop(asyncio.BaseEventLoop):
    """An event loop with no I/O: enough to drive an ASGI app in memory."""

    def __init__(self):
        super().__init__()
        self._selector = _NoSelector()

    def _process_events(self, event_list):
        pass

    def _write_to_self(self):
        pass


class _Loop:
    def __init__(self):
        self.loop = _PlainLoop()

    def run(self, coro):
        # Pyodide's own loop counts as running: step aside from it while this one runs.
        outer = asyncio.events._get_running_loop()
        asyncio.events._set_running_loop(None)
        try:
            return self.loop.run_until_complete(coro)
        finally:
            asyncio.events._set_running_loop(outer)


class _Transport(httpx.BaseTransport):
    def __init__(self, app, loop, raise_server_exceptions=True):
        self.inner = httpx.ASGITransport(app=app, raise_app_exceptions=raise_server_exceptions)
        self.loop = loop

    def handle_request(self, request):
        async def go():
            req = httpx.Request(request.method, request.url, headers=request.headers, content=request.read())
            resp = await self.inner.handle_async_request(req)
            return httpx.Response(resp.status_code, headers=resp.headers, content=await resp.aread(), request=request)

        return self.loop.run(go())


class TestClient(httpx.Client):
    """fastapi.testclient.TestClient, without threads."""

    __test__ = False

    def __init__(self, app, base_url="http://testserver", raise_server_exceptions=True, **kw):
        self._loop = _Loop()
        self.app = app
        self._lifespan = None
        super().__init__(transport=_Transport(app, self._loop, raise_server_exceptions), base_url=base_url, follow_redirects=True)

    def __enter__(self):
        self._lifespan = self.app.router.lifespan_context(self.app)
        self._loop.run(self._lifespan.__aenter__())
        return self

    def __exit__(self, *exc):
        if self._lifespan is not None:
            self._loop.run(self._lifespan.__aexit__(None, None, None))
            self._lifespan = None
        self.close()


_testclient = types.ModuleType("fastapi.testclient")
_testclient.TestClient = TestClient
sys.modules["fastapi.testclient"] = _testclient


def _write(root, files):
    shutil.rmtree(root, ignore_errors=True)
    for path, text in files.items():
        full = os.path.join(root, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w") as f:
            f.write(text)


def _forget_lab_modules():
    for name in list(sys.modules):
        if name == "app" or name.startswith("app.") or name == "conftest" or name.startswith("test_") or name.startswith("tests"):
            del sys.modules[name]


def _enter(root):
    _forget_lab_modules()
    os.chdir(root)
    while root in sys.path:
        sys.path.remove(root)
    sys.path.insert(0, root)


class _Collect:
    def __init__(self):
        self.tests = {}

    def pytest_runtest_logreport(self, report):
        t = self.tests.setdefault(report.nodeid, {"id": report.nodeid, "outcome": "passed", "message": ""})
        if report.failed:
            t["outcome"] = "failed" if report.when == "call" else "error"
            t["message"] = str(report.longreprtext)[-3000:]
        elif report.skipped and t["outcome"] == "passed":
            t["outcome"] = "skipped"

    def pytest_collectreport(self, report):
        if report.failed:
            self.tests[report.nodeid or "collection"] = {"id": report.nodeid or "collection", "outcome": "error", "message": str(report.longreprtext)[-3000:]}


def __lab_pytest(files_json, args_json):
    import pytest

    _server_stop()
    files = json.loads(files_json)
    root = "/lab/run"
    _write(root, files)
    _enter(root)
    collect = _Collect()
    out = io.StringIO()
    saved_env = dict(os.environ)
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        try:
            code = int(pytest.main(["-q", "-p", "no:cacheprovider", "-W", "ignore::pytest.PytestAssertRewriteWarning", *json.loads(args_json)], plugins=[collect]))
        except SystemExit as e:
            code = int(e.code or 0)
    os.environ.clear()
    os.environ.update(saved_env)
    logging.getLogger().handlers.clear()
    return json.dumps({"code": code, "out": out.getvalue()[-12000:], "tests": list(collect.tests.values())})


# The "server": one app instance kept between requests, like `uvicorn --reload`: a new one starts (and the demo data is
# rebuilt) when the files or the environment change, or when asked to restart.
_server = {"key": None, "client": None, "logs": None, "env": {}}


class _Logs(logging.Handler):
    def __init__(self):
        super().__init__(logging.INFO)
        self.lines = []
        self.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s", "%Y-%m-%d %H:%M:%S"))

    def emit(self, record):
        self.lines.append(self.format(record))


def _server_stop():
    c = _server["client"]
    _server.update(key=None, client=None)
    if c is not None:
        with contextlib.suppress(Exception):
            c.__exit__(None, None, None)
    if _server["logs"] is not None:
        logging.getLogger().removeHandler(_server["logs"])
        _server["logs"] = None
    # Put back the environment the server started with (a setting like PULSE_RATE_LIMIT must not leak into tests).
    for k, v in _server["env"].items():
        if v is None:
            os.environ.pop(k, None)
        else:
            os.environ[k] = v
    _server["env"] = {}


def __lab_request(files_json, req_json):
    req = json.loads(req_json)
    env = req.get("env") or {}
    key = hashlib.sha1((files_json + json.dumps(env, sort_keys=True)).encode()).hexdigest()
    restarted = False
    if req.get("restart") or _server["key"] != key or _server["client"] is None:
        _server_stop()
        root = "/lab/server"
        _write(root, json.loads(files_json))
        _enter(root)
        _server["env"] = {k: os.environ.get(k) for k in env}
        for k, v in env.items():
            os.environ[k] = str(v)
        logs = _Logs()
        logging.getLogger().addHandler(logs)
        logging.getLogger().setLevel(logging.INFO)
        _server["logs"] = logs
        from app.main import app

        client = TestClient(app, base_url="http://127.0.0.1:8000", raise_server_exceptions=False)
        client.__enter__()
        _server.update(key=key, client=client)
        restarted = True
    client = _server["client"]
    logs = _server["logs"]
    results = []
    for _ in range(max(1, min(int(req.get("repeat") or 1), 500))):
        before = len(logs.lines)
        t = time.perf_counter()
        body = req.get("body")
        printed = io.StringIO()
        with contextlib.redirect_stdout(printed):
            r = client.request(req.get("method", "GET"), req["path"], headers=req.get("headers") or {}, content=body.encode() if body else None)
        lines = [line for line in logs.lines[before:] if not line.split(" ", 4)[-1].startswith("HTTP Request:")]
        lines += [f"print: {line}" for line in printed.getvalue().splitlines()]
        results.append({"status": r.status_code, "headers": dict(r.headers), "body": r.text[-20000:], "logs": lines, "ms": round((time.perf_counter() - t) * 1000, 1)})
    return json.dumps({"restarted": restarted, "results": results})
