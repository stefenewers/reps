"""Live debugging practice for this lab (the same tool in every lab under labs/; settings in .reps/lab.json).

    python reps.py list              the bugs, easiest first
    python reps.py start 03          plant bug 03 (or L03, D03 in the other labs), start the clock, print the ticket and logs
    python reps.py ticket            print the current ticket again
    python reps.py check             score your fix: the ticket's hidden checks, the existing suite, and your regression test
    python reps.py reset             put the code back the way it was before `start` (asks first)

Work exactly as in an interview: reproduce first (server + curl), read only the code you need, say each hypothesis out
loud, make the smallest fix, add a test that fails without it, then write the customer update in Reps.
`check` prints a result code: paste it into the session in Reps. Nothing here talks to the network.
"""
import json
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

LAB = Path(__file__).resolve().parent
BUGS = LAB / ".reps" / "bugs"
TMP = LAB / ".reps" / "tmp"
SESSION = LAB / ".reps" / "session.json"
SNAPSHOT = TMP / "before"
HIDDEN_NAME = "test_zz_reps_hidden.py"
# Per-lab settings: the database file to remove before a session, how to run the server, and the demo keys.
CONFIG = json.loads((LAB / ".reps" / "lab.json").read_text())


def fnv(text: str) -> str:
    """FNV-1a, 32-bit, as 8 hex digits. Reps computes the same thing to catch a mistyped result code."""
    h = 0x811C9DC5
    for byte in text.encode():
        h = ((h ^ byte) * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def load(bug_id: str) -> dict:
    path = BUGS / bug_id / "bug.json"
    if not path.exists():
        sys.exit(f"No bug {bug_id!r}. Run: python reps.py list")
    return json.loads(path.read_text())


def session() -> dict | None:
    return json.loads(SESSION.read_text()) if SESSION.exists() else None


def pytest(args: list[str], cwd: Path) -> tuple[int, str]:
    r = subprocess.run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", *args], cwd=cwd, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def apply_patch(root: Path, bug: dict) -> None:
    for p in bug["patch"]:
        f = root / p["file"]
        text = f.read_text()
        if text.count(p["find"]) != 1:
            sys.exit(f"Could not plant the bug in {p['file']}: the code is not in its original state. Run `python reps.py reset` or `git checkout -- app tests`.")
        f.write_text(text.replace(p["find"], p["replace"]))


def print_ticket(bug: dict) -> None:
    print(f"\n=== Bug {bug['id']}: {bug['title']} ===\n")
    print(bug["ticket"])
    print("\n--- Server logs around the report ---\n")
    print(bug["logs"])
    print("\n--- Reproduce ---\n")
    print(f"Terminal 1:  {CONFIG['serve']}      (demo data rebuilds on every start)")
    print(f"Terminal 2:  {bug['repro']}")
    print("\nOpen the same bug in Reps (Interview > Live debugging) for the clock, the interviewer and the write-up.\n")


def cmd_list() -> None:
    for d in sorted(BUGS.iterdir()):
        b = json.loads((d / "bug.json").read_text())
        print(f"  {b['id']}  level {b['level']}  {b['title']}")
    s = session()
    if s:
        print(f"\nIn progress: bug {s['bug']} (started {time.strftime('%H:%M', time.localtime(s['started']))}).")


def cmd_start(bug_id: str) -> None:
    if session():
        sys.exit(f"Bug {session()['bug']} is still in progress. Finish with `python reps.py check`, then `python reps.py reset`.")
    bug = load(bug_id.upper() if not bug_id.isdigit() else bug_id.zfill(2))
    if SNAPSHOT.exists():
        shutil.rmtree(SNAPSHOT)
    SNAPSHOT.mkdir(parents=True)
    for name in ("app", "tests"):
        shutil.copytree(LAB / name, SNAPSHOT / name, ignore=shutil.ignore_patterns("__pycache__"))
    apply_patch(LAB, bug)
    code, out = pytest([], LAB)
    if code != 0:
        restore()
        sys.exit("The existing tests fail before the bug is planted, so the lab is not in its original state:\n" + out[-1500:])
    SESSION.write_text(json.dumps({"bug": bug["id"], "started": time.time()}))
    (LAB / CONFIG["db"]).unlink(missing_ok=True)
    print_ticket(bug)


def restore() -> None:
    for name in ("app", "tests"):
        shutil.rmtree(LAB / name)
        shutil.copytree(SNAPSHOT / name, LAB / name)


def cmd_reset() -> None:
    if not SNAPSHOT.exists():
        sys.exit("Nothing to reset. (To discard edits made outside a session: git checkout -- app tests)")
    if input("Put app/ and tests/ back as they were before `start`? Your edits are discarded. [y/N] ").strip().lower() != "y":
        return
    restore()
    SESSION.unlink(missing_ok=True)
    (LAB / CONFIG["db"]).unlink(missing_ok=True)
    print("Reset. Start another bug with: python reps.py start NN")


def cmd_check() -> None:
    s = session()
    if not s:
        sys.exit("No session. Start one with: python reps.py start NN")
    bug = load(s["bug"])
    minutes = max(1, round((time.time() - s["started"]) / 60))

    # 1. The ticket is fixed: the hidden checks pass on your code.
    hidden = LAB / "tests" / HIDDEN_NAME
    shutil.copy(BUGS / bug["id"] / "test_hidden.py", hidden)
    try:
        code, out = pytest([str(hidden)], LAB)
    finally:
        hidden.unlink(missing_ok=True)
    fixed = code == 0
    # 2. Nothing else broke: your whole suite passes (including any tests you added).
    code, suite_out = pytest([], LAB)
    suite = code == 0
    # 3. Your tests would have caught it: run them against the original code with the bug planted. At least one must fail.
    work = Path(tempfile.mkdtemp(prefix="reps-", dir=TMP))
    try:
        shutil.copytree(SNAPSHOT / "app", work / "app")
        shutil.copytree(LAB / "tests", work / "tests", ignore=shutil.ignore_patterns("__pycache__", HIDDEN_NAME))
        shutil.copy(LAB / "pytest.ini", work / "pytest.ini")
        apply_patch(work, bug)
        code, _ = pytest([], work)
        regression = code != 0
    finally:
        shutil.rmtree(work, ignore_errors=True)

    mark = lambda ok: "PASS" if ok else "----"
    print(f"\nBug {bug['id']}: {bug['title']}  ({minutes} min)\n")
    print(f"  [{mark(fixed)}] the ticket is fixed (hidden checks)")
    print(f"  [{mark(suite)}] the existing suite still passes")
    print(f"  [{mark(regression)}] you added a test that fails without your fix")
    if not fixed:
        print("\nHidden checks (names only):")
        for line in out.splitlines():
            if line.startswith("FAILED"):
                print("  " + line.split(" - ")[0].replace(f"tests/{HIDDEN_NAME}::", ""))
    if not suite:
        print("\nYour suite:\n" + "\n".join(suite_out.strip().splitlines()[-8:]))
    flags = f"{int(fixed)}{int(suite)}{int(regression)}"
    payload = f"{bug['id']}-{flags}-{minutes}"
    print(f"\nResult code for Reps:  {payload}-{fnv('reps-live|' + payload)[:4]}\n")
    if fixed and suite:
        print("Done? Write the customer update in Reps, then `python reps.py reset` before the next bug.")


def cmd_selftest() -> None:
    """For authors: every bug must leave the visible suite green, fail its hidden checks, and pass them once undone."""
    ok = True
    for d in sorted(BUGS.iterdir()):
        bug = json.loads((d / "bug.json").read_text())
        work = Path(tempfile.mkdtemp(prefix="reps-self-", dir=TMP))
        try:
            for name in ("app", "tests"):
                shutil.copytree(LAB / name, work / name, ignore=shutil.ignore_patterns("__pycache__"))
            shutil.copy(LAB / "pytest.ini", work / "pytest.ini")
            hidden = work / "tests" / HIDDEN_NAME
            clean_hidden = pytest_ok(work, d / "test_hidden.py", hidden)
            apply_patch(work, bug)
            suite_green = pytest([], work)[0] == 0
            bugged_hidden = pytest_ok(work, d / "test_hidden.py", hidden)
        finally:
            shutil.rmtree(work, ignore_errors=True)
        good = clean_hidden and suite_green and not bugged_hidden
        ok &= good
        print(f"  {bug['id']}  {'ok  ' if good else 'FAIL'}  clean passes hidden: {clean_hidden}  suite green with bug: {suite_green}  hidden catches bug: {not bugged_hidden}")
    sys.exit(0 if ok else 1)


def pytest_ok(root: Path, source: Path, target: Path) -> bool:
    shutil.copy(source, target)
    try:
        return pytest([str(target)], root)[0] == 0
    finally:
        target.unlink(missing_ok=True)


def main(argv: list[str]) -> None:
    if not argv or argv[0] in ("-h", "--help", "help"):
        print(__doc__)
    elif argv[0] == "list":
        cmd_list()
    elif argv[0] == "start" and len(argv) == 2:
        cmd_start(argv[1])
    elif argv[0] == "ticket":
        s = session()
        print_ticket(load(s["bug"])) if s else sys.exit("No session. Start one with: python reps.py start NN")
    elif argv[0] == "check":
        cmd_check()
    elif argv[0] == "reset":
        cmd_reset()
    elif argv[0] == "selftest":
        TMP.mkdir(parents=True, exist_ok=True)
        cmd_selftest()
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
