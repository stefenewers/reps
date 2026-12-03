import type { TestCase } from '@/lib/types'
import type { ProgressiveBuild } from '@/data/builds/types'

/**
 * Six progressive builds in the four-level online-assessment format (see data/builds/types.ts). Each test replays a list
 * of operations through the `play` helper (BUILD_HELPER) and compares the list of return values. All systems and wording
 * are original and synthetic. Checked by `npm run verify:builds`.
 */

const md = (...lines: string[]) => lines.join('\n')

/** A test for one class: `ops` is a Python list of `(method, *args)` tuples, `expected` the repr of the results. */
const tester =
  (className: string) =>
  (name: string, ops: string, expected: string, hidden = false): TestCase => ({
    name,
    call: `play(${className}, ${ops})`,
    expected,
    ...(hidden ? { hidden: true } : {})
  })

// ── Bank accounts ───────────────────────────────────────────────────────────────────────────────────────

const BANK_SOLUTION = `from bisect import bisect_right


class Bank:
    """An in-memory bank. Every method takes the current timestamp first."""

    def __init__(self):
        self.balances = {}
        self.outgoing = {}
        self.history = {}      # account_id -> [(timestamp, balance or None)], in time order
        self.payments = {}     # payment_id -> {account, amount, due, seq, status}
        self.payment_count = 0

    # ── internals ──────────────────────────────────────────────────────────
    def _record(self, timestamp, account_id):
        self.history.setdefault(account_id, []).append((timestamp, self.balances.get(account_id)))

    def _run_due(self, timestamp):
        due = sorted(
            (p['due'], p['seq'], pid)
            for pid, p in self.payments.items()
            if p['status'] == 'pending' and p['due'] <= timestamp
        )
        for due_time, _, pid in due:
            p = self.payments[pid]
            account_id = p['account']
            if self.balances[account_id] >= p['amount']:
                self.balances[account_id] -= p['amount']
                self.outgoing[account_id] += p['amount']
                p['status'] = 'done'
                self._record(due_time, account_id)
            else:
                p['status'] = 'skipped'

    # ── level 1 ────────────────────────────────────────────────────────────
    def create_account(self, timestamp, account_id):
        self._run_due(timestamp)
        if account_id in self.balances:
            return False
        self.balances[account_id] = 0
        self.outgoing[account_id] = 0
        self._record(timestamp, account_id)
        return True

    def deposit(self, timestamp, account_id, amount):
        self._run_due(timestamp)
        if account_id not in self.balances or amount <= 0:
            return None
        self.balances[account_id] += amount
        self._record(timestamp, account_id)
        return self.balances[account_id]

    def transfer(self, timestamp, source_id, target_id, amount):
        self._run_due(timestamp)
        if source_id not in self.balances or target_id not in self.balances:
            return None
        if source_id == target_id or amount <= 0 or self.balances[source_id] < amount:
            return None
        self.balances[source_id] -= amount
        self.balances[target_id] += amount
        self.outgoing[source_id] += amount
        self._record(timestamp, source_id)
        self._record(timestamp, target_id)
        return self.balances[source_id]

    def balance(self, timestamp, account_id):
        self._run_due(timestamp)
        return self.balances.get(account_id)

    # ── level 2 ────────────────────────────────────────────────────────────
    def withdraw(self, timestamp, account_id, amount):
        self._run_due(timestamp)
        if account_id not in self.balances or amount <= 0 or self.balances[account_id] < amount:
            return None
        self.balances[account_id] -= amount
        self.outgoing[account_id] += amount
        self._record(timestamp, account_id)
        return self.balances[account_id]

    def top_spenders(self, timestamp, n):
        self._run_due(timestamp)
        if n <= 0:
            return []
        ranked = sorted(self.outgoing.items(), key=lambda item: (-item[1], item[0]))
        return [f'{account_id}({total})' for account_id, total in ranked[:n]]

    # ── level 3 ────────────────────────────────────────────────────────────
    def schedule_payment(self, timestamp, account_id, amount, delay):
        self._run_due(timestamp)
        if account_id not in self.balances or amount <= 0 or delay <= 0:
            return None
        self.payment_count += 1
        payment_id = f'payment{self.payment_count}'
        self.payments[payment_id] = {
            'account': account_id,
            'amount': amount,
            'due': timestamp + delay,
            'seq': self.payment_count,
            'status': 'pending',
        }
        return payment_id

    def cancel_payment(self, timestamp, account_id, payment_id):
        self._run_due(timestamp)
        p = self.payments.get(payment_id)
        if p is None or p['account'] != account_id or p['status'] != 'pending':
            return False
        p['status'] = 'cancelled'
        return True

    # ── level 4 ────────────────────────────────────────────────────────────
    def merge_accounts(self, timestamp, account_id_1, account_id_2):
        self._run_due(timestamp)
        if account_id_1 == account_id_2:
            return False
        if account_id_1 not in self.balances or account_id_2 not in self.balances:
            return False
        self.balances[account_id_1] += self.balances.pop(account_id_2)
        self.outgoing[account_id_1] += self.outgoing.pop(account_id_2)
        for p in self.payments.values():
            if p['account'] == account_id_2 and p['status'] == 'pending':
                p['account'] = account_id_1
        self._record(timestamp, account_id_1)
        self._record(timestamp, account_id_2)
        return True

    def get_balance(self, timestamp, account_id, time_at):
        self._run_due(timestamp)
        entries = self.history.get(account_id, [])
        i = bisect_right(entries, time_at, key=lambda entry: entry[0])
        return entries[i - 1][1] if i else None
`

const BANK_SOLUTION_L2 = `class Bank:
    """An in-memory bank (levels 1 and 2 only)."""

    def __init__(self):
        self.balances = {}
        self.outgoing = {}

    def create_account(self, timestamp, account_id):
        if account_id in self.balances:
            return False
        self.balances[account_id] = 0
        self.outgoing[account_id] = 0
        return True

    def deposit(self, timestamp, account_id, amount):
        if account_id not in self.balances or amount <= 0:
            return None
        self.balances[account_id] += amount
        return self.balances[account_id]

    def transfer(self, timestamp, source_id, target_id, amount):
        if source_id not in self.balances or target_id not in self.balances:
            return None
        if source_id == target_id or amount <= 0 or self.balances[source_id] < amount:
            return None
        self.balances[source_id] -= amount
        self.balances[target_id] += amount
        self.outgoing[source_id] += amount
        return self.balances[source_id]

    def balance(self, timestamp, account_id):
        return self.balances.get(account_id)

    def withdraw(self, timestamp, account_id, amount):
        if account_id not in self.balances or amount <= 0 or self.balances[account_id] < amount:
            return None
        self.balances[account_id] -= amount
        self.outgoing[account_id] += amount
        return self.balances[account_id]

    def top_spenders(self, timestamp, n):
        if n <= 0:
            return []
        ranked = sorted(self.outgoing.items(), key=lambda item: (-item[1], item[0]))
        return [f'{account_id}({total})' for account_id, total in ranked[:n]]
`

const bankTest = tester("Bank")

const BANK: ProgressiveBuild = {
  id: "b-bank",
  title: "Bank accounts",
  className: "Bank",
  minutes: 90,
  intro: "Build a small in-memory bank as one Python class, `Bank`. Every method takes the current `timestamp` (an int) as its first argument; within one test, timestamps strictly increase. Each test creates one `Bank()` and replays a list of operations with `play(Bank, ops)`, comparing the list of return values. Levels unlock one at a time: keep every earlier level passing as you extend the class.",
  starterCode: `class Bank:
    """An in-memory bank. Every method takes the current timestamp first."""

    def __init__(self):
        pass
`,
  levels: [
    {
      title: "Level 1: accounts",
      spec: md(
        "Implement the basic account operations. Account ids are non-empty strings; amounts are ints. Timestamps are passed to every method but do not change any result at this level.",
        "",
        "- `create_account(timestamp, account_id) -> bool`: create an account with balance 0. Return `True`, or `False` if the account already exists.",
        "- `deposit(timestamp, account_id, amount) -> int | None`: add `amount` and return the new balance. Return `None` if the account does not exist or `amount <= 0`.",
        "- `transfer(timestamp, source_id, target_id, amount) -> int | None`: move `amount` from source to target and return the source's new balance. Return `None` (and change nothing) if either account does not exist, the two ids are the same, `amount <= 0`, or the source's balance is less than `amount`.",
        "- `balance(timestamp, account_id) -> int | None`: the current balance, or `None` if the account does not exist.",
        "",
        "Do not raise for bad input: return the value given above.",
        "",
        "```",
        "create_account(1, \"a\")       -> True",
        "deposit(2, \"a\", 500)         -> 500",
        "create_account(3, \"b\")       -> True",
        "transfer(4, \"a\", \"b\", 120)   -> 380",
        "transfer(5, \"a\", \"b\", 1000)  -> None",
        "balance(6, \"b\")              -> 120",
        "```"
      ),
      tests: [
        bankTest("create and deposit", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 500), ('deposit', 4, 'a', 250), ('balance', 5, 'a'), ('balance', 6, 'b')]", "[True, True, 500, 750, 750, 0]"),
        bankTest("a duplicate account is refused", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 40), ('create_account', 3, 'a'), ('balance', 4, 'a')]", "[True, 40, False, 40]"),
        bankTest("bad deposits return None", "[('create_account', 1, 'a'), ('deposit', 2, 'zz', 10), ('deposit', 3, 'a', 0), ('deposit', 4, 'a', -5), ('balance', 5, 'a')]", "[True, None, None, None, 0]"),
        bankTest("transfer moves money", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 300), ('transfer', 4, 'a', 'b', 120), ('balance', 5, 'a'), ('balance', 6, 'b')]", "[True, True, 300, 180, 180, 120]"),
        bankTest("transfer with too little money changes nothing", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 100), ('transfer', 4, 'a', 'b', 101), ('balance', 5, 'a'), ('balance', 6, 'b')]", "[True, True, 100, None, 100, 0]"),
        bankTest("transfer to itself or a missing account", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 100), ('transfer', 3, 'a', 'a', 10), ('transfer', 4, 'a', 'x', 10), ('transfer', 5, 'x', 'a', 10), ('balance', 6, 'a')]", "[True, 100, None, None, None, 100]"),
        bankTest("balance of a missing account", "[('balance', 1, 'nobody'), ('create_account', 2, 'a'), ('balance', 3, 'a')]", "[None, True, 0]"),
        bankTest("transferring the whole balance", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 75), ('transfer', 4, 'a', 'b', 75), ('transfer', 5, 'a', 'b', 1), ('transfer', 6, 'b', 'a', 0), ('balance', 7, 'b')]", "[True, True, 75, 0, None, None, 75]", true),
        bankTest("a longer sequence", "[('create_account', 1, 'x'), ('create_account', 2, 'y'), ('create_account', 3, 'z'), ('deposit', 4, 'x', 1000), ('transfer', 5, 'x', 'y', 400), ('transfer', 6, 'y', 'z', 150), ('transfer', 7, 'z', 'x', 200), ('deposit', 8, 'z', 5), ('balance', 9, 'x'), ('balance', 10, 'y'), ('balance', 11, 'z')]", "[True, True, True, 1000, 600, 250, None, 155, 600, 250, 155]", true)
      ]
    },
    {
      title: "Level 2: withdrawals and top spenders",
      spec: md(
        "Add withdrawals and a ranking of the accounts that spend the most.",
        "",
        "- `withdraw(timestamp, account_id, amount) -> int | None`: remove `amount` and return the new balance. Return `None` (and change nothing) if the account does not exist, `amount <= 0`, or the balance is less than `amount`.",
        "- `top_spenders(timestamp, n) -> list[str]`: the `n` accounts with the highest outgoing total, formatted `\"<account_id>(<total>)\"`.",
        "",
        "The outgoing total of an account is the sum of its successful withdrawals and the amounts it successfully sent with `transfer`. Deposits and incoming transfers do not count; failed operations do not count.",
        "",
        "- Sort by outgoing total, highest first; break ties by account id, ascending.",
        "- Accounts with an outgoing total of 0 are included.",
        "- If fewer than `n` accounts exist, return all of them. If `n <= 0`, return `[]`.",
        "",
        "```",
        "top_spenders(9, 2) -> [\"b(300)\", \"a(120)\"]",
        "```"
      ),
      tests: [
        bankTest("withdraw", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 100), ('withdraw', 3, 'a', 30), ('withdraw', 4, 'a', 71), ('withdraw', 5, 'a', 70), ('withdraw', 6, 'missing', 1), ('withdraw', 7, 'a', 0)]", "[True, 100, 70, None, 0, None, None]"),
        bankTest("top spenders by outgoing total", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('create_account', 3, 'c'), ('deposit', 4, 'a', 500), ('deposit', 5, 'b', 500), ('transfer', 6, 'a', 'c', 120), ('withdraw', 7, 'b', 300), ('top_spenders', 8, 2)]", "[True, True, True, 500, 500, 380, 200, ['b(300)', 'a(120)']]"),
        bankTest("ties break by account id", "[('create_account', 1, 'zed'), ('create_account', 2, 'amy'), ('create_account', 3, 'kim'), ('deposit', 4, 'zed', 50), ('deposit', 5, 'amy', 50), ('deposit', 6, 'kim', 50), ('withdraw', 7, 'zed', 20), ('withdraw', 8, 'kim', 20), ('withdraw', 9, 'amy', 5), ('top_spenders', 10, 3)]", "[True, True, True, 50, 50, 50, 30, 30, 45, ['kim(20)', 'zed(20)', 'amy(5)']]"),
        bankTest("n larger than the number of accounts", "[('create_account', 1, 'b'), ('create_account', 2, 'a'), ('deposit', 3, 'b', 10), ('withdraw', 4, 'b', 10), ('top_spenders', 5, 10)]", "[True, True, 10, 0, ['b(10)', 'a(0)']]"),
        bankTest("deposits, incoming and failed operations do not count", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 100), ('transfer', 4, 'a', 'b', 60), ('transfer', 5, 'b', 'a', 61), ('withdraw', 6, 'a', 41), ('deposit', 7, 'b', 1000), ('top_spenders', 8, 2)]", "[True, True, 100, 40, None, None, 1060, ['a(60)', 'b(0)']]"),
        bankTest("outgoing totals accumulate", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 100), ('transfer', 4, 'a', 'b', 10), ('transfer', 5, 'a', 'b', 15), ('withdraw', 6, 'a', 5), ('transfer', 7, 'b', 'a', 25), ('top_spenders', 8, 1), ('balance', 9, 'a')]", "[True, True, 100, 90, 75, 70, 0, ['a(30)'], 95]"),
        bankTest("n of zero", "[('create_account', 1, 'a'), ('top_spenders', 2, 0), ('top_spenders', 3, 1)]", "[True, [], ['a(0)']]", true),
        bankTest("ranking with level 1 behaviour mixed in", "[('create_account', 1, 'p'), ('create_account', 2, 'q'), ('create_account', 3, 'p'), ('deposit', 4, 'p', 90), ('deposit', 5, 'q', 90), ('transfer', 6, 'p', 'q', 90), ('transfer', 7, 'q', 'p', 90), ('transfer', 8, 'q', 'p', 1), ('withdraw', 9, 'p', 45), ('top_spenders', 10, 2), ('balance', 11, 'q')]", "[True, True, False, 90, 90, 0, 90, 89, 46, ['p(135)', 'q(91)'], 89]", true)
      ]
    },
    {
      title: "Level 3: scheduled payments",
      spec: md(
        "Add scheduled payments. A scheduled payment withdraws money from an account at a later time.",
        "",
        "- `schedule_payment(timestamp, account_id, amount, delay) -> str | None`: schedule a withdrawal of `amount` due at `timestamp + delay`. Return its id: `\"payment1\"` for the first successfully scheduled payment, `\"payment2\"` for the second, and so on (one counter for the whole bank). Return `None` if the account does not exist, `amount <= 0` or `delay <= 0`; a failed call does not use up an id.",
        "- `cancel_payment(timestamp, account_id, payment_id) -> bool`: cancel a payment that has not run yet. Return `False` if the payment does not exist, does not belong to `account_id`, has already run (or been skipped), or was already cancelled.",
        "",
        "When payments run:",
        "",
        "- At the start of every operation (any method, including the ones from levels 1 and 2), first run every pending payment whose due time is `<=` the operation's timestamp, in order of due time and then of creation. Then perform the operation itself.",
        "- A payment that runs withdraws `amount` if the balance is at least `amount` and adds it to the account's outgoing total. If the balance is too low, the payment is skipped: nothing changes and it never runs again.",
        "",
        "Everything from levels 1 and 2 must keep working unchanged.",
        "",
        "```",
        "deposit(1, \"a\", 100)",
        "schedule_payment(2, \"a\", 30, 5)   -> \"payment1\"   (due at 7)",
        "balance(6, \"a\")                   -> 100",
        "balance(7, \"a\")                   -> 70",
        "```"
      ),
      tests: [
        bankTest("a payment runs at its due time", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 100), ('schedule_payment', 3, 'a', 30, 5), ('balance', 7, 'a'), ('balance', 8, 'a'), ('balance', 9, 'a')]", "[True, 100, 'payment1', 100, 70, 70]"),
        bankTest("cancel before it runs", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 100), ('schedule_payment', 3, 'a', 40, 10), ('cancel_payment', 4, 'a', 'payment1'), ('cancel_payment', 5, 'a', 'payment1'), ('balance', 20, 'a')]", "[True, 100, 'payment1', True, False, 100]"),
        bankTest("cannot cancel after it ran, or for another account", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 100), ('schedule_payment', 4, 'a', 10, 2), ('schedule_payment', 5, 'a', 10, 20), ('cancel_payment', 6, 'a', 'payment1'), ('cancel_payment', 7, 'b', 'payment2'), ('cancel_payment', 8, 'a', 'payment9'), ('balance', 30, 'a')]", "[True, True, 100, 'payment1', 'payment2', False, False, False, 80]"),
        bankTest("a payment with too little money is skipped", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 20), ('schedule_payment', 3, 'a', 50, 2), ('balance', 5, 'a'), ('deposit', 6, 'a', 100), ('balance', 7, 'a'), ('cancel_payment', 8, 'a', 'payment1')]", "[True, 20, 'payment1', 20, 120, 120, False]"),
        bankTest("payments due together run in creation order", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 50), ('schedule_payment', 3, 'a', 40, 7), ('schedule_payment', 4, 'a', 20, 6), ('schedule_payment', 5, 'a', 10, 5), ('balance', 10, 'a')]", "[True, 50, 'payment1', 'payment2', 'payment3', 0]"),
        bankTest("earlier due time runs first", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 50), ('schedule_payment', 3, 'a', 40, 10), ('schedule_payment', 4, 'a', 30, 5), ('balance', 20, 'a')]", "[True, 50, 'payment1', 'payment2', 20]"),
        bankTest("scheduled payments count as outgoing", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 100), ('deposit', 4, 'b', 100), ('withdraw', 5, 'b', 30), ('schedule_payment', 6, 'a', 50, 1), ('top_spenders', 7, 2)]", "[True, True, 100, 100, 70, 'payment1', ['a(50)', 'b(30)']]"),
        bankTest("invalid schedules return None and use no id", "[('create_account', 1, 'a'), ('schedule_payment', 2, 'x', 10, 5), ('schedule_payment', 3, 'a', 0, 5), ('schedule_payment', 4, 'a', 10, 0), ('schedule_payment', 5, 'a', 10, 5), ('schedule_payment', 6, 'a', 10, 5)]", "[True, None, None, None, 'payment1', 'payment2']"),
        bankTest("due payments run before the operation", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 50), ('schedule_payment', 4, 'a', 100, 6), ('deposit', 10, 'a', 100), ('transfer', 11, 'a', 'b', 150), ('schedule_payment', 12, 'a', 140, 3), ('transfer', 15, 'a', 'b', 1)]", "[True, True, 50, 'payment1', 150, 0, 'payment2', None]", true),
        bankTest("levels 1 and 2 still work", "[('create_account', 1, 'a'), ('create_account', 2, 'a'), ('create_account', 3, 'b'), ('deposit', 4, 'a', 90), ('transfer', 5, 'a', 'b', 30), ('withdraw', 6, 'b', 40), ('withdraw', 7, 'b', 10), ('top_spenders', 8, 5)]", "[True, False, True, 90, 60, None, 20, ['a(30)', 'b(10)']]", true),
        bankTest("ids keep counting after cancels", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 10), ('schedule_payment', 3, 'a', 5, 100), ('cancel_payment', 4, 'a', 'payment1'), ('schedule_payment', 5, 'a', 5, 1), ('balance', 6, 'a'), ('cancel_payment', 7, 'a', 'payment2')]", "[True, 10, 'payment1', True, 'payment2', 5, False]", true)
      ]
    },
    {
      title: "Level 4: merges and balance history",
      spec: md(
        "Two new requirements that touch everything you have built.",
        "",
        "- `merge_accounts(timestamp, account_id_1, account_id_2) -> bool`: merge account 2 into account 1. Account 1's balance becomes the sum of both balances and its outgoing total becomes the sum of both outgoing totals. Pending scheduled payments of account 2 now belong to account 1 (they withdraw from account 1 and are cancelled with account 1's id). Account 2 is then removed: it no longer exists, and the same id may be created again later as a new, empty account. Return `False` if the ids are the same or either account does not exist.",
        "- `get_balance(timestamp, account_id, time_at) -> int | None`: the balance `account_id` had at time `time_at` (`time_at <= timestamp`), after every operation at `time_at` was applied. Return `None` if the account did not exist at that time (not yet created, or removed by a merge).",
        "",
        "Notes:",
        "",
        "- A scheduled payment takes effect at its due time, even though your code runs it later: a query for any `time_at` at or after the due time includes it.",
        "- Merging does not rewrite the past: account 1's balance before the merge is unchanged, and account 2's balance before the merge can still be queried.",
        "- Run due payments first, as in level 3, before answering a `get_balance` query.",
        "",
        "```",
        "create_account(1, \"a\"); deposit(2, \"a\", 100)",
        "create_account(3, \"b\"); deposit(4, \"b\", 50)",
        "merge_accounts(5, \"a\", \"b\")     -> True",
        "get_balance(6, \"a\", 4)          -> 100",
        "get_balance(7, \"a\", 5)          -> 150",
        "get_balance(8, \"b\", 4)          -> 50",
        "get_balance(9, \"b\", 5)          -> None",
        "```"
      ),
      tests: [
        bankTest("merge combines balances and removes the second account", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 100), ('deposit', 4, 'b', 50), ('merge_accounts', 5, 'a', 'b'), ('balance', 6, 'a'), ('balance', 7, 'b'), ('deposit', 8, 'b', 5)]", "[True, True, 100, 50, True, 150, None, None]"),
        bankTest("invalid merges", "[('create_account', 1, 'a'), ('merge_accounts', 2, 'a', 'a'), ('merge_accounts', 3, 'a', 'x'), ('merge_accounts', 4, 'x', 'a'), ('balance', 5, 'a')]", "[True, False, False, False, 0]"),
        bankTest("pending payments move to the merged account", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'a', 100), ('schedule_payment', 4, 'b', 30, 10), ('schedule_payment', 5, 'b', 20, 10), ('merge_accounts', 6, 'a', 'b'), ('cancel_payment', 7, 'b', 'payment2'), ('cancel_payment', 8, 'a', 'payment2'), ('balance', 20, 'a')]", "[True, True, 100, 'payment1', 'payment2', True, False, True, 70]"),
        bankTest("outgoing totals are merged", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('create_account', 3, 'c'), ('deposit', 4, 'a', 100), ('deposit', 5, 'b', 100), ('deposit', 6, 'c', 100), ('withdraw', 7, 'a', 30), ('withdraw', 8, 'b', 40), ('withdraw', 9, 'c', 60), ('merge_accounts', 10, 'a', 'b'), ('top_spenders', 11, 5)]", "[True, True, True, 100, 100, 100, 70, 60, 40, True, ['a(70)', 'c(60)']]"),
        bankTest("balance at a past time", "[('create_account', 1, 'a'), ('deposit', 3, 'a', 100), ('withdraw', 5, 'a', 40), ('deposit', 8, 'a', 10), ('get_balance', 9, 'a', 0), ('get_balance', 10, 'a', 1), ('get_balance', 11, 'a', 4), ('get_balance', 12, 'a', 5), ('get_balance', 13, 'a', 8), ('get_balance', 14, 'a', 13)]", "[True, 100, 60, 70, None, 0, 100, 60, 70, 70]"),
        bankTest("history across a merge", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 100), ('create_account', 3, 'b'), ('deposit', 4, 'b', 50), ('merge_accounts', 5, 'a', 'b'), ('get_balance', 6, 'a', 4), ('get_balance', 7, 'a', 5), ('get_balance', 8, 'b', 4), ('get_balance', 9, 'b', 5), ('get_balance', 10, 'zz', 5)]", "[True, 100, True, 50, True, 100, 150, 50, None, None]"),
        bankTest("a payment counts from its due time", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 100), ('schedule_payment', 3, 'a', 25, 4), ('get_balance', 20, 'a', 6), ('get_balance', 21, 'a', 7), ('get_balance', 22, 'a', 2)]", "[True, 100, 'payment1', 100, 75, 100]"),
        bankTest("a merged id can be created again", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'b', 70), ('merge_accounts', 4, 'a', 'b'), ('create_account', 5, 'b'), ('deposit', 6, 'b', 5), ('get_balance', 7, 'b', 3), ('get_balance', 8, 'b', 4), ('get_balance', 9, 'b', 6), ('balance', 10, 'a')]", "[True, True, 70, True, True, 5, 70, None, 5, 70]"),
        bankTest("earlier levels after a merge", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('create_account', 3, 'c'), ('deposit', 4, 'b', 80), ('transfer', 5, 'b', 'c', 30), ('merge_accounts', 6, 'c', 'b'), ('transfer', 7, 'c', 'a', 80), ('withdraw', 8, 'c', 1), ('top_spenders', 9, 2), ('get_balance', 10, 'c', 6)]", "[True, True, True, 80, 50, True, 0, None, ['c(110)', 'a(0)'], 80]", true),
        bankTest("a merged payment that is skipped", "[('create_account', 1, 'a'), ('create_account', 2, 'b'), ('deposit', 3, 'b', 40), ('schedule_payment', 4, 'b', 60, 6), ('merge_accounts', 5, 'a', 'b'), ('withdraw', 6, 'a', 30), ('get_balance', 15, 'a', 10), ('top_spenders', 16, 1)]", "[True, True, 40, 'payment1', True, 10, 10, ['a(30)']]", true),
        bankTest("two payments at different past times", "[('create_account', 1, 'a'), ('deposit', 2, 'a', 100), ('schedule_payment', 3, 'a', 10, 2), ('schedule_payment', 4, 'a', 20, 4), ('get_balance', 30, 'a', 4), ('get_balance', 31, 'a', 5), ('get_balance', 32, 'a', 8), ('get_balance', 33, 'a', 9)]", "[True, 100, 'payment1', 'payment2', 100, 90, 70, 70]", true)
      ]
    }
  ],
  solution: BANK_SOLUTION,
  solutionAtLevel2: BANK_SOLUTION_L2
}

// ── In-memory database ──────────────────────────────────────────────────────────────────────────────────

const KVDB_SOLUTION = `class Database:
    """An in-memory key -> field -> value store with TTLs and backups."""

    def __init__(self):
        self.records = {}   # key -> {field: (value, expires_at or None)}
        self.now = 0
        self.backups = []   # (timestamp, {key: {field: (value, remaining or None)}}), in time order

    # ── internals ──────────────────────────────────────────────────────────
    def _tick(self, timestamp):
        self.now = max(self.now, timestamp)

    def _live(self, key):
        """The fields of a record that exist now (expired ones are dropped)."""
        fields = self.records.get(key, {})
        for field in [f for f, (_, exp) in fields.items() if exp is not None and exp <= self.now]:
            del fields[field]
        if not fields:
            self.records.pop(key, None)
        return fields

    # ── level 1 ────────────────────────────────────────────────────────────
    def set(self, key, field, value):
        self._put(key, field, value, None)

    def get(self, key, field):
        entry = self._live(key).get(field)
        return entry[0] if entry else None

    def delete(self, key, field):
        fields = self._live(key)
        if field not in fields:
            return False
        del fields[field]
        if not fields:
            del self.records[key]
        return True

    def compare_and_set(self, key, field, expected_value, new_value):
        fields = self._live(key)
        entry = fields.get(field)
        if entry is None or entry[0] != expected_value:
            return False
        fields[field] = (new_value, entry[1])
        return True

    def _put(self, key, field, value, expires_at):
        self.records.setdefault(key, {})[field] = (value, expires_at)

    # ── level 2 ────────────────────────────────────────────────────────────
    def scan(self, key):
        return self.scan_by_prefix(key, '')

    def scan_by_prefix(self, key, prefix):
        fields = sorted(self._live(key).items())
        return [f'{field}({value})' for field, (value, _) in fields if field.startswith(prefix)]

    def top_keys(self, n):
        if n <= 0:
            return []
        counts = [(key, len(self._live(key))) for key in list(self.records)]
        counts = sorted((c for c in counts if c[1]), key=lambda c: (-c[1], c[0]))
        return [f'{key}({count})' for key, count in counts[:n]]

    # ── level 3 ────────────────────────────────────────────────────────────
    def set_at(self, timestamp, key, field, value, ttl=None):
        self._tick(timestamp)
        self._put(key, field, value, None if ttl is None else timestamp + ttl)

    def get_at(self, timestamp, key, field):
        self._tick(timestamp)
        return self.get(key, field)

    def delete_at(self, timestamp, key, field):
        self._tick(timestamp)
        return self.delete(key, field)

    def compare_and_set_at(self, timestamp, key, field, expected_value, new_value):
        self._tick(timestamp)
        return self.compare_and_set(key, field, expected_value, new_value)

    def scan_at(self, timestamp, key):
        self._tick(timestamp)
        return self.scan(key)

    def scan_by_prefix_at(self, timestamp, key, prefix):
        self._tick(timestamp)
        return self.scan_by_prefix(key, prefix)

    # ── level 4 ────────────────────────────────────────────────────────────
    def backup(self, timestamp):
        self._tick(timestamp)
        copy = {}
        for key in list(self.records):
            fields = self._live(key)
            if fields:
                copy[key] = {f: (v, None if exp is None else exp - timestamp) for f, (v, exp) in fields.items()}
        self.backups.append((timestamp, copy))
        return len(copy)

    def restore(self, timestamp, timestamp_to_restore):
        self._tick(timestamp)
        found = [snap for at, snap in self.backups if at <= timestamp_to_restore]
        if not found:
            return False
        self.records = {
            key: {f: (v, None if left is None else timestamp + left) for f, (v, left) in fields.items()}
            for key, fields in found[-1].items()
        }
        return True
`

const KVDB_SOLUTION_L2 = `class Database:
    """An in-memory key -> field -> value store (levels 1 and 2 only)."""

    def __init__(self):
        self.records = {}

    def set(self, key, field, value):
        self.records.setdefault(key, {})[field] = value

    def get(self, key, field):
        return self.records.get(key, {}).get(field)

    def delete(self, key, field):
        fields = self.records.get(key)
        if not fields or field not in fields:
            return False
        del fields[field]
        if not fields:
            del self.records[key]
        return True

    def compare_and_set(self, key, field, expected_value, new_value):
        fields = self.records.get(key, {})
        if field not in fields or fields[field] != expected_value:
            return False
        fields[field] = new_value
        return True

    def scan(self, key):
        return [f'{field}({value})' for field, value in sorted(self.records.get(key, {}).items())]

    def scan_by_prefix(self, key, prefix):
        return [f'{field}({value})' for field, value in sorted(self.records.get(key, {}).items()) if field.startswith(prefix)]

    def top_keys(self, n):
        if n <= 0:
            return []
        ranked = sorted(self.records.items(), key=lambda item: (-len(item[1]), item[0]))
        return [f'{key}({len(fields)})' for key, fields in ranked[:n]]
`

const kvdbTest = tester("Database")

const KVDB: ProgressiveBuild = {
  id: "b-kvdb",
  title: "In-memory database",
  className: "Database",
  minutes: 90,
  intro: "Build a small in-memory database as one Python class, `Database`. Data is stored as records: each record has a string `key` and holds string `field`s with string values. Each test creates one `Database()` and replays a list of operations with `play(Database, ops)`, comparing the list of return values. Levels unlock one at a time: keep every earlier level passing as you extend the class.",
  starterCode: `class Database:
    """An in-memory key -> field -> value store."""

    def __init__(self):
        pass
`,
  levels: [
    {
      title: "Level 1: records and fields",
      spec: md(
        "Implement the basic record operations. Keys, fields and values are strings.",
        "",
        "- `set(key, field, value) -> None`: set the field of the record, creating the record if needed. Overwrites an existing value.",
        "- `get(key, field) -> str | None`: the value, or `None` if the record or the field does not exist.",
        "- `delete(key, field) -> bool`: remove the field. Return `True` if it existed, otherwise `False`. A record with no fields left no longer exists.",
        "- `compare_and_set(key, field, expected_value, new_value) -> bool`: if the field exists and its value equals `expected_value`, set it to `new_value` and return `True`. Otherwise change nothing and return `False`.",
        "",
        "```",
        "set(\"user1\", \"name\", \"Ada\")                         -> None",
        "get(\"user1\", \"name\")                                -> \"Ada\"",
        "compare_and_set(\"user1\", \"name\", \"Bob\", \"Cy\")       -> False",
        "compare_and_set(\"user1\", \"name\", \"Ada\", \"Cy\")       -> True",
        "delete(\"user1\", \"name\")                             -> True",
        "get(\"user1\", \"name\")                                -> None",
        "```"
      ),
      tests: [
        kvdbTest("set and get", "[('set', 'u1', 'name', 'Ada'), ('set', 'u1', 'city', 'Oslo'), ('get', 'u1', 'name'), ('get', 'u1', 'city'), ('get', 'u1', 'zip'), ('get', 'u2', 'name')]", "[None, None, 'Ada', 'Oslo', None, None]"),
        kvdbTest("set overwrites", "[('set', 'k', 'f', 'one'), ('set', 'k', 'f', 'two'), ('get', 'k', 'f')]", "[None, None, 'two']"),
        kvdbTest("delete", "[('set', 'k', 'a', '1'), ('set', 'k', 'b', '2'), ('delete', 'k', 'a'), ('delete', 'k', 'a'), ('get', 'k', 'a'), ('get', 'k', 'b'), ('delete', 'nope', 'a')]", "[None, None, True, False, None, '2', False]"),
        kvdbTest("compare and set", "[('set', 'k', 'v', 'old'), ('compare_and_set', 'k', 'v', 'wrong', 'new'), ('get', 'k', 'v'), ('compare_and_set', 'k', 'v', 'old', 'new'), ('get', 'k', 'v')]", "[None, False, 'old', True, 'new']"),
        kvdbTest("compare and set on a missing field", "[('compare_and_set', 'k', 'v', 'x', 'y'), ('set', 'k', 'other', 'x'), ('compare_and_set', 'k', 'v', 'x', 'y'), ('get', 'k', 'v')]", "[False, None, False, None]"),
        kvdbTest("a deleted field can be set again", "[('set', 'k', 'f', 'a'), ('delete', 'k', 'f'), ('set', 'k', 'f', 'b'), ('get', 'k', 'f')]", "[None, True, None, 'b']"),
        kvdbTest("records are independent", "[('set', 'a', 'f', '1'), ('set', 'b', 'f', '2'), ('delete', 'a', 'f'), ('get', 'b', 'f'), ('get', 'a', 'f')]", "[None, None, True, '2', None]"),
        kvdbTest("values are compared exactly", "[('set', 'k', 'n', '10'), ('compare_and_set', 'k', 'n', '10 ', '11'), ('compare_and_set', 'k', 'n', '10', ''), ('get', 'k', 'n'), ('compare_and_set', 'k', 'n', '', 'x'), ('get', 'k', 'n')]", "[None, False, True, '', True, 'x']", true),
        kvdbTest("a longer session", "[('set', 'x', 'a', '1'), ('set', 'x', 'b', '2'), ('set', 'y', 'a', '3'), ('compare_and_set', 'y', 'a', '3', '4'), ('delete', 'x', 'b'), ('delete', 'x', 'b'), ('get', 'x', 'a'), ('get', 'x', 'b'), ('get', 'y', 'a')]", "[None, None, None, True, True, False, '1', None, '4']", true)
      ]
    },
    {
      title: "Level 2: scans and top keys",
      spec: md(
        "Add reads over a whole record and a ranking of records.",
        "",
        "- `scan(key) -> list[str]`: every field of the record as `\"<field>(<value>)\"`, sorted by field name (plain string order). Return `[]` if the record does not exist.",
        "- `scan_by_prefix(key, prefix) -> list[str]`: the same, but only fields whose name starts with `prefix`.",
        "- `top_keys(n) -> list[str]`: the `n` records with the most fields, as `\"<key>(<number of fields>)\"`. Sort by number of fields, highest first; break ties by key, ascending. Records with no fields do not exist and are not listed. If `n <= 0`, return `[]`.",
        "",
        "```",
        "set(\"a\", \"zip\", \"1\"); set(\"a\", \"city\", \"Oslo\"); set(\"b\", \"city\", \"Rome\")",
        "scan(\"a\")                 -> [\"city(Oslo)\", \"zip(1)\"]",
        "scan_by_prefix(\"a\", \"c\")  -> [\"city(Oslo)\"]",
        "top_keys(5)               -> [\"a(2)\", \"b(1)\"]",
        "```"
      ),
      tests: [
        kvdbTest("scan sorts by field", "[('set', 'a', 'zip', '1'), ('set', 'a', 'city', 'Oslo'), ('set', 'a', 'age', '30'), ('scan', 'a'), ('scan', 'missing')]", "[None, None, None, ['age(30)', 'city(Oslo)', 'zip(1)'], []]"),
        kvdbTest("scan by prefix", "[('set', 'u', 'phone_home', '1'), ('set', 'u', 'phone_work', '2'), ('set', 'u', 'name', 'Ada'), ('set', 'u', 'ph', '3'), ('scan_by_prefix', 'u', 'phone'), ('scan_by_prefix', 'u', 'ph'), ('scan_by_prefix', 'u', 'x')]", "[None, None, None, None, ['phone_home(1)', 'phone_work(2)'], ['ph(3)', 'phone_home(1)', 'phone_work(2)'], []]"),
        kvdbTest("scan reflects updates and deletes", "[('set', 'k', 'b', '1'), ('set', 'k', 'a', '2'), ('set', 'k', 'b', '9'), ('delete', 'k', 'a'), ('scan', 'k')]", "[None, None, None, True, ['b(9)']]"),
        kvdbTest("top keys", "[('set', 'a', 'f1', 'x'), ('set', 'b', 'f1', 'x'), ('set', 'b', 'f2', 'x'), ('set', 'c', 'f1', 'x'), ('set', 'c', 'f2', 'x'), ('set', 'c', 'f3', 'x'), ('top_keys', 2), ('top_keys', 10)]", "[None, None, None, None, None, None, ['c(3)', 'b(2)'], ['c(3)', 'b(2)', 'a(1)']]"),
        kvdbTest("top keys ties break by key", "[('set', 'zeta', 'f', '1'), ('set', 'alpha', 'f', '1'), ('set', 'mid', 'f', '1'), ('set', 'mid', 'g', '1'), ('top_keys', 3)]", "[None, None, None, None, ['mid(2)', 'alpha(1)', 'zeta(1)']]"),
        kvdbTest("emptied records disappear", "[('set', 'a', 'f', '1'), ('set', 'b', 'f', '1'), ('delete', 'a', 'f'), ('top_keys', 5), ('scan', 'a'), ('top_keys', 0)]", "[None, None, True, ['b(1)'], [], []]"),
        kvdbTest("field order is plain string order", "[('set', 'k', 'b', '1'), ('set', 'k', 'B', '2'), ('set', 'k', 'a10', '3'), ('set', 'k', 'a9', '4'), ('scan', 'k')]", "[None, None, None, None, ['B(2)', 'a10(3)', 'a9(4)', 'b(1)']]"),
        kvdbTest("empty prefix matches all", "[('set', 'k', 'y', '1'), ('set', 'k', 'x', '2'), ('scan_by_prefix', 'k', ''), ('scan_by_prefix', 'none', '')]", "[None, None, ['x(2)', 'y(1)'], []]", true),
        kvdbTest("level 1 with ranking", "[('set', 'a', 'x', '1'), ('set', 'a', 'y', '2'), ('set', 'b', 'x', '1'), ('compare_and_set', 'b', 'x', '1', '5'), ('delete', 'a', 'y'), ('top_keys', 2), ('scan', 'b')]", "[None, None, None, True, True, ['a(1)', 'b(1)'], ['x(5)']]", true)
      ]
    },
    {
      title: "Level 3: timestamps and TTL",
      spec: md(
        "Add time. Fields can now be given a time to live (TTL). Add timestamped versions of every operation; `timestamp` is an int, and timestamps passed to these methods never decrease.",
        "",
        "- `set_at(timestamp, key, field, value, ttl=None) -> None`: like `set`. If `ttl` is given, the field exists for `timestamp <= t < timestamp + ttl` and then disappears. Setting a field again replaces both its value and its TTL (no `ttl` means it never expires).",
        "- `get_at(timestamp, key, field) -> str | None`",
        "- `delete_at(timestamp, key, field) -> bool`: `False` if the field has already expired.",
        "- `compare_and_set_at(timestamp, key, field, expected_value, new_value) -> bool`: an expired field does not match. A successful update keeps the field's existing expiry.",
        "- `scan_at(timestamp, key) -> list[str]` and `scan_by_prefix_at(timestamp, key, prefix) -> list[str]`: only fields that exist at `timestamp`.",
        "",
        "The database's current time is the latest timestamp passed to any `_at` method (0 before the first one). The level 1 and 2 methods have no timestamp: they act at the current time, and `set` creates a field with no TTL. A record whose fields have all expired does not exist (it is not listed by `top_keys`).",
        "",
        "```",
        "set_at(1, \"k\", \"a\", \"x\", 5)    -> None    (exists at 1..5)",
        "get_at(5, \"k\", \"a\")            -> \"x\"",
        "get_at(6, \"k\", \"a\")            -> None",
        "```"
      ),
      tests: [
        kvdbTest("a field with a TTL expires", "[('set_at', 1, 'k', 'a', 'x', 5), ('get_at', 3, 'k', 'a'), ('get_at', 5, 'k', 'a'), ('get_at', 6, 'k', 'a')]", "[None, 'x', 'x', None]"),
        kvdbTest("fields without a TTL never expire", "[('set_at', 1, 'k', 'a', 'x'), ('get_at', 1000, 'k', 'a')]", "[None, 'x']"),
        kvdbTest("setting again replaces the TTL", "[('set_at', 1, 'k', 'a', 'x', 3), ('set_at', 2, 'k', 'a', 'y', 10), ('get_at', 5, 'k', 'a'), ('set_at', 6, 'k', 'a', 'z'), ('get_at', 100, 'k', 'a')]", "[None, None, 'y', None, 'z']"),
        kvdbTest("delete an expired field", "[('set_at', 1, 'k', 'a', 'x', 2), ('set_at', 1, 'k', 'b', 'y', 10), ('delete_at', 3, 'k', 'a'), ('delete_at', 4, 'k', 'b'), ('get_at', 5, 'k', 'b')]", "[None, None, False, True, None]"),
        kvdbTest("scan skips expired fields", "[('set_at', 1, 'k', 'b', '1', 4), ('set_at', 2, 'k', 'a', '2'), ('set_at', 3, 'k', 'c', '3', 10), ('scan_at', 4, 'k'), ('scan_at', 5, 'k'), ('scan_by_prefix_at', 13, 'k', 'c')]", "[None, None, None, ['a(2)', 'b(1)', 'c(3)'], ['a(2)', 'c(3)'], []]"),
        kvdbTest("compare and set keeps the expiry", "[('set_at', 1, 'k', 'a', 'x', 5), ('compare_and_set_at', 2, 'k', 'a', 'x', 'y'), ('get_at', 5, 'k', 'a'), ('get_at', 6, 'k', 'a'), ('compare_and_set_at', 7, 'k', 'a', 'y', 'z')]", "[None, True, 'y', None, False]"),
        kvdbTest("untimed methods act at the current time", "[('set_at', 1, 'k', 'a', 'x', 3), ('set', 'k', 'b', 'y'), ('get', 'k', 'a'), ('get_at', 10, 'k', 'b'), ('get', 'k', 'a'), ('scan', 'k')]", "[None, None, 'x', 'y', None, ['b(y)']]"),
        kvdbTest("expired records leave top_keys", "[('set_at', 1, 'a', 'f', '1', 2), ('set_at', 1, 'a', 'g', '1', 2), ('set_at', 1, 'b', 'f', '1'), ('top_keys', 2), ('get_at', 3, 'b', 'f'), ('top_keys', 2)]", "[None, None, None, ['a(2)', 'b(1)'], '1', ['b(1)']]"),
        kvdbTest("levels 1 and 2 still work", "[('set', 'a', 'x', '1'), ('set', 'a', 'y', '2'), ('compare_and_set', 'a', 'x', '1', '3'), ('delete', 'a', 'y'), ('scan', 'a'), ('set', 'b', 'x', '0'), ('set', 'b', 'z', '0'), ('top_keys', 2)]", "[None, None, True, True, ['x(3)'], None, None, ['b(2)', 'a(1)']]", true),
        kvdbTest("TTL boundary is exclusive", "[('set_at', 10, 'k', 'a', 'x', 1), ('get_at', 10, 'k', 'a'), ('scan_at', 11, 'k'), ('compare_and_set_at', 11, 'k', 'a', 'x', 'y'), ('set_at', 12, 'k', 'a', 'new', 1), ('get_at', 12, 'k', 'a')]", "[None, 'x', [], False, None, 'new']", true),
        kvdbTest("prefix scan with mixed TTLs", "[('set_at', 1, 'u', 'tag_a', '1', 3), ('set_at', 2, 'u', 'tag_b', '2', 3), ('set_at', 3, 'u', 'name', 'x', 1), ('scan_by_prefix_at', 3, 'u', 'tag'), ('scan_by_prefix_at', 4, 'u', 'tag'), ('scan_at', 5, 'u')]", "[None, None, None, ['tag_a(1)', 'tag_b(2)'], ['tag_b(2)'], []]", true)
      ]
    },
    {
      title: "Level 4: backup and restore",
      spec: md(
        "Add backups. A backup copies the whole database at a moment in time; a restore brings that copy back.",
        "",
        "- `backup(timestamp) -> int`: save a copy of the database as it is at `timestamp` and return the number of records that exist at that time (records with at least one live field).",
        "- `restore(timestamp, timestamp_to_restore) -> bool`: find the latest backup taken at or before `timestamp_to_restore` and replace the entire database with it. Return `False` (and change nothing) if there is no such backup.",
        "",
        "TTLs are restored as remaining time, not as absolute times: a field that had `r` time units left when the backup was taken expires at `timestamp + r` after the restore. Fields without a TTL stay without one. Fields that had already expired at backup time are not restored.",
        "",
        "Restoring does not delete any backups, and everything from levels 1 to 3 must keep working on the restored data.",
        "",
        "```",
        "set_at(1, \"k\", \"a\", \"x\", 10)   (expires at 11)",
        "backup(4)                      -> 1      (7 left)",
        "delete_at(5, \"k\", \"a\")         -> True",
        "restore(20, 4)                 -> True   (now expires at 27)",
        "get_at(26, \"k\", \"a\")           -> \"x\"",
        "get_at(27, \"k\", \"a\")           -> None",
        "```"
      ),
      tests: [
        kvdbTest("backup counts live records", "[('set_at', 1, 'a', 'f', '1'), ('set_at', 2, 'b', 'f', '1', 3), ('set_at', 3, 'c', 'f', '1'), ('backup', 4), ('backup', 5)]", "[None, None, None, 3, 2]"),
        kvdbTest("restore replaces everything", "[('set_at', 1, 'a', 'f', '1'), ('backup', 2), ('set_at', 3, 'a', 'f', '2'), ('set_at', 4, 'b', 'f', '3'), ('restore', 5, 2), ('get_at', 6, 'a', 'f'), ('get_at', 7, 'b', 'f')]", "[None, 1, None, None, True, '1', None]"),
        kvdbTest("restore with remaining TTL", "[('set_at', 1, 'k', 'a', 'x', 10), ('backup', 4), ('delete_at', 5, 'k', 'a'), ('restore', 20, 4), ('get_at', 26, 'k', 'a'), ('get_at', 27, 'k', 'a')]", "[None, 1, True, True, 'x', None]"),
        kvdbTest("no backup to restore", "[('set_at', 5, 'k', 'a', 'x'), ('backup', 10), ('restore', 11, 9), ('get_at', 12, 'k', 'a')]", "[None, 1, False, 'x']"),
        kvdbTest("the latest backup at or before the time is used", "[('set_at', 1, 'k', 'a', 'v1'), ('backup', 2), ('set_at', 3, 'k', 'a', 'v2'), ('backup', 4), ('set_at', 5, 'k', 'a', 'v3'), ('backup', 6), ('restore', 7, 5), ('get_at', 8, 'k', 'a'), ('restore', 9, 2), ('get_at', 10, 'k', 'a'), ('restore', 11, 6), ('get_at', 12, 'k', 'a')]", "[None, 1, None, 1, None, 1, True, 'v2', True, 'v1', True, 'v3']"),
        kvdbTest("expired fields are not restored", "[('set_at', 1, 'k', 'a', 'x', 2), ('set_at', 1, 'k', 'b', 'y'), ('backup', 5), ('set_at', 6, 'k', 'a', 'z'), ('restore', 7, 5), ('scan_at', 8, 'k')]", "[None, None, 1, None, True, ['b(y)']]"),
        kvdbTest("earlier levels work on restored data", "[('set_at', 1, 'k', 'a', '1'), ('set_at', 1, 'k', 'b', '2', 100), ('set_at', 1, 'j', 'a', '3'), ('backup', 2), ('restore', 3, 2), ('compare_and_set', 'k', 'a', '1', '9'), ('scan', 'k'), ('top_keys', 2), ('delete_at', 4, 'j', 'a'), ('top_keys', 2)]", "[None, None, None, 2, True, True, ['a(9)', 'b(2)'], ['k(2)', 'j(1)'], True, ['k(2)']]"),
        kvdbTest("restoring twice from one backup", "[('set_at', 1, 'k', 'a', 'x', 5), ('backup', 3), ('restore', 10, 3), ('get_at', 12, 'k', 'a'), ('get_at', 13, 'k', 'a'), ('restore', 20, 3), ('get_at', 22, 'k', 'a'), ('backup', 23)]", "[None, 1, True, 'x', None, True, 'x', 0]", true),
        kvdbTest("an empty backup clears the database", "[('backup', 1), ('set_at', 2, 'k', 'a', 'x'), ('restore', 3, 1), ('get_at', 4, 'k', 'a'), ('top_keys', 5)]", "[0, None, True, None, []]", true),
        kvdbTest("restore keeps later backups", "[('set_at', 1, 'k', 'a', 'old'), ('backup', 2), ('set_at', 3, 'k', 'a', 'new'), ('backup', 4), ('restore', 5, 2), ('get_at', 6, 'k', 'a'), ('restore', 7, 4), ('get_at', 8, 'k', 'a')]", "[None, 1, None, 1, True, 'old', True, 'new']", true)
      ]
    }
  ],
  solution: KVDB_SOLUTION,
  solutionAtLevel2: KVDB_SOLUTION_L2
}

// ── Cloud file storage ──────────────────────────────────────────────────────────────────────────────────

const FILES_SOLUTION = `class CloudStorage:
    """A cloud file store that tracks file names, sizes, owners and per-user capacity."""

    ADMIN = 'admin'

    def __init__(self):
        self.files = {}       # name -> (size, owner)
        self.capacity = {}    # user_id -> capacity (admin is unlimited and not listed)
        self.backups = {}     # user_id -> {name: size}

    # ── internals ──────────────────────────────────────────────────────────
    def _used(self, user_id):
        return sum(size for size, owner in self.files.values() if owner == user_id)

    def _fits(self, user_id, extra):
        if user_id == self.ADMIN:
            return True
        return self._used(user_id) + extra <= self.capacity[user_id]

    def _owned(self, user_id):
        return {name: size for name, (size, owner) in self.files.items() if owner == user_id}

    # ── level 1 ────────────────────────────────────────────────────────────
    def add_file(self, name, size):
        if name in self.files or size < 0:
            return False
        self.files[name] = (size, self.ADMIN)
        return True

    def get_file_size(self, name):
        entry = self.files.get(name)
        return entry[0] if entry else None

    def delete_file(self, name):
        entry = self.files.pop(name, None)
        return entry[0] if entry else None

    def copy_file(self, source, dest):
        if source not in self.files or dest in self.files or source == dest:
            return False
        size, owner = self.files[source]
        if not self._fits(owner, size):
            return False
        self.files[dest] = (size, owner)
        return True

    # ── level 2 ────────────────────────────────────────────────────────────
    def find_file(self, prefix, suffix):
        found = [(name, size) for name, (size, _) in self.files.items() if name.startswith(prefix) and name.endswith(suffix)]
        found.sort(key=lambda item: (-item[1], item[0]))
        return [f'{name}({size})' for name, size in found]

    def total_size(self, prefix):
        return sum(size for name, (size, _) in self.files.items() if name.startswith(prefix))

    # ── level 3 ────────────────────────────────────────────────────────────
    def add_user(self, user_id, capacity):
        if user_id in self.capacity or user_id == self.ADMIN or capacity < 0:
            return False
        self.capacity[user_id] = capacity
        return True

    def add_file_by(self, user_id, name, size):
        if user_id not in self.capacity or name in self.files or size < 0 or not self._fits(user_id, size):
            return None
        self.files[name] = (size, user_id)
        return self.capacity[user_id] - self._used(user_id)

    def update_capacity(self, user_id, capacity):
        if user_id not in self.capacity or capacity < 0:
            return None
        self.capacity[user_id] = capacity
        owned = sorted(self._owned(user_id).items(), key=lambda item: (-item[1], item[0]))
        used = sum(size for _, size in owned)
        removed = 0
        for name, size in owned:
            if used <= capacity:
                break
            del self.files[name]
            used -= size
            removed += 1
        return removed

    def merge_user(self, user_id_1, user_id_2):
        if user_id_1 == user_id_2 or user_id_1 not in self.capacity or user_id_2 not in self.capacity:
            return None
        for name in self._owned(user_id_2):
            self.files[name] = (self.files[name][0], user_id_1)
        self.capacity[user_id_1] += self.capacity.pop(user_id_2)
        self.backups.pop(user_id_2, None)
        return self.capacity[user_id_1] - self._used(user_id_1)

    # ── level 4 ────────────────────────────────────────────────────────────
    def backup_user(self, user_id):
        if user_id not in self.capacity:
            return None
        self.backups[user_id] = self._owned(user_id)
        return len(self.backups[user_id])

    def restore_user(self, user_id):
        if user_id not in self.capacity:
            return None
        for name in self._owned(user_id):
            del self.files[name]
        restored = 0
        for name, size in sorted(self.backups.get(user_id, {}).items()):
            if name in self.files or not self._fits(user_id, size):
                continue
            self.files[name] = (size, user_id)
            restored += 1
        return restored
`

const FILES_SOLUTION_L2 = `class CloudStorage:
    """A cloud file store (levels 1 and 2 only)."""

    def __init__(self):
        self.files = {}

    def add_file(self, name, size):
        if name in self.files or size < 0:
            return False
        self.files[name] = size
        return True

    def get_file_size(self, name):
        return self.files.get(name)

    def delete_file(self, name):
        return self.files.pop(name, None)

    def copy_file(self, source, dest):
        if source not in self.files or dest in self.files or source == dest:
            return False
        self.files[dest] = self.files[source]
        return True

    def find_file(self, prefix, suffix):
        found = [(name, size) for name, size in self.files.items() if name.startswith(prefix) and name.endswith(suffix)]
        found.sort(key=lambda item: (-item[1], item[0]))
        return [f'{name}({size})' for name, size in found]

    def total_size(self, prefix):
        return sum(size for name, size in self.files.items() if name.startswith(prefix))
`

const filesTest = tester("CloudStorage")

const FILES: ProgressiveBuild = {
  id: "b-files",
  title: "Cloud file storage",
  className: "CloudStorage",
  minutes: 90,
  intro: "Build a small cloud file store as one Python class, `CloudStorage`. Files are identified by their full name, a string such as `\"/docs/q1/report.pdf\"`, and have an int size in bytes; no file contents are stored. Each test creates one `CloudStorage()` and replays a list of operations with `play(CloudStorage, ops)`, comparing the list of return values. Levels unlock one at a time: keep every earlier level passing as you extend the class.",
  starterCode: `class CloudStorage:
    """A cloud file store that tracks file names and sizes."""

    def __init__(self):
        pass
`,
  levels: [
    {
      title: "Level 1: files",
      spec: md(
        "Implement the basic file operations.",
        "",
        "- `add_file(name, size) -> bool`: add a file. Return `False` (and change nothing) if a file with that name already exists or `size < 0`.",
        "- `get_file_size(name) -> int | None`: the size, or `None` if there is no such file.",
        "- `delete_file(name) -> int | None`: delete the file and return its size, or `None` if there is no such file.",
        "- `copy_file(source, dest) -> bool`: create `dest` with the same size as `source`. Return `False` if `source` does not exist, `dest` already exists, or the names are the same.",
        "",
        "Names are compared exactly (case-sensitive). Do not raise for bad input.",
        "",
        "```",
        "add_file(\"/a.txt\", 100)           -> True",
        "add_file(\"/a.txt\", 5)             -> False",
        "copy_file(\"/a.txt\", \"/b.txt\")     -> True",
        "get_file_size(\"/b.txt\")           -> 100",
        "delete_file(\"/a.txt\")             -> 100",
        "get_file_size(\"/a.txt\")           -> None",
        "```"
      ),
      tests: [
        filesTest("add and get size", "[('add_file', '/a.txt', 100), ('add_file', '/docs/b.txt', 0), ('get_file_size', '/a.txt'), ('get_file_size', '/docs/b.txt'), ('get_file_size', '/c.txt')]", "[True, True, 100, 0, None]"),
        filesTest("duplicate and negative sizes are refused", "[('add_file', '/a', 10), ('add_file', '/a', 20), ('add_file', '/b', -1), ('get_file_size', '/a'), ('get_file_size', '/b')]", "[True, False, False, 10, None]"),
        filesTest("delete returns the size", "[('add_file', '/a', 42), ('delete_file', '/a'), ('delete_file', '/a'), ('get_file_size', '/a'), ('add_file', '/a', 7), ('get_file_size', '/a')]", "[True, 42, None, None, True, 7]"),
        filesTest("copy", "[('add_file', '/a', 100), ('copy_file', '/a', '/b'), ('get_file_size', '/b'), ('delete_file', '/a'), ('get_file_size', '/b')]", "[True, True, 100, 100, 100]"),
        filesTest("copy failures", "[('add_file', '/a', 1), ('add_file', '/b', 2), ('copy_file', '/missing', '/c'), ('copy_file', '/a', '/b'), ('copy_file', '/a', '/a'), ('get_file_size', '/b')]", "[True, True, False, False, False, 2]"),
        filesTest("names are case-sensitive", "[('add_file', '/Read.me', 5), ('add_file', '/read.me', 6), ('get_file_size', '/READ.ME'), ('get_file_size', '/read.me')]", "[True, True, None, 6]"),
        filesTest("a zero-byte file is still a file", "[('add_file', '/empty', 0), ('delete_file', '/empty'), ('delete_file', '/empty')]", "[True, 0, None]"),
        filesTest("copy of a copy", "[('add_file', '/x', 9), ('copy_file', '/x', '/y'), ('copy_file', '/y', '/z'), ('delete_file', '/y'), ('copy_file', '/y', '/w'), ('get_file_size', '/z')]", "[True, True, True, 9, False, 9]", true),
        filesTest("a longer session", "[('add_file', '/a', 3), ('add_file', '/b', 4), ('delete_file', '/a'), ('add_file', '/b', 5), ('copy_file', '/b', '/a'), ('get_file_size', '/a'), ('delete_file', '/b'), ('get_file_size', '/b')]", "[True, True, 3, False, True, 4, 4, None]", true)
      ]
    },
    {
      title: "Level 2: search and totals",
      spec: md(
        "Add searching and totals.",
        "",
        "- `find_file(prefix, suffix) -> list[str]`: every file whose name starts with `prefix` and ends with `suffix`, formatted `\"<name>(<size>)\"`. Sort by size, largest first; break ties by name, ascending. Return `[]` if nothing matches. An empty prefix or suffix matches every name.",
        "- `total_size(prefix) -> int`: the sum of the sizes of every file whose name starts with `prefix` (0 if none).",
        "",
        "```",
        "add_file(\"/img/a.png\", 300); add_file(\"/img/b.png\", 300); add_file(\"/img/c.jpg\", 900)",
        "find_file(\"/img/\", \".png\")  -> [\"/img/a.png(300)\", \"/img/b.png(300)\"]",
        "total_size(\"/img/\")         -> 1500",
        "```"
      ),
      tests: [
        filesTest("find by prefix and suffix", "[('add_file', '/img/a.png', 300), ('add_file', '/img/b.png', 300), ('add_file', '/img/c.jpg', 900), ('add_file', '/doc/d.png', 50), ('find_file', '/img/', '.png'), ('find_file', '/img/', '')]", "[True, True, True, True, ['/img/a.png(300)', '/img/b.png(300)'], ['/img/c.jpg(900)', '/img/a.png(300)', '/img/b.png(300)']]"),
        filesTest("largest first, then name", "[('add_file', '/z', 5), ('add_file', '/a', 5), ('add_file', '/m', 10), ('add_file', '/b', 1), ('find_file', '/', '')]", "[True, True, True, True, ['/m(10)', '/a(5)', '/z(5)', '/b(1)']]"),
        filesTest("no match", "[('add_file', '/a.txt', 1), ('find_file', '/b', ''), ('find_file', '', '.pdf'), ('find_file', '/a.txt', '/a.txt')]", "[True, [], [], ['/a.txt(1)']]"),
        filesTest("total size", "[('add_file', '/img/a', 300), ('add_file', '/img/b', 200), ('add_file', '/imgs/c', 1000), ('total_size', '/img/'), ('total_size', '/img'), ('total_size', '/none')]", "[True, True, True, 500, 1500, 0]"),
        filesTest("search sees deletes and copies", "[('add_file', '/r/a.csv', 10), ('copy_file', '/r/a.csv', '/r/b.csv'), ('delete_file', '/r/a.csv'), ('add_file', '/r/c.csv', 20), ('find_file', '/r/', '.csv'), ('total_size', '/r/')]", "[True, True, 10, True, ['/r/c.csv(20)', '/r/b.csv(10)'], 30]"),
        filesTest("prefix and suffix may overlap", "[('add_file', '/ab', 1), ('add_file', '/a', 2), ('find_file', '/a', 'b'), ('find_file', '/ab', 'b'), ('find_file', '/a', '/a')]", "[True, True, ['/ab(1)'], ['/ab(1)'], ['/a(2)']]"),
        filesTest("totals with level 1 mixed in", "[('add_file', '/p/x', 10), ('add_file', '/p/x', 99), ('add_file', '/p/y', -3), ('copy_file', '/p/x', '/q/x'), ('total_size', '/'), ('total_size', '/p/'), ('find_file', '', 'x')]", "[True, False, False, True, 20, 10, ['/p/x(10)', '/q/x(10)']]", true),
        filesTest("zero-size files are listed last", "[('add_file', '/b', 0), ('add_file', '/a', 0), ('add_file', '/c', 2), ('find_file', '/', ''), ('total_size', '')]", "[True, True, True, ['/c(2)', '/a(0)', '/b(0)'], 2]", true)
      ]
    },
    {
      title: "Level 3: users and capacity",
      spec: md(
        "Add users with storage capacity limits.",
        "",
        "- `add_user(user_id, capacity) -> bool`: add a user who may store at most `capacity` bytes in total. Return `False` if the user already exists, `user_id` is `\"admin\"`, or `capacity < 0`.",
        "- `add_file_by(user_id, name, size) -> int | None`: add a file owned by the user and return the user's remaining capacity. Return `None` (and change nothing) if the user does not exist, the name is taken, `size < 0`, or the file would take the user over capacity.",
        "- `update_capacity(user_id, capacity) -> int | None`: set a new capacity. If the user's files no longer fit, delete their largest files (largest size first, ties by name ascending) until they do. Return the number of files deleted, or `None` if the user does not exist or `capacity < 0`.",
        "- `merge_user(user_id_1, user_id_2) -> int | None`: move every file and the capacity of user 2 to user 1, then remove user 2. Return user 1's remaining capacity, or `None` if the ids are the same or either user does not exist.",
        "",
        "Ownership rules for the level 1 and 2 methods:",
        "",
        "- Files added with `add_file` belong to the `\"admin\"` user, who has no capacity limit.",
        "- `delete_file` frees the owner's capacity.",
        "- `copy_file` gives the copy the same owner as the source, and returns `False` if the copy would take that owner over capacity.",
        "",
        "```",
        "add_user(\"u1\", 100)                    -> True",
        "add_file_by(\"u1\", \"/u1/a\", 60)         -> 40",
        "add_file_by(\"u1\", \"/u1/b\", 50)         -> None",
        "copy_file(\"/u1/a\", \"/u1/c\")            -> False",
        "update_capacity(\"u1\", 10)              -> 1",
        "```"
      ),
      tests: [
        filesTest("add users and files by user", "[('add_user', 'u1', 100), ('add_user', 'u1', 50), ('add_file_by', 'u1', '/u1/a', 60), ('add_file_by', 'u1', '/u1/b', 50), ('add_file_by', 'u1', '/u1/b', 40), ('get_file_size', '/u1/b')]", "[True, False, 40, None, 0, 40]"),
        filesTest("add_file_by failures", "[('add_user', 'u', 10), ('add_file', '/taken', 1), ('add_file_by', 'nobody', '/x', 1), ('add_file_by', 'u', '/taken', 1), ('add_file_by', 'u', '/neg', -1), ('add_file_by', 'u', '/big', 11), ('add_file_by', 'u', '/fits', 10)]", "[True, True, None, None, None, None, 0]"),
        filesTest("the admin user is reserved and unlimited", "[('add_user', 'admin', 10), ('add_user', 'u', -1), ('add_file', '/huge', 10000000), ('copy_file', '/huge', '/huge2'), ('total_size', '/huge')]", "[False, False, True, True, 20000000]"),
        filesTest("delete frees capacity", "[('add_user', 'u', 50), ('add_file_by', 'u', '/a', 30), ('add_file_by', 'u', '/b', 30), ('delete_file', '/a'), ('add_file_by', 'u', '/b', 30)]", "[True, 20, None, 30, 20]"),
        filesTest("copies count against the owner", "[('add_user', 'u', 100), ('add_file_by', 'u', '/a', 40), ('copy_file', '/a', '/b'), ('copy_file', '/a', '/c'), ('add_file_by', 'u', '/d', 20), ('add_file_by', 'u', '/e', 0)]", "[True, 60, True, False, 0, 0]"),
        filesTest("lowering capacity deletes the largest files", "[('add_user', 'u', 100), ('add_file_by', 'u', '/c', 30), ('add_file_by', 'u', '/a', 30), ('add_file_by', 'u', '/b', 20), ('add_file_by', 'u', '/d', 10), ('update_capacity', 'u', 45), ('find_file', '/', ''), ('update_capacity', 'u', 500), ('update_capacity', 'x', 5)]", "[True, 70, 40, 20, 10, 2, ['/b(20)', '/d(10)'], 0, None]"),
        filesTest("merge users", "[('add_user', 'a', 100), ('add_user', 'b', 50), ('add_file_by', 'a', '/a1', 70), ('add_file_by', 'b', '/b1', 40), ('merge_user', 'a', 'b'), ('add_file_by', 'b', '/b2', 1), ('add_file_by', 'a', '/a2', 40), ('add_user', 'b', 5)]", "[True, True, 30, 10, 40, None, 0, True]"),
        filesTest("invalid merges", "[('add_user', 'a', 10), ('merge_user', 'a', 'a'), ('merge_user', 'a', 'z'), ('merge_user', 'z', 'a'), ('update_capacity', 'a', -1)]", "[True, None, None, None, None]"),
        filesTest("levels 1 and 2 still work", "[('add_file', '/x/1', 5), ('add_file', '/x/2', 7), ('copy_file', '/x/1', '/x/3'), ('delete_file', '/x/2'), ('find_file', '/x/', ''), ('total_size', '/x'), ('add_file', '/x/1', 1)]", "[True, True, True, 7, ['/x/1(5)', '/x/3(5)'], 10, False]", true),
        filesTest("a merged user keeps freeing space", "[('add_user', 'a', 10), ('add_user', 'b', 10), ('add_file_by', 'b', '/b', 10), ('merge_user', 'a', 'b'), ('update_capacity', 'a', 5), ('get_file_size', '/b'), ('add_file_by', 'a', '/c', 5)]", "[True, True, 0, 10, 1, None, 0]", true),
        filesTest("update_capacity tie by name", "[('add_user', 'u', 30), ('add_file_by', 'u', '/y', 10), ('add_file_by', 'u', '/x', 10), ('add_file_by', 'u', '/z', 10), ('update_capacity', 'u', 15), ('find_file', '', ''), ('update_capacity', 'u', 0), ('find_file', '', '')]", "[True, 20, 10, 0, 2, ['/z(10)'], 1, []]", true)
      ]
    },
    {
      title: "Level 4: backup and restore",
      spec: md(
        "Add per-user backups. A backup records which files a user has and their sizes.",
        "",
        "- `backup_user(user_id) -> int | None`: save the list of the user's files and their sizes, replacing that user's previous backup. Return the number of files saved, or `None` if the user does not exist.",
        "- `restore_user(user_id) -> int | None`: delete every file the user currently owns, then re-create the files from the user's latest backup, going through them in name order. A file is skipped if its name is now used by another user's file, or if it would take the user over their current capacity. Return the number of files restored, or `None` if the user does not exist. With no backup, the user's files are deleted and the result is 0.",
        "",
        "Interaction with level 3:",
        "",
        "- `merge_user` discards user 2's backup; user 1's backup is unchanged.",
        "- A user removed by a merge has no backup if the id is added again later.",
        "",
        "Everything from levels 1 to 3 must keep working.",
        "",
        "```",
        "add_user(\"u\", 100); add_file_by(\"u\", \"/a\", 10); add_file_by(\"u\", \"/b\", 20)",
        "backup_user(\"u\")          -> 2",
        "delete_file(\"/a\")         -> 10",
        "add_file_by(\"u\", \"/c\", 5) -> 75",
        "restore_user(\"u\")         -> 2      (/a and /b are back, /c is gone)",
        "```"
      ),
      tests: [
        filesTest("backup and restore", "[('add_user', 'u', 100), ('add_file_by', 'u', '/a', 10), ('add_file_by', 'u', '/b', 20), ('backup_user', 'u'), ('delete_file', '/a'), ('add_file_by', 'u', '/c', 5), ('restore_user', 'u'), ('find_file', '/', '')]", "[True, 90, 70, 2, 10, 75, 2, ['/b(20)', '/a(10)']]"),
        filesTest("unknown users", "[('backup_user', 'x'), ('restore_user', 'x'), ('add_user', 'x', 1), ('restore_user', 'x')]", "[None, None, True, 0]"),
        filesTest("restore without a backup deletes the files", "[('add_user', 'u', 50), ('add_file_by', 'u', '/a', 10), ('add_file', '/admin', 1), ('restore_user', 'u'), ('find_file', '', '')]", "[True, 40, True, 0, ['/admin(1)']]"),
        filesTest("a taken name is skipped", "[('add_user', 'u', 100), ('add_user', 'v', 100), ('add_file_by', 'u', '/a', 10), ('add_file_by', 'u', '/b', 10), ('backup_user', 'u'), ('delete_file', '/a'), ('add_file_by', 'v', '/a', 1), ('restore_user', 'u'), ('find_file', '', '')]", "[True, True, 90, 80, 2, 10, 99, 1, ['/b(10)', '/a(1)']]"),
        filesTest("restore respects the current capacity", "[('add_user', 'u', 100), ('add_file_by', 'u', '/c', 40), ('add_file_by', 'u', '/a', 30), ('add_file_by', 'u', '/b', 20), ('backup_user', 'u'), ('update_capacity', 'u', 60), ('restore_user', 'u'), ('find_file', '', ''), ('add_file_by', 'u', '/d', 11)]", "[True, 60, 30, 10, 3, 1, 2, ['/a(30)', '/b(20)'], None]"),
        filesTest("a new backup replaces the old one", "[('add_user', 'u', 100), ('add_file_by', 'u', '/a', 1), ('backup_user', 'u'), ('add_file_by', 'u', '/b', 2), ('backup_user', 'u'), ('delete_file', '/a'), ('delete_file', '/b'), ('restore_user', 'u'), ('total_size', '/')]", "[True, 99, 1, 97, 2, 1, 2, 2, 3]"),
        filesTest("merge discards the second backup", "[('add_user', 'a', 100), ('add_user', 'b', 100), ('add_file_by', 'a', '/a', 5), ('add_file_by', 'b', '/b', 5), ('backup_user', 'a'), ('backup_user', 'b'), ('merge_user', 'a', 'b'), ('restore_user', 'a'), ('find_file', '', ''), ('add_user', 'b', 10), ('restore_user', 'b')]", "[True, True, 95, 95, 1, 1, 190, 1, ['/a(5)'], True, 0]"),
        filesTest("restored files sizes are the backed-up sizes", "[('add_user', 'u', 100), ('add_file_by', 'u', '/a', 10), ('backup_user', 'u'), ('delete_file', '/a'), ('add_file_by', 'u', '/a', 90), ('restore_user', 'u'), ('get_file_size', '/a'), ('add_file_by', 'u', '/b', 90)]", "[True, 90, 1, 10, 10, 1, 10, 0]", true),
        filesTest("earlier levels after a restore", "[('add_user', 'u', 20), ('add_file_by', 'u', '/u/a', 10), ('backup_user', 'u'), ('add_file', '/pub/x', 3), ('restore_user', 'u'), ('copy_file', '/u/a', '/u/b'), ('copy_file', '/u/a', '/u/c'), ('find_file', '/', ''), ('total_size', '/u/')]", "[True, 10, 1, True, 1, True, False, ['/u/a(10)', '/u/b(10)', '/pub/x(3)'], 20]", true),
        filesTest("backup of an empty user", "[('add_user', 'u', 10), ('backup_user', 'u'), ('add_file_by', 'u', '/a', 3), ('restore_user', 'u'), ('get_file_size', '/a')]", "[True, 0, 7, 0, None]", true)
      ]
    }
  ],
  solution: FILES_SOLUTION,
  solutionAtLevel2: FILES_SOLUTION_L2
}

// ── Task manager ────────────────────────────────────────────────────────────────────────────────────────

const TASKS_SOLUTION = `class TaskManager:
    """Tasks with priorities, assigned to users for a limited time."""

    def __init__(self):
        self.tasks = {}        # task_id -> [name, priority]
        self.count = 0
        self.quota = {}        # user_id -> quota
        self.assignments = []  # dicts: task, user, start, finish, completed_at, in assignment order
        self.done = set()      # completed task ids
        self.completions = {}  # user_id -> [task_id] in completion order

    # ── internals ──────────────────────────────────────────────────────────
    @staticmethod
    def _number(task_id):
        return int(task_id.split('_')[1])

    def _active(self, timestamp):
        return [
            a for a in self.assignments
            if a['task'] in self.tasks and a['completed_at'] is None and a['start'] <= timestamp < a['finish']
        ]

    # ── level 1 ────────────────────────────────────────────────────────────
    def add_task(self, name, priority):
        if not name or priority < 1:
            return None
        self.count += 1
        task_id = f'task_{self.count}'
        self.tasks[task_id] = [name, priority]
        return task_id

    def update_task(self, task_id, name, priority):
        if task_id not in self.tasks or not name or priority < 1:
            return False
        self.tasks[task_id] = [name, priority]
        return True

    def get_task(self, task_id):
        task = self.tasks.get(task_id)
        return tuple(task) if task else None

    def delete_task(self, task_id):
        if task_id not in self.tasks:
            return False
        del self.tasks[task_id]
        for completed in self.completions.values():
            if task_id in completed:
                completed.remove(task_id)
        return True

    # ── level 2 ────────────────────────────────────────────────────────────
    def search_tasks(self, name_filter, max_results):
        if max_results <= 0:
            return []
        needle = name_filter.lower()
        found = [tid for tid, (name, _) in self.tasks.items() if needle in name.lower()]
        found.sort(key=lambda tid: (-self.tasks[tid][1], self.tasks[tid][0], self._number(tid)))
        return found[:max_results]

    def count_by_priority(self):
        counts = {}
        for _, priority in self.tasks.values():
            counts[priority] = counts.get(priority, 0) + 1
        return [f'{priority}:{counts[priority]}' for priority in sorted(counts, reverse=True)]

    # ── level 3 ────────────────────────────────────────────────────────────
    def add_user(self, timestamp, user_id, quota):
        if user_id in self.quota or quota < 1:
            return False
        self.quota[user_id] = quota
        self.completions[user_id] = []
        return True

    def assign_task(self, timestamp, task_id, user_id, finish_time):
        if task_id not in self.tasks or user_id not in self.quota or task_id in self.done:
            return False
        if finish_time <= timestamp:
            return False
        active = self._active(timestamp)
        if any(a['task'] == task_id for a in active):
            return False
        if sum(a['user'] == user_id for a in active) >= self.quota[user_id]:
            return False
        self.assignments.append(
            {'task': task_id, 'user': user_id, 'start': timestamp, 'finish': finish_time, 'completed_at': None}
        )
        return True

    def get_user_tasks(self, timestamp, user_id):
        if user_id not in self.quota:
            return None
        mine = [a for a in self._active(timestamp) if a['user'] == user_id]
        mine.sort(key=lambda a: (a['finish'], self._number(a['task'])))
        return [a['task'] for a in mine]

    # ── level 4 ────────────────────────────────────────────────────────────
    def complete_task(self, timestamp, task_id, user_id):
        for a in self._active(timestamp):
            if a['task'] == task_id and a['user'] == user_id:
                a['completed_at'] = timestamp
                self.done.add(task_id)
                self.completions[user_id].append(task_id)
                return True
        return False

    def get_overdue_assignments(self, timestamp, user_id):
        if user_id not in self.quota:
            return None
        missed = [
            (a['finish'], i, a['task']) for i, a in enumerate(self.assignments)
            if a['user'] == user_id and a['task'] in self.tasks and a['completed_at'] is None and a['finish'] <= timestamp
        ]
        return [task_id for _, _, task_id in sorted(missed)]

    def get_completed(self, user_id):
        if user_id not in self.quota:
            return None
        return list(self.completions[user_id])
`

const TASKS_SOLUTION_L2 = `class TaskManager:
    """Tasks with priorities (levels 1 and 2 only)."""

    def __init__(self):
        self.tasks = {}
        self.count = 0

    def add_task(self, name, priority):
        if not name or priority < 1:
            return None
        self.count += 1
        task_id = f'task_{self.count}'
        self.tasks[task_id] = (name, priority)
        return task_id

    def update_task(self, task_id, name, priority):
        if task_id not in self.tasks or not name or priority < 1:
            return False
        self.tasks[task_id] = (name, priority)
        return True

    def get_task(self, task_id):
        return self.tasks.get(task_id)

    def delete_task(self, task_id):
        return self.tasks.pop(task_id, None) is not None

    def search_tasks(self, name_filter, max_results):
        if max_results <= 0:
            return []
        found = [tid for tid, (name, _) in self.tasks.items() if name_filter.lower() in name.lower()]
        found.sort(key=lambda tid: (-self.tasks[tid][1], self.tasks[tid][0], int(tid[5:])))
        return found[:max_results]

    def count_by_priority(self):
        counts = {}
        for _, priority in self.tasks.values():
            counts[priority] = counts.get(priority, 0) + 1
        return [f'{p}:{counts[p]}' for p in sorted(counts, reverse=True)]
`

const tasksTest = tester("TaskManager")

const TASKS: ProgressiveBuild = {
  id: "b-tasks",
  title: "Task manager",
  className: "TaskManager",
  minutes: 90,
  intro: "Build a small task manager as one Python class, `TaskManager`. Tasks have a name and an int priority (higher is more important); later they are assigned to users for a limited time. Each test creates one `TaskManager()` and replays a list of operations with `play(TaskManager, ops)`, comparing the list of return values. Levels unlock one at a time: keep every earlier level passing as you extend the class.",
  starterCode: `class TaskManager:
    """Tasks with priorities, assigned to users for a limited time."""

    def __init__(self):
        pass
`,
  levels: [
    {
      title: "Level 1: tasks",
      spec: md(
        "Implement the basic task operations.",
        "",
        "- `add_task(name, priority) -> str | None`: create a task and return its id. Ids are `\"task_1\"`, `\"task_2\"`, ... in creation order. Return `None` if `name` is empty or `priority < 1`; a failed call does not use up an id.",
        "- `update_task(task_id, name, priority) -> bool`: replace the task's name and priority. Return `False` (and change nothing) if the task does not exist, `name` is empty or `priority < 1`.",
        "- `get_task(task_id) -> tuple | None`: `(name, priority)`, or `None` if the task does not exist.",
        "- `delete_task(task_id) -> bool`: `True` if the task existed. Ids of deleted tasks are never reused.",
        "",
        "```",
        "add_task(\"write spec\", 3)            -> \"task_1\"",
        "add_task(\"\", 3)                      -> None",
        "add_task(\"review\", 5)                -> \"task_2\"",
        "update_task(\"task_1\", \"spec v2\", 4)  -> True",
        "get_task(\"task_1\")                   -> (\"spec v2\", 4)",
        "delete_task(\"task_2\")                -> True",
        "```"
      ),
      tests: [
        tasksTest("add and get", "[('add_task', 'write spec', 3), ('add_task', 'review', 5), ('get_task', 'task_1'), ('get_task', 'task_2'), ('get_task', 'task_3')]", "['task_1', 'task_2', ('write spec', 3), ('review', 5), None]"),
        tasksTest("invalid adds use no id", "[('add_task', '', 3), ('add_task', 'x', 0), ('add_task', 'x', -2), ('add_task', 'ok', 1), ('get_task', 'task_1')]", "[None, None, None, 'task_1', ('ok', 1)]"),
        tasksTest("update", "[('add_task', 'a', 1), ('update_task', 'task_1', 'b', 9), ('get_task', 'task_1'), ('update_task', 'task_1', '', 9), ('update_task', 'task_1', 'c', 0), ('update_task', 'task_7', 'c', 1), ('get_task', 'task_1')]", "['task_1', True, ('b', 9), False, False, False, ('b', 9)]"),
        tasksTest("delete", "[('add_task', 'a', 1), ('add_task', 'b', 2), ('delete_task', 'task_1'), ('delete_task', 'task_1'), ('get_task', 'task_1'), ('get_task', 'task_2')]", "['task_1', 'task_2', True, False, None, ('b', 2)]"),
        tasksTest("ids are never reused", "[('add_task', 'a', 1), ('delete_task', 'task_1'), ('add_task', 'b', 1), ('get_task', 'task_2'), ('update_task', 'task_1', 'z', 1)]", "['task_1', True, 'task_2', ('b', 1), False]"),
        tasksTest("same name twice is fine", "[('add_task', 'same', 2), ('add_task', 'same', 2), ('get_task', 'task_1'), ('get_task', 'task_2')]", "['task_1', 'task_2', ('same', 2), ('same', 2)]"),
        tasksTest("many tasks", "[('add_task', 't', 1), ('add_task', 't', 2), ('add_task', 't', 3), ('add_task', 't', 4), ('add_task', 't', 5), ('add_task', 't', 6), ('add_task', 't', 7), ('add_task', 't', 8), ('add_task', 't', 9), ('add_task', 't', 10), ('add_task', 't', 11), ('get_task', 'task_11'), ('get_task', 'task_1')]", "['task_1', 'task_2', 'task_3', 'task_4', 'task_5', 'task_6', 'task_7', 'task_8', 'task_9', 'task_10', 'task_11', ('t', 11), ('t', 1)]", true),
        tasksTest("update after delete", "[('add_task', 'a', 1), ('delete_task', 'task_1'), ('update_task', 'task_1', 'b', 2), ('get_task', 'task_1'), ('delete_task', 'task_9')]", "['task_1', True, False, None, False]", true)
      ]
    },
    {
      title: "Level 2: search and summary",
      spec: md(
        "Add searching and a priority summary.",
        "",
        "- `search_tasks(name_filter, max_results) -> list[str]`: ids of tasks whose name contains `name_filter`, ignoring case. Return at most `max_results` ids (`[]` if `max_results <= 0`).",
        "- `count_by_priority() -> list[str]`: one entry per priority that at least one task has, formatted `\"<priority>:<count>\"`, highest priority first.",
        "",
        "Search results are sorted by:",
        "",
        "1. priority, highest first;",
        "2. then name, ascending (plain string comparison, case-sensitive);",
        "3. then task number, ascending, comparing numbers (so `task_9` comes before `task_10`).",
        "",
        "```",
        "add_task(\"Fix login\", 2)    -> \"task_1\"",
        "add_task(\"fix logout\", 5)   -> \"task_2\"",
        "add_task(\"Docs\", 5)         -> \"task_3\"",
        "search_tasks(\"fix\", 10)     -> [\"task_2\", \"task_1\"]",
        "count_by_priority()         -> [\"5:2\", \"2:1\"]",
        "```"
      ),
      tests: [
        tasksTest("search ignores case", "[('add_task', 'Fix login', 2), ('add_task', 'fix logout', 5), ('add_task', 'Docs', 5), ('search_tasks', 'fix', 10), ('search_tasks', 'LOG', 10), ('search_tasks', 'zzz', 10)]", "['task_1', 'task_2', 'task_3', ['task_2', 'task_1'], ['task_2', 'task_1'], []]"),
        tasksTest("priority, then name, then number", "[('add_task', 'b', 3), ('add_task', 'a', 3), ('add_task', 'c', 7), ('add_task', 'a', 3), ('search_tasks', '', 10)]", "['task_1', 'task_2', 'task_3', 'task_4', ['task_3', 'task_2', 'task_4', 'task_1']]"),
        tasksTest("task numbers compare as numbers", "[('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('search_tasks', 'x', 3), ('delete_task', 'task_1'), ('search_tasks', 'x', 2)]", "['task_1', 'task_2', 'task_3', 'task_4', 'task_5', 'task_6', 'task_7', 'task_8', 'task_9', 'task_10', ['task_1', 'task_2', 'task_3'], True, ['task_2', 'task_3']]"),
        tasksTest("max results", "[('add_task', 'a', 1), ('add_task', 'b', 2), ('add_task', 'c', 3), ('search_tasks', '', 2), ('search_tasks', '', 0), ('search_tasks', '', -1)]", "['task_1', 'task_2', 'task_3', ['task_3', 'task_2'], [], []]"),
        tasksTest("names compare case-sensitively when sorting", "[('add_task', 'beta', 4), ('add_task', 'Beta', 4), ('add_task', 'alpha', 4), ('search_tasks', 'a', 5)]", "['task_1', 'task_2', 'task_3', ['task_2', 'task_3', 'task_1']]"),
        tasksTest("count by priority", "[('add_task', 'a', 2), ('add_task', 'b', 5), ('add_task', 'c', 2), ('add_task', 'd', 10), ('count_by_priority',), ('delete_task', 'task_2'), ('count_by_priority',)]", "['task_1', 'task_2', 'task_3', 'task_4', ['10:1', '5:1', '2:2'], True, ['10:1', '2:2']]"),
        tasksTest("search sees updates", "[('add_task', 'old name', 1), ('add_task', 'other', 2), ('update_task', 'task_1', 'new name', 9), ('search_tasks', 'name', 5), ('search_tasks', 'old', 5), ('search_tasks', '', 5)]", "['task_1', 'task_2', True, ['task_1'], [], ['task_1', 'task_2']]"),
        tasksTest("empty manager", "[('count_by_priority',), ('search_tasks', '', 5)]", "[[], []]", true),
        tasksTest("level 1 with search", "[('add_task', 'Ship it', 4), ('add_task', '', 4), ('add_task', 'ship docs', 4), ('update_task', 'task_2', 'Ship docs', 4), ('search_tasks', 'SHIP', 1), ('get_task', 'task_3'), ('count_by_priority',)]", "['task_1', None, 'task_2', True, ['task_2'], None, ['4:2']]", true)
      ]
    },
    {
      title: "Level 3: users, quotas and time",
      spec: md(
        "Add users and time-bounded assignments. All new methods take an int `timestamp` first; timestamps never decrease.",
        "",
        "- `add_user(timestamp, user_id, quota) -> bool`: add a user who may have at most `quota` active assignments at once. Return `False` if the user already exists or `quota < 1`.",
        "- `assign_task(timestamp, task_id, user_id, finish_time) -> bool`: assign the task to the user. The assignment is active for `timestamp <= t < finish_time`. Return `False` if the task or user does not exist, `finish_time <= timestamp`, the user already has `quota` active assignments at `timestamp`, or the task already has an active assignment (to anyone).",
        "- `get_user_tasks(timestamp, user_id) -> list[str] | None`: ids of the user's active assignments at `timestamp`, sorted by `finish_time` ascending, then task number ascending. `None` if the user does not exist.",
        "",
        "Assignments end on their own at `finish_time`, which frees the quota and lets the task be assigned again. Deleting a task ends its assignments. Level 1 and 2 methods keep their behaviour; updating a task does not affect its assignments.",
        "",
        "```",
        "add_user(1, \"ana\", 1)                  -> True",
        "assign_task(2, \"task_1\", \"ana\", 10)    -> True",
        "assign_task(3, \"task_2\", \"ana\", 10)    -> False   (quota)",
        "get_user_tasks(9, \"ana\")               -> [\"task_1\"]",
        "get_user_tasks(10, \"ana\")              -> []",
        "assign_task(10, \"task_2\", \"ana\", 20)   -> True",
        "```"
      ),
      tests: [
        tasksTest("assign and list", "[('add_task', 'a', 1), ('add_task', 'b', 1), ('add_user', 1, 'ana', 2), ('assign_task', 2, 'task_1', 'ana', 10), ('assign_task', 3, 'task_2', 'ana', 6), ('get_user_tasks', 4, 'ana'), ('get_user_tasks', 7, 'ana'), ('get_user_tasks', 10, 'ana')]", "['task_1', 'task_2', True, True, True, ['task_2', 'task_1'], ['task_1'], []]"),
        tasksTest("quota is checked against active assignments", "[('add_task', 'a', 1), ('add_task', 'b', 1), ('add_user', 1, 'ana', 1), ('assign_task', 2, 'task_1', 'ana', 10), ('assign_task', 3, 'task_2', 'ana', 10), ('assign_task', 10, 'task_2', 'ana', 20), ('get_user_tasks', 11, 'ana')]", "['task_1', 'task_2', True, True, False, True, ['task_2']]"),
        tasksTest("a task has one active assignment", "[('add_task', 'a', 1), ('add_user', 1, 'ana', 5), ('add_user', 2, 'bo', 5), ('assign_task', 3, 'task_1', 'ana', 8), ('assign_task', 4, 'task_1', 'bo', 9), ('assign_task', 5, 'task_1', 'ana', 9), ('assign_task', 8, 'task_1', 'bo', 9), ('get_user_tasks', 8, 'bo')]", "['task_1', True, True, True, False, False, True, ['task_1']]"),
        tasksTest("invalid assignments", "[('add_task', 'a', 1), ('add_user', 1, 'ana', 1), ('add_user', 2, 'ana', 3), ('add_user', 3, 'zed', 0), ('assign_task', 4, 'task_9', 'ana', 9), ('assign_task', 5, 'task_1', 'nobody', 9), ('assign_task', 6, 'task_1', 'ana', 6), ('assign_task', 7, 'task_1', 'ana', 8)]", "['task_1', True, False, False, False, False, False, True]"),
        tasksTest("sorted by finish time, then task number", "[('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_task', 'x', 1), ('add_user', 1, 'u', 5), ('assign_task', 2, 'task_11', 'u', 50), ('assign_task', 3, 'task_2', 'u', 50), ('assign_task', 4, 'task_5', 'u', 20), ('get_user_tasks', 5, 'u'), ('get_user_tasks', 6, 'nobody')]", "['task_1', 'task_2', 'task_3', 'task_4', 'task_5', 'task_6', 'task_7', 'task_8', 'task_9', 'task_10', 'task_11', True, True, True, True, ['task_5', 'task_2', 'task_11'], None]"),
        tasksTest("deleting a task ends its assignment", "[('add_task', 'a', 1), ('add_task', 'b', 1), ('add_user', 1, 'u', 1), ('assign_task', 2, 'task_1', 'u', 100), ('delete_task', 'task_1'), ('get_user_tasks', 3, 'u'), ('assign_task', 4, 'task_2', 'u', 100), ('get_user_tasks', 5, 'u')]", "['task_1', 'task_2', True, True, True, [], True, ['task_2']]"),
        tasksTest("updating a task keeps the assignment", "[('add_task', 'a', 1), ('add_user', 1, 'u', 1), ('assign_task', 2, 'task_1', 'u', 9), ('update_task', 'task_1', 'renamed', 8), ('get_user_tasks', 3, 'u'), ('get_task', 'task_1')]", "['task_1', True, True, True, ['task_1'], ('renamed', 8)]"),
        tasksTest("search and counts alongside assignments", "[('add_task', 'Alpha', 2), ('add_task', 'beta', 2), ('add_task', 'gamma', 1), ('add_user', 1, 'u', 1), ('assign_task', 2, 'task_3', 'u', 5), ('search_tasks', 'A', 10), ('count_by_priority',), ('delete_task', 'task_2'), ('search_tasks', '', 10)]", "['task_1', 'task_2', 'task_3', True, True, ['task_1', 'task_2', 'task_3'], ['2:2', '1:1'], True, ['task_1', 'task_3']]", true),
        tasksTest("a reassigned task after expiry", "[('add_task', 'a', 1), ('add_user', 1, 'u', 1), ('add_user', 1, 'v', 1), ('assign_task', 2, 'task_1', 'u', 4), ('assign_task', 3, 'task_1', 'v', 9), ('assign_task', 4, 'task_1', 'v', 9), ('get_user_tasks', 5, 'u'), ('get_user_tasks', 5, 'v'), ('assign_task', 6, 'task_1', 'u', 7)]", "['task_1', True, True, True, False, True, [], ['task_1'], False]", true),
        tasksTest("quota of two with staggered ends", "[('add_task', 'a', 1), ('add_task', 'b', 1), ('add_task', 'c', 1), ('add_user', 0, 'u', 2), ('assign_task', 1, 'task_1', 'u', 5), ('assign_task', 2, 'task_2', 'u', 8), ('assign_task', 3, 'task_3', 'u', 9), ('assign_task', 5, 'task_3', 'u', 9), ('get_user_tasks', 6, 'u')]", "['task_1', 'task_2', 'task_3', True, True, True, False, True, ['task_2', 'task_3']]", true)
      ]
    },
    {
      title: "Level 4: completion and overdue reports",
      spec: md(
        "Add completion and overdue reporting.",
        "",
        "- `complete_task(timestamp, task_id, user_id) -> bool`: mark the task done. Return `True` only if the task has an active assignment to `user_id` at `timestamp`. Completing ends the assignment (freeing quota). A completed task can never be assigned again.",
        "- `get_overdue_assignments(timestamp, user_id) -> list[str] | None`: ids of tasks from the user's assignments that ended (`finish_time <= timestamp`) without being completed, sorted by `finish_time`, then by the order the assignments were made. A task assigned and missed twice appears twice. `None` if the user does not exist.",
        "- `get_completed(user_id) -> list[str] | None`: ids of tasks the user completed, in the order they were completed. `None` if the user does not exist.",
        "",
        "Completed tasks stay in `search_tasks`, `count_by_priority` and `get_task`. Deleting a task removes it from every assignment report, including overdue and completed lists. Everything from levels 1 to 3 must keep working.",
        "",
        "```",
        "assign_task(1, \"task_1\", \"ana\", 5)",
        "assign_task(2, \"task_2\", \"ana\", 8)",
        "complete_task(4, \"task_1\", \"ana\")      -> True",
        "get_overdue_assignments(9, \"ana\")      -> [\"task_2\"]",
        "get_completed(\"ana\")                   -> [\"task_1\"]",
        "```"
      ),
      tests: [
        tasksTest("complete and report", "[('add_task', 'a', 1), ('add_task', 'b', 1), ('add_user', 0, 'ana', 2), ('assign_task', 1, 'task_1', 'ana', 5), ('assign_task', 2, 'task_2', 'ana', 8), ('complete_task', 4, 'task_1', 'ana'), ('get_overdue_assignments', 9, 'ana'), ('get_completed', 'ana')]", "['task_1', 'task_2', True, True, True, True, ['task_2'], ['task_1']]"),
        tasksTest("complete only an active assignment of that user", "[('add_task', 'a', 1), ('add_user', 0, 'u', 1), ('add_user', 0, 'v', 1), ('complete_task', 1, 'task_1', 'u'), ('assign_task', 2, 'task_1', 'u', 5), ('complete_task', 3, 'task_1', 'v'), ('complete_task', 5, 'task_1', 'u'), ('complete_task', 6, 'task_9', 'u'), ('get_completed', 'u')]", "['task_1', True, True, False, True, False, False, False, []]"),
        tasksTest("completing frees quota and locks the task", "[('add_task', 'a', 1), ('add_task', 'b', 1), ('add_user', 0, 'u', 1), ('assign_task', 1, 'task_1', 'u', 50), ('complete_task', 2, 'task_1', 'u'), ('assign_task', 3, 'task_2', 'u', 50), ('assign_task', 60, 'task_1', 'u', 70), ('get_user_tasks', 4, 'u')]", "['task_1', 'task_2', True, True, True, True, False, ['task_2']]"),
        tasksTest("overdue order and repeats", "[('add_task', 'a', 1), ('add_task', 'b', 1), ('add_user', 0, 'u', 3), ('assign_task', 1, 'task_2', 'u', 4), ('assign_task', 2, 'task_1', 'u', 4), ('assign_task', 4, 'task_2', 'u', 6), ('get_overdue_assignments', 5, 'u'), ('get_overdue_assignments', 6, 'u')]", "['task_1', 'task_2', True, True, True, True, ['task_2', 'task_1'], ['task_2', 'task_1', 'task_2']]"),
        tasksTest("an assignment is overdue from its finish time", "[('add_task', 'a', 1), ('add_user', 0, 'u', 1), ('assign_task', 1, 'task_1', 'u', 5), ('get_overdue_assignments', 4, 'u'), ('get_overdue_assignments', 5, 'u'), ('complete_task', 5, 'task_1', 'u'), ('get_overdue_assignments', 6, 'nobody')]", "['task_1', True, True, [], ['task_1'], False, None]"),
        tasksTest("completed tasks stay searchable", "[('add_task', 'report', 3), ('add_user', 0, 'u', 1), ('assign_task', 1, 'task_1', 'u', 5), ('complete_task', 2, 'task_1', 'u'), ('search_tasks', 'rep', 5), ('get_task', 'task_1'), ('count_by_priority',), ('get_user_tasks', 3, 'u')]", "['task_1', True, True, True, ['task_1'], ('report', 3), ['3:1'], []]"),
        tasksTest("deleted tasks leave every report", "[('add_task', 'a', 1), ('add_task', 'b', 1), ('add_user', 0, 'u', 2), ('assign_task', 1, 'task_1', 'u', 3), ('assign_task', 1, 'task_2', 'u', 9), ('complete_task', 2, 'task_2', 'u'), ('delete_task', 'task_1'), ('delete_task', 'task_2'), ('get_overdue_assignments', 10, 'u'), ('get_completed', 'u'), ('get_completed', 'x')]", "['task_1', 'task_2', True, True, True, True, True, True, [], [], None]"),
        tasksTest("earlier levels with completion", "[('add_task', 'one', 5), ('add_task', 'two', 5), ('add_user', 0, 'u', 1), ('add_user', 0, 'u', 1), ('assign_task', 1, 'task_2', 'u', 3), ('assign_task', 2, 'task_1', 'u', 3), ('complete_task', 2, 'task_2', 'u'), ('assign_task', 2, 'task_1', 'u', 3), ('get_user_tasks', 2, 'u'), ('search_tasks', 'o', 1)]", "['task_1', 'task_2', True, False, True, False, True, True, ['task_1'], ['task_1']]", true),
        tasksTest("completion order is kept", "[('add_task', 'a', 1), ('add_task', 'b', 1), ('add_task', 'c', 1), ('add_user', 0, 'u', 3), ('assign_task', 1, 'task_3', 'u', 9), ('assign_task', 1, 'task_1', 'u', 9), ('assign_task', 1, 'task_2', 'u', 9), ('complete_task', 2, 'task_2', 'u'), ('complete_task', 3, 'task_3', 'u'), ('get_completed', 'u'), ('get_overdue_assignments', 10, 'u')]", "['task_1', 'task_2', 'task_3', True, True, True, True, True, True, ['task_2', 'task_3'], ['task_1']]", true),
        tasksTest("overdue ties keep assignment order", "[('add_task', 'a', 1), ('add_task', 'b', 1), ('add_user', 0, 'u', 2), ('add_user', 0, 'v', 2), ('assign_task', 1, 'task_2', 'u', 7), ('assign_task', 2, 'task_1', 'u', 7), ('assign_task', 7, 'task_1', 'v', 8), ('get_overdue_assignments', 20, 'u'), ('get_overdue_assignments', 20, 'v')]", "['task_1', 'task_2', True, True, True, True, True, ['task_2', 'task_1'], ['task_1']]", true)
      ]
    }
  ],
  solution: TASKS_SOLUTION,
  solutionAtLevel2: TASKS_SOLUTION_L2
}

// ── Library lending ─────────────────────────────────────────────────────────────────────────────────────

const LIBRARY_SOLUTION = `from bisect import bisect_right

HOLD_LOAN_PERIOD = 14
MAIN = 'main'


class Library:
    """Books, copies, loans, holds and branches."""

    def __init__(self):
        self.titles = {}       # book_id -> title
        self.owned = {}        # book_id -> copies owned
        self.shelves = {MAIN: {}}  # branch -> {book_id: copies on the shelf}
        self.loans = {}        # (member_id, book_id) -> {'due': int or None, 'branch': str}
        self.borrow_counts = {}
        self.holds = {}        # book_id -> [member_id] in queue order
        self.fee_totals = {}
        self.now = 0
        self.history = {}      # (branch, book_id) -> [(time, copies on the shelf)]

    # ── internals ──────────────────────────────────────────────────────────
    def _tick(self, timestamp):
        self.now = max(self.now, timestamp)

    def _shelf(self, branch, book_id, delta):
        shelf = self.shelves[branch]
        shelf[book_id] = shelf.get(book_id, 0) + delta
        self.history.setdefault((branch, book_id), []).append((self.now, shelf[book_id]))

    def _lend(self, branch, member_id, book_id, due):
        if book_id not in self.titles or (member_id, book_id) in self.loans:
            return False
        if self.shelves[branch].get(book_id, 0) < 1:
            return False
        self._shelf(branch, book_id, -1)
        self._start_loan(branch, member_id, book_id, due)
        return True

    def _start_loan(self, branch, member_id, book_id, due):
        self.loans[(member_id, book_id)] = {'due': due, 'branch': branch}
        self.borrow_counts[book_id] = self.borrow_counts.get(book_id, 0) + 1

    def _take_back(self, member_id, book_id):
        """End a loan and return it, handing the copy to the next member in the hold queue if there is one."""
        loan = self.loans.pop((member_id, book_id), None)
        if loan is None:
            return None
        queue = self.holds.get(book_id, [])
        while queue:
            nxt = queue.pop(0)
            if (nxt, book_id) not in self.loans:
                self._start_loan(loan['branch'], nxt, book_id, self.now + HOLD_LOAN_PERIOD)
                return loan
        self._shelf(loan['branch'], book_id, 1)
        return loan

    # ── level 1 ────────────────────────────────────────────────────────────
    def add_book(self, book_id, title, copies):
        if book_id in self.titles or copies < 1:
            return False
        self.titles[book_id] = title
        self.owned[book_id] = copies
        self._shelf(MAIN, book_id, copies)
        return True

    def add_copies(self, book_id, n):
        if book_id not in self.titles or n < 1:
            return None
        self.owned[book_id] += n
        self._shelf(MAIN, book_id, n)
        return self.owned[book_id]

    def borrow(self, member_id, book_id):
        return self._lend(MAIN, member_id, book_id, None)

    def return_book(self, member_id, book_id):
        return self._take_back(member_id, book_id) is not None

    def available(self, book_id):
        if book_id not in self.titles:
            return None
        return sum(shelf.get(book_id, 0) for shelf in self.shelves.values())

    # ── level 2 ────────────────────────────────────────────────────────────
    def most_borrowed(self, n):
        if n <= 0:
            return []
        ranked = sorted(self.borrow_counts.items(), key=lambda item: (-item[1], item[0]))
        return [f'{book_id}({count})' for book_id, count in ranked[:n]]

    def member_loans(self, member_id):
        return sorted(book_id for member, book_id in self.loans if member == member_id)

    def search_title(self, text):
        needle = text.lower()
        found = [book_id for book_id, title in self.titles.items() if needle in title.lower()]
        return sorted(found, key=lambda book_id: (self.titles[book_id], book_id))

    # ── level 3 ────────────────────────────────────────────────────────────
    def borrow_at(self, timestamp, member_id, book_id, period):
        return self.borrow_from(timestamp, MAIN, member_id, book_id, period)

    def return_at(self, timestamp, member_id, book_id):
        self._tick(timestamp)
        loan = self._take_back(member_id, book_id)
        if loan is None:
            return None
        fee = max(0, timestamp - loan['due']) if loan['due'] is not None else 0
        self.fee_totals[member_id] = self.fee_totals.get(member_id, 0) + fee
        return fee

    def fees(self, member_id):
        return self.fee_totals.get(member_id, 0)

    def overdue(self, timestamp):
        self._tick(timestamp)
        late = sorted(
            (loan['due'], member_id, book_id)
            for (member_id, book_id), loan in self.loans.items()
            if loan['due'] is not None and loan['due'] < timestamp
        )
        return [f'{member_id}:{book_id}({timestamp - due})' for due, member_id, book_id in late]

    def place_hold(self, timestamp, member_id, book_id):
        self._tick(timestamp)
        if book_id not in self.titles or self.available(book_id) > 0 or (member_id, book_id) in self.loans:
            return None
        queue = self.holds.setdefault(book_id, [])
        if member_id in queue:
            return None
        queue.append(member_id)
        return len(queue)

    # ── level 4 ────────────────────────────────────────────────────────────
    def add_branch(self, timestamp, branch_id):
        self._tick(timestamp)
        if branch_id in self.shelves:
            return False
        self.shelves[branch_id] = {}
        return True

    def transfer_copies(self, timestamp, book_id, from_branch, to_branch, n):
        self._tick(timestamp)
        if book_id not in self.titles or from_branch not in self.shelves or to_branch not in self.shelves:
            return False
        if from_branch == to_branch or n < 1 or self.shelves[from_branch].get(book_id, 0) < n:
            return False
        self._shelf(from_branch, book_id, -n)
        self._shelf(to_branch, book_id, n)
        return True

    def borrow_from(self, timestamp, branch_id, member_id, book_id, period):
        self._tick(timestamp)
        if branch_id not in self.shelves or period < 1:
            return None
        due = timestamp + period
        return due if self._lend(branch_id, member_id, book_id, due) else None

    def shelf_at(self, timestamp, branch_id, book_id, time_at):
        self._tick(timestamp)
        if branch_id not in self.shelves or book_id not in self.titles:
            return None
        entries = self.history.get((branch_id, book_id), [])
        i = bisect_right(entries, time_at, key=lambda entry: entry[0])
        return entries[i - 1][1] if i else 0
`

const LIBRARY_SOLUTION_L2 = `class Library:
    """Books, copies and loans (levels 1 and 2 only)."""

    def __init__(self):
        self.titles = {}
        self.owned = {}
        self.shelf = {}
        self.loans = set()
        self.borrow_counts = {}

    def add_book(self, book_id, title, copies):
        if book_id in self.titles or copies < 1:
            return False
        self.titles[book_id] = title
        self.owned[book_id] = copies
        self.shelf[book_id] = copies
        return True

    def add_copies(self, book_id, n):
        if book_id not in self.titles or n < 1:
            return None
        self.owned[book_id] += n
        self.shelf[book_id] += n
        return self.owned[book_id]

    def borrow(self, member_id, book_id):
        if book_id not in self.titles or self.shelf[book_id] < 1 or (member_id, book_id) in self.loans:
            return False
        self.shelf[book_id] -= 1
        self.loans.add((member_id, book_id))
        self.borrow_counts[book_id] = self.borrow_counts.get(book_id, 0) + 1
        return True

    def return_book(self, member_id, book_id):
        if (member_id, book_id) not in self.loans:
            return False
        self.loans.remove((member_id, book_id))
        self.shelf[book_id] += 1
        return True

    def available(self, book_id):
        return self.shelf.get(book_id)

    def most_borrowed(self, n):
        if n <= 0:
            return []
        ranked = sorted(self.borrow_counts.items(), key=lambda item: (-item[1], item[0]))
        return [f'{book_id}({count})' for book_id, count in ranked[:n]]

    def member_loans(self, member_id):
        return sorted(book_id for member, book_id in self.loans if member == member_id)

    def search_title(self, text):
        found = [b for b, title in self.titles.items() if text.lower() in title.lower()]
        return sorted(found, key=lambda b: (self.titles[b], b))
`

const libraryTest = tester("Library")

const LIBRARY: ProgressiveBuild = {
  id: "b-library",
  title: "Library lending",
  className: "Library",
  minutes: 90,
  intro: "Build a small library lending system as one Python class, `Library`. The library owns physical copies of books; members borrow and return copies. Each test creates one `Library()` and replays a list of operations with `play(Library, ops)`, comparing the list of return values. Levels unlock one at a time: keep every earlier level passing as you extend the class.",
  starterCode: `class Library:
    """Books, copies and loans."""

    def __init__(self):
        pass
`,
  levels: [
    {
      title: "Level 1: books and loans",
      spec: md(
        "Implement books, copies and loans. Book ids, titles and member ids are strings.",
        "",
        "- `add_book(book_id, title, copies) -> bool`: add a book with `copies` copies on the shelf. Return `False` (and change nothing) if the book exists or `copies < 1`.",
        "- `add_copies(book_id, n) -> int | None`: add `n` more copies to the shelf and return the total number of copies the library owns of that book (on the shelf and on loan). Return `None` if the book does not exist or `n < 1`.",
        "- `borrow(member_id, book_id) -> bool`: take one copy off the shelf and lend it to the member. Return `False` if the book does not exist, no copy is on the shelf, or the member already has a copy of this book on loan.",
        "- `return_book(member_id, book_id) -> bool`: put the member's copy back on the shelf. Return `False` if the member has no copy of that book on loan.",
        "- `available(book_id) -> int | None`: copies on the shelf, or `None` if the book does not exist.",
        "",
        "Members do not need to be registered: any member id may borrow.",
        "",
        "```",
        "add_book(\"b1\", \"Dune\", 2)  -> True",
        "borrow(\"ann\", \"b1\")        -> True",
        "borrow(\"ann\", \"b1\")        -> False   (already has one)",
        "available(\"b1\")            -> 1",
        "add_copies(\"b1\", 3)        -> 5",
        "return_book(\"ann\", \"b1\")   -> True",
        "```"
      ),
      tests: [
        libraryTest("add, borrow and return", "[('add_book', 'b1', 'Dune', 2), ('borrow', 'ann', 'b1'), ('available', 'b1'), ('borrow', 'bo', 'b1'), ('available', 'b1'), ('borrow', 'cy', 'b1'), ('return_book', 'ann', 'b1'), ('borrow', 'cy', 'b1')]", "[True, True, 1, True, 0, False, True, True]"),
        libraryTest("one copy per member per book", "[('add_book', 'b1', 'Dune', 3), ('borrow', 'ann', 'b1'), ('borrow', 'ann', 'b1'), ('available', 'b1'), ('return_book', 'ann', 'b1'), ('borrow', 'ann', 'b1')]", "[True, True, False, 2, True, True]"),
        libraryTest("add_book refusals", "[('add_book', 'b1', 'Dune', 1), ('add_book', 'b1', 'Other', 5), ('add_book', 'b2', 'Emma', 0), ('available', 'b1'), ('available', 'b2')]", "[True, False, False, 1, None]"),
        libraryTest("add copies", "[('add_book', 'b1', 'Dune', 2), ('borrow', 'ann', 'b1'), ('add_copies', 'b1', 3), ('available', 'b1'), ('add_copies', 'b1', 0), ('add_copies', 'zz', 1)]", "[True, True, 5, 4, None, None]"),
        libraryTest("returns that are not loans", "[('add_book', 'b1', 'Dune', 1), ('return_book', 'ann', 'b1'), ('borrow', 'ann', 'b1'), ('return_book', 'bo', 'b1'), ('return_book', 'ann', 'b1'), ('return_book', 'ann', 'b1'), ('available', 'b1')]", "[True, False, True, False, True, False, 1]"),
        libraryTest("unknown books", "[('borrow', 'ann', 'nope'), ('return_book', 'ann', 'nope'), ('available', 'nope')]", "[False, False, None]"),
        libraryTest("members are independent", "[('add_book', 'b1', 'Dune', 2), ('add_book', 'b2', 'Emma', 1), ('borrow', 'ann', 'b1'), ('borrow', 'ann', 'b2'), ('borrow', 'bo', 'b2'), ('borrow', 'bo', 'b1'), ('available', 'b1'), ('available', 'b2')]", "[True, True, True, True, False, True, 0, 0]"),
        libraryTest("copies on loan still count as owned", "[('add_book', 'b1', 'Dune', 1), ('borrow', 'a', 'b1'), ('add_copies', 'b1', 1), ('borrow', 'b', 'b1'), ('add_copies', 'b1', 2), ('available', 'b1')]", "[True, True, 2, True, 4, 2]", true),
        libraryTest("a longer session", "[('add_book', 'x', 'X', 1), ('add_book', 'y', 'Y', 2), ('borrow', 'm1', 'x'), ('borrow', 'm2', 'x'), ('return_book', 'm1', 'x'), ('borrow', 'm2', 'x'), ('borrow', 'm1', 'y'), ('return_book', 'm2', 'y'), ('available', 'x'), ('available', 'y')]", "[True, True, True, False, True, True, True, False, 0, 1]", true)
      ]
    },
    {
      title: "Level 2: rankings and lookups",
      spec: md(
        "Add rankings and lookups.",
        "",
        "- `most_borrowed(n) -> list[str]`: the `n` books borrowed the most times in total (every successful loan counts, including repeat loans by the same member), formatted `\"<book_id>(<count>)\"`. Sort by count, highest first; break ties by book id, ascending. Books never borrowed are not listed. `[]` if `n <= 0`.",
        "- `member_loans(member_id) -> list[str]`: ids of the books the member has on loan now, sorted ascending (`[]` if none).",
        "- `search_title(text) -> list[str]`: ids of books whose title contains `text`, ignoring case, sorted by title (plain string comparison) and then by book id.",
        "",
        "```",
        "add_book(\"b1\", \"The Hobbit\", 1); add_book(\"b2\", \"Anathem\", 1); add_book(\"b4\", \"Brothers\", 1)",
        "search_title(\"the\")     -> [\"b2\", \"b4\", \"b1\"]",
        "borrow(\"ann\", \"b2\"); borrow(\"bo\", \"b1\"); return_book(\"ann\", \"b2\"); borrow(\"ann\", \"b2\")",
        "most_borrowed(2)        -> [\"b2(2)\", \"b1(1)\"]",
        "member_loans(\"ann\")     -> [\"b2\"]",
        "```"
      ),
      tests: [
        libraryTest("most borrowed", "[('add_book', 'b1', 'A', 1), ('add_book', 'b2', 'B', 2), ('add_book', 'b3', 'C', 1), ('borrow', 'ann', 'b2'), ('borrow', 'bo', 'b2'), ('return_book', 'ann', 'b2'), ('borrow', 'ann', 'b2'), ('borrow', 'ann', 'b1'), ('most_borrowed', 2), ('most_borrowed', 10)]", "[True, True, True, True, True, True, True, True, ['b2(3)', 'b1(1)'], ['b2(3)', 'b1(1)']]"),
        libraryTest("ties break by book id; refused loans do not count", "[('add_book', 'z', 'Z', 1), ('add_book', 'a', 'A', 1), ('borrow', 'm1', 'z'), ('borrow', 'm2', 'z'), ('borrow', 'm1', 'a'), ('most_borrowed', 5), ('most_borrowed', 0)]", "[True, True, True, False, True, ['a(1)', 'z(1)'], []]"),
        libraryTest("member loans", "[('add_book', 'b9', 'X', 1), ('add_book', 'b1', 'Y', 1), ('add_book', 'b5', 'Z', 1), ('borrow', 'ann', 'b9'), ('borrow', 'ann', 'b1'), ('borrow', 'bo', 'b5'), ('member_loans', 'ann'), ('return_book', 'ann', 'b1'), ('member_loans', 'ann'), ('member_loans', 'nobody')]", "[True, True, True, True, True, True, ['b1', 'b9'], True, ['b9'], []]"),
        libraryTest("search by title", "[('add_book', 'b1', 'The Hobbit', 1), ('add_book', 'b2', 'Anathem', 1), ('add_book', 'b3', 'Dune', 1), ('add_book', 'b4', 'Brothers', 1), ('search_title', 'the'), ('search_title', 'DUNE'), ('search_title', 'zz')]", "[True, True, True, True, ['b2', 'b4', 'b1'], ['b3'], []]"),
        libraryTest("search ties by book id", "[('add_book', 'k2', 'Same', 1), ('add_book', 'k1', 'Same', 1), ('add_book', 'a0', 'same', 1), ('search_title', 'same')]", "[True, True, True, ['k1', 'k2', 'a0']]"),
        libraryTest("repeat loans by one member all count", "[('add_book', 'b', 'B', 1), ('borrow', 'ann', 'b'), ('return_book', 'ann', 'b'), ('borrow', 'ann', 'b'), ('return_book', 'ann', 'b'), ('borrow', 'ann', 'b'), ('most_borrowed', 1), ('member_loans', 'ann')]", "[True, True, True, True, True, True, ['b(3)'], ['b']]"),
        libraryTest("empty library", "[('most_borrowed', 3), ('member_loans', 'x'), ('search_title', '')]", "[[], [], []]", true),
        libraryTest("level 1 with rankings", "[('add_book', 'b1', 'One', 1), ('add_book', 'b1', 'Again', 1), ('add_copies', 'b1', 1), ('borrow', 'x', 'b1'), ('borrow', 'y', 'b1'), ('borrow', 'z', 'b1'), ('search_title', 'o'), ('most_borrowed', 1), ('available', 'b1')]", "[True, False, 2, True, True, False, ['b1'], ['b1(2)'], 0]", true)
      ]
    },
    {
      title: "Level 3: due dates, fees and holds",
      spec: md(
        "Add due dates, late fees and holds. New methods take an int `timestamp` first; timestamps never decrease.",
        "",
        "- `borrow_at(timestamp, member_id, book_id, period) -> int | None`: like `borrow`, but the loan is due at `timestamp + period`. Return the due time, or `None` if the loan is refused or `period < 1`.",
        "- `return_at(timestamp, member_id, book_id) -> int | None`: like `return_book`. Return the late fee, `timestamp - due` if the loan is returned after its due time and 0 otherwise, and add it to the member's total. `None` if the member has no copy of that book on loan.",
        "- `fees(member_id) -> int`: the member's total late fees (0 for a member with none).",
        "- `overdue(timestamp) -> list[str]`: every loan with a due time earlier than `timestamp`, formatted `\"<member_id>:<book_id>(<timestamp - due>)\"`, sorted by due time, then member id, then book id.",
        "- `place_hold(timestamp, member_id, book_id) -> int | None`: join the book's hold queue and return the member's position in it (1 for the front). Return `None` if the book does not exist, a copy is on the shelf, the member already has the book on loan, or the member is already in the queue.",
        "",
        "Rules:",
        "",
        "- Loans made with `borrow` have no due date: they are never overdue and are returned with a fee of 0 (by either return method).",
        "- When a copy is returned (by either method) and the book's hold queue is not empty, the copy goes straight to the first member in the queue as a new loan due 14 time units after the current time, instead of going back to the shelf. Members who meanwhile got the book on loan are removed from the queue and skipped. These loans count in `most_borrowed`.",
        "- The current time is the latest timestamp passed to any method so far (0 before the first).",
        "",
        "```",
        "add_book(\"b1\", \"Dune\", 1)",
        "borrow_at(1, \"ann\", \"b1\", 7)    -> 8",
        "place_hold(2, \"bo\", \"b1\")       -> 1",
        "return_at(10, \"ann\", \"b1\")      -> 2",
        "member_loans(\"bo\")              -> [\"b1\"]",
        "overdue(30)                     -> [\"bo:b1(6)\"]",
        "```"
      ),
      tests: [
        libraryTest("due dates and late fees", "[('add_book', 'b1', 'Dune', 2), ('borrow_at', 1, 'ann', 'b1', 7), ('borrow_at', 2, 'bo', 'b1', 7), ('return_at', 8, 'ann', 'b1'), ('return_at', 12, 'bo', 'b1'), ('fees', 'ann'), ('fees', 'bo'), ('fees', 'cy')]", "[True, 8, 9, 0, 3, 0, 3, 0]"),
        libraryTest("fees add up", "[('add_book', 'b1', 'Dune', 1), ('borrow_at', 1, 'ann', 'b1', 2), ('return_at', 5, 'ann', 'b1'), ('borrow_at', 6, 'ann', 'b1', 1), ('return_at', 10, 'ann', 'b1'), ('fees', 'ann'), ('return_at', 11, 'ann', 'b1')]", "[True, 3, 2, 7, 3, 5, None]"),
        libraryTest("refused timed loans", "[('add_book', 'b1', 'Dune', 1), ('borrow_at', 1, 'ann', 'b1', 0), ('borrow_at', 2, 'ann', 'zz', 5), ('borrow_at', 3, 'ann', 'b1', 5), ('borrow_at', 4, 'bo', 'b1', 5), ('borrow_at', 5, 'ann', 'b1', 5)]", "[True, None, None, 8, None, None]"),
        libraryTest("overdue report", "[('add_book', 'b1', 'A', 3), ('add_book', 'b2', 'B', 3), ('borrow_at', 1, 'zed', 'b1', 4), ('borrow_at', 2, 'ann', 'b2', 3), ('borrow_at', 3, 'ann', 'b1', 10), ('borrow', 'bo', 'b2'), ('overdue', 5), ('overdue', 6), ('overdue', 20)]", "[True, True, 5, 5, 13, True, [], ['ann:b2(1)', 'zed:b1(1)'], ['ann:b2(15)', 'zed:b1(15)', 'ann:b1(7)']]"),
        libraryTest("a hold gets the returned copy", "[('add_book', 'b1', 'Dune', 1), ('borrow_at', 1, 'ann', 'b1', 7), ('place_hold', 2, 'bo', 'b1'), ('return_at', 10, 'ann', 'b1'), ('available', 'b1'), ('member_loans', 'bo'), ('overdue', 30), ('most_borrowed', 1)]", "[True, 8, 1, 2, 0, ['b1'], ['bo:b1(6)'], ['b1(2)']]"),
        libraryTest("hold refusals and positions", "[('add_book', 'b1', 'Dune', 1), ('place_hold', 1, 'ann', 'b1'), ('borrow_at', 2, 'ann', 'b1', 5), ('place_hold', 3, 'ann', 'b1'), ('place_hold', 4, 'bo', 'b1'), ('place_hold', 5, 'bo', 'b1'), ('place_hold', 6, 'cy', 'b1'), ('place_hold', 7, 'cy', 'nope')]", "[True, None, 7, None, 1, None, 2, None]"),
        libraryTest("the queue is served in order", "[('add_book', 'b1', 'Dune', 1), ('borrow', 'ann', 'b1'), ('place_hold', 1, 'bo', 'b1'), ('place_hold', 2, 'cy', 'b1'), ('return_book', 'ann', 'b1'), ('member_loans', 'bo'), ('return_at', 20, 'bo', 'b1'), ('member_loans', 'cy'), ('return_at', 21, 'cy', 'b1'), ('available', 'b1')]", "[True, True, 1, 2, True, ['b1'], 4, ['b1'], 0, 1]"),
        libraryTest("untimed loans have no due date", "[('add_book', 'b1', 'Dune', 2), ('borrow', 'ann', 'b1'), ('overdue', 1000), ('return_at', 1001, 'ann', 'b1'), ('fees', 'ann')]", "[True, True, [], 0, 0]"),
        libraryTest("members who already got the book are skipped", "[('add_book', 'b1', 'Dune', 1), ('borrow_at', 1, 'ann', 'b1', 5), ('place_hold', 2, 'bo', 'b1'), ('place_hold', 3, 'cy', 'b1'), ('add_copies', 'b1', 1), ('borrow_at', 4, 'bo', 'b1', 3), ('return_at', 6, 'ann', 'b1'), ('member_loans', 'cy'), ('overdue', 8)]", "[True, 6, 1, 2, 2, 7, 0, ['b1'], ['bo:b1(1)']]", true),
        libraryTest("levels 1 and 2 still work", "[('add_book', 'b1', 'Dune', 1), ('add_book', 'b2', 'Dune Messiah', 1), ('borrow', 'ann', 'b1'), ('borrow', 'bo', 'b1'), ('return_book', 'ann', 'b1'), ('borrow', 'bo', 'b1'), ('borrow', 'bo', 'b2'), ('most_borrowed', 3), ('search_title', 'dune'), ('member_loans', 'bo')]", "[True, True, True, False, True, True, True, ['b1(2)', 'b2(1)'], ['b1', 'b2'], ['b1', 'b2']]", true),
        libraryTest("returned exactly on time", "[('add_book', 'b1', 'X', 1), ('borrow_at', 3, 'm', 'b1', 4), ('overdue', 7), ('return_at', 7, 'm', 'b1'), ('fees', 'm')]", "[True, 7, [], 0, 0]", true)
      ]
    },
    {
      title: "Level 4: branches and shelf history",
      spec: md(
        "The library opens branches. Every copy now sits on the shelf of one branch. A branch called `\"main\"` always exists; everything from earlier levels works on `\"main\"`: `add_book` and `add_copies` put copies on its shelf, and `borrow` and `borrow_at` take copies from it. `available` counts the shelves of every branch.",
        "",
        "- `add_branch(timestamp, branch_id) -> bool`: `False` if the branch exists.",
        "- `transfer_copies(timestamp, book_id, from_branch, to_branch, n) -> bool`: move `n` copies from one branch's shelf to another's. Return `False` (and move nothing) if the book or either branch does not exist, the branches are the same, `n < 1`, or fewer than `n` copies are on the source shelf.",
        "- `borrow_from(timestamp, branch_id, member_id, book_id, period) -> int | None`: like `borrow_at`, taking the copy from that branch's shelf. `None` if the branch does not exist or the loan is refused.",
        "- `shelf_at(timestamp, branch_id, book_id, time_at) -> int | None`: how many copies of the book were on the branch's shelf at time `time_at`, after every operation at that time. `None` if the branch or the book does not exist now; 0 for times before any copy was there.",
        "",
        "Rules:",
        "",
        "- A returned copy goes back to the shelf of the branch it was borrowed from. A copy handed to the next member in a hold queue keeps that branch.",
        "- `place_hold` refuses (returns `None`) if a copy is on the shelf of any branch.",
        "- Methods without a timestamp happen at the current time (defined in level 3) for `shelf_at`.",
        "",
        "```",
        "add_book(\"b1\", \"Dune\", 3)              (at time 0)",
        "add_branch(1, \"east\")                  -> True",
        "transfer_copies(2, \"b1\", \"main\", \"east\", 2) -> True",
        "borrow_from(3, \"east\", \"ann\", \"b1\", 5) -> 8",
        "shelf_at(4, \"east\", \"b1\", 2)           -> 2",
        "shelf_at(5, \"east\", \"b1\", 3)           -> 1",
        "shelf_at(6, \"main\", \"b1\", 1)           -> 3",
        "```"
      ),
      tests: [
        libraryTest("branches and transfers", "[('add_book', 'b1', 'Dune', 3), ('add_branch', 1, 'east'), ('add_branch', 2, 'east'), ('add_branch', 3, 'main'), ('transfer_copies', 4, 'b1', 'main', 'east', 2), ('available', 'b1'), ('transfer_copies', 5, 'b1', 'main', 'east', 2), ('borrow', 'ann', 'b1'), ('borrow', 'bo', 'b1')]", "[True, True, False, False, True, 3, False, True, False]"),
        libraryTest("borrow from a branch and return to it", "[('add_book', 'b1', 'Dune', 1), ('add_branch', 1, 'east'), ('transfer_copies', 2, 'b1', 'main', 'east', 1), ('borrow_at', 3, 'ann', 'b1', 5), ('borrow_from', 4, 'east', 'ann', 'b1', 5), ('return_at', 6, 'ann', 'b1'), ('borrow_from', 7, 'east', 'bo', 'b1', 5), ('borrow_from', 8, 'west', 'cy', 'b1', 5)]", "[True, True, True, None, 9, 0, 12, None]"),
        libraryTest("transfer refusals", "[('add_book', 'b1', 'Dune', 2), ('add_branch', 1, 'east'), ('transfer_copies', 2, 'b1', 'main', 'main', 1), ('transfer_copies', 3, 'b1', 'main', 'west', 1), ('transfer_copies', 4, 'zz', 'main', 'east', 1), ('transfer_copies', 5, 'b1', 'main', 'east', 0), ('transfer_copies', 6, 'b1', 'east', 'main', 1), ('borrow', 'ann', 'b1'), ('transfer_copies', 7, 'b1', 'main', 'east', 2), ('available', 'b1')]", "[True, True, False, False, False, False, False, True, False, 1]"),
        libraryTest("shelf counts at a past time", "[('add_book', 'b1', 'Dune', 3), ('add_branch', 1, 'east'), ('transfer_copies', 2, 'b1', 'main', 'east', 2), ('borrow_from', 3, 'east', 'ann', 'b1', 5), ('shelf_at', 4, 'east', 'b1', 1), ('shelf_at', 5, 'east', 'b1', 2), ('shelf_at', 6, 'east', 'b1', 3), ('shelf_at', 7, 'main', 'b1', 0), ('shelf_at', 8, 'main', 'b1', 2)]", "[True, True, True, 8, 0, 2, 1, 3, 1]"),
        libraryTest("shelf_at unknowns", "[('add_book', 'b1', 'Dune', 1), ('shelf_at', 1, 'east', 'b1', 0), ('shelf_at', 2, 'main', 'zz', 0), ('add_branch', 3, 'east'), ('shelf_at', 4, 'east', 'b1', 4)]", "[True, None, None, True, 0]"),
        libraryTest("untimed operations use the current time", "[('add_book', 'b1', 'Dune', 1), ('add_branch', 5, 'east'), ('add_copies', 'b1', 2), ('borrow', 'ann', 'b1'), ('shelf_at', 9, 'main', 'b1', 4), ('shelf_at', 10, 'main', 'b1', 5)]", "[True, True, 3, True, 1, 2]"),
        libraryTest("a held copy keeps its branch", "[('add_book', 'b1', 'Dune', 1), ('add_branch', 1, 'east'), ('transfer_copies', 2, 'b1', 'main', 'east', 1), ('borrow_from', 3, 'east', 'ann', 'b1', 5), ('place_hold', 4, 'bo', 'b1'), ('return_at', 6, 'ann', 'b1'), ('shelf_at', 7, 'east', 'b1', 6), ('return_at', 8, 'bo', 'b1'), ('shelf_at', 9, 'east', 'b1', 8), ('shelf_at', 10, 'main', 'b1', 8)]", "[True, True, True, 8, 1, 0, 0, 0, 1, 0]"),
        libraryTest("holds see every branch", "[('add_book', 'b1', 'Dune', 2), ('add_branch', 1, 'east'), ('transfer_copies', 2, 'b1', 'main', 'east', 1), ('borrow', 'ann', 'b1'), ('place_hold', 3, 'bo', 'b1'), ('borrow', 'bo', 'b1'), ('borrow_from', 4, 'east', 'bo', 'b1', 2), ('place_hold', 5, 'cy', 'b1')]", "[True, True, True, True, None, False, 6, 1]", true),
        libraryTest("earlier levels with branches", "[('add_book', 'b1', 'Dune', 2), ('add_book', 'b2', 'Emma', 1), ('add_branch', 1, 'east'), ('transfer_copies', 2, 'b1', 'main', 'east', 1), ('borrow_from', 3, 'east', 'ann', 'b1', 2), ('borrow_at', 3, 'bo', 'b1', 10), ('borrow', 'ann', 'b2'), ('most_borrowed', 5), ('return_at', 9, 'ann', 'b1'), ('fees', 'ann'), ('overdue', 14), ('available', 'b1')]", "[True, True, True, True, 5, 13, True, ['b1(2)', 'b2(1)'], 4, 4, ['bo:b1(1)'], 1]", true),
        libraryTest("several changes at the same time", "[('add_book', 'b1', 'Dune', 4), ('add_branch', 1, 'east'), ('transfer_copies', 2, 'b1', 'main', 'east', 3), ('transfer_copies', 2, 'b1', 'east', 'main', 1), ('borrow_from', 2, 'east', 'ann', 'b1', 3), ('shelf_at', 3, 'east', 'b1', 2), ('shelf_at', 3, 'east', 'b1', 1)]", "[True, True, True, True, 5, 1, 0]", true)
      ]
    }
  ],
  solution: LIBRARY_SOLUTION,
  solutionAtLevel2: LIBRARY_SOLUTION_L2
}

// ── Job queue ───────────────────────────────────────────────────────────────────────────────────────────

const QUEUE_SOLUTION = `import copy

MAX_ATTEMPTS = 3


class JobQueue:
    """A priority job queue with workers, leases, pausing and snapshots."""

    def __init__(self):
        self.state = {
            'jobs': {},      # job_id -> {priority, seq, status, worker, expires, attempts}
            'seq': 0,
            'done': {},      # worker_id -> completed count (known workers only)
            'paused': False,
        }
        self.now = 0
        self.snapshots = {}  # snapshot_id -> (timestamp, state)

    # ── internals ──────────────────────────────────────────────────────────
    @property
    def jobs(self):
        return self.state['jobs']

    def _tick(self, timestamp=None):
        if timestamp is not None:
            self.now = max(self.now, timestamp)
        for job in self.jobs.values():
            if job['status'] == 'running' and job['expires'] is not None and job['expires'] <= self.now:
                job['status'] = 'failed' if job['attempts'] >= MAX_ATTEMPTS else 'queued'
                job['worker'] = job['expires'] = None

    def _queued(self):
        queued = [(-job['priority'], job['seq'], job_id) for job_id, job in self.jobs.items() if job['status'] == 'queued']
        return [job_id for _, _, job_id in sorted(queued)]

    def _take(self, worker_id, expires):
        if self.state['paused']:
            return None
        queued = self._queued()
        if not queued:
            return None
        job = self.jobs[queued[0]]
        job.update(status='running', worker=worker_id, expires=expires, attempts=job['attempts'] + 1)
        self.state['done'].setdefault(worker_id, 0)
        return queued[0]

    # ── level 1 ────────────────────────────────────────────────────────────
    def enqueue(self, job_id, priority):
        self._tick()
        if job_id in self.jobs or priority < 0:
            return False
        self.state['seq'] += 1
        self.jobs[job_id] = {
            'priority': priority, 'seq': self.state['seq'], 'status': 'queued',
            'worker': None, 'expires': None, 'attempts': 0,
        }
        return True

    def dequeue(self, worker_id):
        self._tick()
        return self._take(worker_id, None)

    def complete(self, worker_id, job_id):
        self._tick()
        job = self.jobs.get(job_id)
        if job is None or job['status'] != 'running' or job['worker'] != worker_id:
            return False
        job.update(status='done', worker=None, expires=None)
        self.state['done'][worker_id] += 1
        return True

    def cancel(self, job_id):
        self._tick()
        job = self.jobs.get(job_id)
        if job is None or job['status'] != 'queued':
            return False
        job['status'] = 'cancelled'
        return True

    def status(self, job_id):
        self._tick()
        job = self.jobs.get(job_id)
        return job['status'] if job else None

    # ── level 2 ────────────────────────────────────────────────────────────
    def peek(self, n):
        self._tick()
        return self._queued()[:n] if n > 0 else []

    def worker_stats(self, worker_id):
        self._tick()
        if worker_id not in self.state['done']:
            return None
        running = sum(1 for job in self.jobs.values() if job['status'] == 'running' and job['worker'] == worker_id)
        return (running, self.state['done'][worker_id])

    def top_workers(self, n):
        self._tick()
        if n <= 0:
            return []
        ranked = sorted(self.state['done'].items(), key=lambda item: (-item[1], item[0]))
        return [f'{worker_id}({done})' for worker_id, done in ranked[:n]]

    # ── level 3 ────────────────────────────────────────────────────────────
    def dequeue_at(self, timestamp, worker_id, lease):
        self._tick(timestamp)
        if lease < 1:
            return None
        return self._take(worker_id, timestamp + lease)

    def complete_at(self, timestamp, worker_id, job_id):
        self._tick(timestamp)
        return self.complete(worker_id, job_id)

    def status_at(self, timestamp, job_id):
        self._tick(timestamp)
        return self.status(job_id)

    def attempts(self, job_id):
        job = self.jobs.get(job_id)
        return job['attempts'] if job else None

    # ── level 4 ────────────────────────────────────────────────────────────
    def pause(self, timestamp):
        self._tick(timestamp)
        if self.state['paused']:
            return False
        self.state['paused'] = True
        return True

    def resume(self, timestamp):
        self._tick(timestamp)
        if not self.state['paused']:
            return False
        self.state['paused'] = False
        return True

    def snapshot(self, timestamp):
        self._tick(timestamp)
        snapshot_id = f'snap{len(self.snapshots) + 1}'
        self.snapshots[snapshot_id] = (timestamp, copy.deepcopy(self.state))
        return snapshot_id

    def restore(self, timestamp, snapshot_id):
        self._tick(timestamp)
        if snapshot_id not in self.snapshots:
            return False
        taken_at, saved = self.snapshots[snapshot_id]
        self.state = copy.deepcopy(saved)
        for job in self.jobs.values():
            if job['expires'] is not None:
                job['expires'] = timestamp + (job['expires'] - taken_at)
        return True
`

const QUEUE_SOLUTION_L2 = `class JobQueue:
    """A priority job queue with workers (levels 1 and 2 only)."""

    def __init__(self):
        self.jobs = {}   # job_id -> [priority, seq, status, worker]
        self.seq = 0
        self.done = {}

    def _queued(self):
        queued = sorted((-j[0], j[1], job_id) for job_id, j in self.jobs.items() if j[2] == 'queued')
        return [job_id for _, _, job_id in queued]

    def enqueue(self, job_id, priority):
        if job_id in self.jobs or priority < 0:
            return False
        self.seq += 1
        self.jobs[job_id] = [priority, self.seq, 'queued', None]
        return True

    def dequeue(self, worker_id):
        queued = self._queued()
        if not queued:
            return None
        job = self.jobs[queued[0]]
        job[2], job[3] = 'running', worker_id
        self.done.setdefault(worker_id, 0)
        return queued[0]

    def complete(self, worker_id, job_id):
        job = self.jobs.get(job_id)
        if job is None or job[2] != 'running' or job[3] != worker_id:
            return False
        job[2] = 'done'
        self.done[worker_id] += 1
        return True

    def cancel(self, job_id):
        job = self.jobs.get(job_id)
        if job is None or job[2] != 'queued':
            return False
        job[2] = 'cancelled'
        return True

    def status(self, job_id):
        job = self.jobs.get(job_id)
        return job[2] if job else None

    def peek(self, n):
        return self._queued()[:n] if n > 0 else []

    def worker_stats(self, worker_id):
        if worker_id not in self.done:
            return None
        running = sum(1 for j in self.jobs.values() if j[2] == 'running' and j[3] == worker_id)
        return (running, self.done[worker_id])

    def top_workers(self, n):
        if n <= 0:
            return []
        ranked = sorted(self.done.items(), key=lambda item: (-item[1], item[0]))
        return [f'{w}({d})' for w, d in ranked[:n]]
`

const queueTest = tester("JobQueue")

const QUEUE: ProgressiveBuild = {
  id: "b-queue",
  title: "Job queue",
  className: "JobQueue",
  minutes: 90,
  intro: "Build a small job queue as one Python class, `JobQueue`. Producers enqueue jobs with a priority; workers take jobs off the queue, run them and report them complete. Later, jobs are leased for a limited time and retried when a lease runs out. Each test creates one `JobQueue()` and replays a list of operations with `play(JobQueue, ops)`, comparing the list of return values. Levels unlock one at a time: keep every earlier level passing as you extend the class.",
  starterCode: `class JobQueue:
    """A priority job queue with workers."""

    def __init__(self):
        pass
`,
  levels: [
    {
      title: "Level 1: jobs and workers",
      spec: md(
        "Implement the basic queue. Job ids and worker ids are strings; priorities are ints (higher runs first).",
        "",
        "- `enqueue(job_id, priority) -> bool`: add a queued job. Return `False` if a job with this id has ever been enqueued (in any status) or `priority < 0`.",
        "- `dequeue(worker_id) -> str | None`: take the queued job with the highest priority (ties: the one enqueued first), mark it running on `worker_id` and return its id. `None` if no job is queued.",
        "- `complete(worker_id, job_id) -> bool`: mark the job done. Return `False` unless the job is running on `worker_id`.",
        "- `cancel(job_id) -> bool`: cancel a queued job. Return `False` if the job does not exist or is not queued.",
        "- `status(job_id) -> str | None`: `\"queued\"`, `\"running\"`, `\"done\"` or `\"cancelled\"`; `None` if the job does not exist.",
        "",
        "```",
        "enqueue(\"j1\", 1)        -> True",
        "enqueue(\"j2\", 5)        -> True",
        "dequeue(\"w1\")           -> \"j2\"",
        "complete(\"w2\", \"j2\")    -> False",
        "complete(\"w1\", \"j2\")    -> True",
        "status(\"j2\")            -> \"done\"",
        "```"
      ),
      tests: [
        queueTest("highest priority first", "[('enqueue', 'j1', 1), ('enqueue', 'j2', 5), ('enqueue', 'j3', 3), ('dequeue', 'w'), ('dequeue', 'w'), ('dequeue', 'w'), ('dequeue', 'w')]", "[True, True, True, 'j2', 'j3', 'j1', None]"),
        queueTest("ties run in enqueue order", "[('enqueue', 'b', 2), ('enqueue', 'a', 2), ('enqueue', 'c', 2), ('dequeue', 'w'), ('dequeue', 'w'), ('dequeue', 'w')]", "[True, True, True, 'b', 'a', 'c']"),
        queueTest("enqueue refusals", "[('enqueue', 'j', 1), ('enqueue', 'j', 9), ('enqueue', 'k', -1), ('enqueue', 'z', 0), ('dequeue', 'w'), ('dequeue', 'w'), ('enqueue', 'j', 3)]", "[True, False, False, True, 'j', 'z', False]"),
        queueTest("complete", "[('enqueue', 'j1', 1), ('enqueue', 'j2', 5), ('dequeue', 'w1'), ('complete', 'w2', 'j2'), ('complete', 'w1', 'j1'), ('complete', 'w1', 'j2'), ('complete', 'w1', 'j2'), ('status', 'j2'), ('status', 'j1')]", "[True, True, 'j2', False, False, True, False, 'done', 'queued']"),
        queueTest("cancel", "[('enqueue', 'a', 1), ('enqueue', 'b', 1), ('cancel', 'a'), ('cancel', 'a'), ('dequeue', 'w'), ('cancel', 'b'), ('cancel', 'zz'), ('dequeue', 'w')]", "[True, True, True, False, 'b', False, False, None]"),
        queueTest("status", "[('status', 'x'), ('enqueue', 'x', 0), ('status', 'x'), ('dequeue', 'w'), ('status', 'x'), ('complete', 'w', 'x'), ('status', 'x'), ('enqueue', 'y', 0), ('cancel', 'y'), ('status', 'y')]", "[None, True, 'queued', 'x', 'running', True, 'done', True, True, 'cancelled']"),
        queueTest("jobs enqueued later can jump ahead", "[('enqueue', 'low', 1), ('dequeue', 'w'), ('enqueue', 'low2', 1), ('enqueue', 'high', 9), ('dequeue', 'w'), ('dequeue', 'w')]", "[True, 'low', True, True, 'high', 'low2']"),
        queueTest("a worker can run several jobs", "[('enqueue', 'a', 1), ('enqueue', 'b', 1), ('dequeue', 'w'), ('dequeue', 'w'), ('complete', 'w', 'b'), ('complete', 'w', 'a'), ('status', 'a'), ('complete', 'v', 'a')]", "[True, True, 'a', 'b', True, True, 'done', False]", true),
        queueTest("a longer session", "[('enqueue', 'p', 3), ('enqueue', 'q', 3), ('enqueue', 'r', 7), ('cancel', 'q'), ('dequeue', 'w1'), ('dequeue', 'w2'), ('dequeue', 'w3'), ('complete', 'w2', 'p'), ('status', 'r'), ('status', 'q')]", "[True, True, True, True, 'r', 'p', None, True, 'running', 'cancelled']", true)
      ]
    },
    {
      title: "Level 2: look-ahead and worker stats",
      spec: md(
        "Add a look-ahead and per-worker statistics. A worker is known once it has dequeued at least one job.",
        "",
        "- `peek(n) -> list[str]`: the ids of the next `n` queued jobs, in the order `dequeue` would return them, without changing anything. `[]` if `n <= 0`.",
        "- `worker_stats(worker_id) -> tuple | None`: `(running, done)`: the number of jobs currently running on the worker and the number it has completed. `None` for an unknown worker.",
        "- `top_workers(n) -> list[str]`: the `n` known workers with the most completed jobs, as `\"<worker_id>(<done>)\"`. Sort by completed count, highest first; break ties by worker id, ascending. `[]` if `n <= 0`.",
        "",
        "```",
        "enqueue(\"a\", 1); enqueue(\"b\", 3); enqueue(\"c\", 3)",
        "peek(2)                 -> [\"b\", \"c\"]",
        "dequeue(\"w1\")           -> \"b\"",
        "worker_stats(\"w1\")      -> (1, 0)",
        "complete(\"w1\", \"b\")     -> True",
        "top_workers(5)          -> [\"w1(1)\"]",
        "```"
      ),
      tests: [
        queueTest("peek does not change anything", "[('enqueue', 'a', 1), ('enqueue', 'b', 3), ('enqueue', 'c', 3), ('peek', 2), ('peek', 10), ('dequeue', 'w'), ('peek', 5), ('peek', 0)]", "[True, True, True, ['b', 'c'], ['b', 'c', 'a'], 'b', ['c', 'a'], []]"),
        queueTest("worker stats", "[('enqueue', 'a', 1), ('enqueue', 'b', 1), ('enqueue', 'c', 1), ('worker_stats', 'w1'), ('dequeue', 'w1'), ('dequeue', 'w1'), ('worker_stats', 'w1'), ('complete', 'w1', 'a'), ('worker_stats', 'w1'), ('worker_stats', 'w2')]", "[True, True, True, None, 'a', 'b', (2, 0), True, (1, 1), None]"),
        queueTest("top workers", "[('enqueue', 'a', 1), ('enqueue', 'b', 1), ('enqueue', 'c', 1), ('enqueue', 'd', 1), ('dequeue', 'w1'), ('dequeue', 'w2'), ('dequeue', 'w2'), ('dequeue', 'w3'), ('complete', 'w2', 'b'), ('complete', 'w2', 'c'), ('complete', 'w1', 'a'), ('top_workers', 2), ('top_workers', 10)]", "[True, True, True, True, 'a', 'b', 'c', 'd', True, True, True, ['w2(2)', 'w1(1)'], ['w2(2)', 'w1(1)', 'w3(0)']]"),
        queueTest("ties break by worker id", "[('enqueue', 'a', 1), ('enqueue', 'b', 1), ('dequeue', 'zed'), ('dequeue', 'amy'), ('complete', 'zed', 'a'), ('complete', 'amy', 'b'), ('top_workers', 2), ('top_workers', 0)]", "[True, True, 'a', 'b', True, True, ['amy(1)', 'zed(1)'], []]"),
        queueTest("a worker with nothing to take is not known", "[('dequeue', 'w1'), ('worker_stats', 'w1'), ('top_workers', 5), ('enqueue', 'a', 1), ('dequeue', 'w2'), ('top_workers', 5)]", "[None, None, [], True, 'a', ['w2(0)']]"),
        queueTest("peek skips cancelled and running jobs", "[('enqueue', 'a', 5), ('enqueue', 'b', 4), ('enqueue', 'c', 3), ('enqueue', 'd', 2), ('cancel', 'b'), ('dequeue', 'w'), ('peek', 3)]", "[True, True, True, True, True, 'a', ['c', 'd']]"),
        queueTest("failed completions do not count", "[('enqueue', 'a', 1), ('dequeue', 'w1'), ('complete', 'w2', 'a'), ('complete', 'w1', 'zz'), ('top_workers', 3), ('worker_stats', 'w1')]", "[True, 'a', False, False, ['w1(0)'], (1, 0)]", true),
        queueTest("level 1 with stats", "[('enqueue', 'x', 2), ('enqueue', 'x', 3), ('enqueue', 'y', 2), ('dequeue', 'w'), ('cancel', 'x'), ('cancel', 'y'), ('dequeue', 'w'), ('peek', 1), ('worker_stats', 'w'), ('status', 'y')]", "[True, False, True, 'x', False, True, None, [], (1, 0), 'cancelled']", true)
      ]
    },
    {
      title: "Level 3: leases and retries",
      spec: md(
        "Add leases. A worker that takes a job with a lease must complete it before the lease runs out, or the job goes back to the queue. New methods take an int `timestamp` first; timestamps never decrease.",
        "",
        "- `dequeue_at(timestamp, worker_id, lease) -> str | None`: like `dequeue`, but the job is leased until `timestamp + lease`: it is running for `timestamp <= t < timestamp + lease`. `None` if no job is queued or `lease < 1`.",
        "- `complete_at(timestamp, worker_id, job_id) -> bool`: like `complete`; a job whose lease has run out is no longer running, so this returns `False`.",
        "- `status_at(timestamp, job_id) -> str | None`: like `status`, with one more status: `\"failed\"`.",
        "- `attempts(job_id) -> int | None`: how many times the job has been dequeued (by either method). `None` if the job does not exist.",
        "",
        "When a lease runs out:",
        "",
        "- If the job has been dequeued fewer than 3 times, it becomes queued again, in its original place: its priority and its enqueue order are unchanged.",
        "- On the 3rd attempt it becomes `\"failed\"` instead and is never dequeued again.",
        "- The worker's running count drops; its done count does not change.",
        "",
        "The current time is the latest timestamp passed to any method so far (0 before the first). Methods without a timestamp act at the current time, and jobs taken with `dequeue` have no lease (they never run out).",
        "",
        "```",
        "enqueue(\"j1\", 1)",
        "dequeue_at(1, \"w1\", 5)     -> \"j1\"    (lease ends at 6)",
        "status_at(5, \"j1\")         -> \"running\"",
        "status_at(6, \"j1\")         -> \"queued\"",
        "attempts(\"j1\")             -> 1",
        "```"
      ),
      tests: [
        queueTest("a lease runs out and the job is queued again", "[('enqueue', 'j1', 1), ('dequeue_at', 1, 'w1', 5), ('status_at', 5, 'j1'), ('status_at', 6, 'j1'), ('attempts', 'j1'), ('dequeue_at', 7, 'w2', 5), ('attempts', 'j1')]", "[True, 'j1', 'running', 'queued', 1, 'j1', 2]"),
        queueTest("complete before the lease ends", "[('enqueue', 'a', 1), ('enqueue', 'b', 1), ('dequeue_at', 1, 'w', 3), ('dequeue_at', 1, 'w', 3), ('complete_at', 3, 'w', 'a'), ('complete_at', 4, 'w', 'b'), ('status_at', 4, 'a'), ('status_at', 4, 'b'), ('worker_stats', 'w')]", "[True, True, 'a', 'b', True, False, 'done', 'queued', (0, 1)]"),
        queueTest("a retried job keeps its place", "[('enqueue', 'a', 5), ('enqueue', 'b', 5), ('enqueue', 'c', 1), ('dequeue_at', 1, 'w', 2), ('peek', 3), ('status_at', 3, 'a'), ('peek', 3), ('dequeue_at', 4, 'w', 2)]", "[True, True, True, 'a', ['b', 'c'], 'queued', ['a', 'b', 'c'], 'a']"),
        queueTest("the third attempt fails", "[('enqueue', 'j', 1), ('dequeue_at', 1, 'w', 1), ('dequeue_at', 2, 'w', 1), ('dequeue_at', 3, 'w', 1), ('status_at', 3, 'j'), ('status_at', 4, 'j'), ('attempts', 'j'), ('dequeue_at', 5, 'w', 1), ('cancel', 'j')]", "[True, 'j', 'j', 'j', 'running', 'failed', 3, None, False]"),
        queueTest("invalid leases and unknown jobs", "[('enqueue', 'j', 1), ('dequeue_at', 1, 'w', 0), ('status_at', 2, 'j'), ('attempts', 'j'), ('attempts', 'zz'), ('status_at', 3, 'zz'), ('dequeue_at', 4, 'w', 1), ('dequeue_at', 4, 'w', 1)]", "[True, None, 'queued', 0, None, None, 'j', None]"),
        queueTest("untimed dequeues never run out", "[('enqueue', 'a', 1), ('dequeue', 'w'), ('status_at', 1000, 'a'), ('complete_at', 1001, 'w', 'a'), ('top_workers', 1)]", "[True, 'a', 'running', True, ['w(1)']]"),
        queueTest("untimed methods act at the current time", "[('enqueue', 'a', 1), ('dequeue_at', 1, 'w', 3), ('status', 'a'), ('status_at', 4, 'a'), ('dequeue', 'v'), ('complete', 'w', 'a'), ('complete', 'v', 'a'), ('worker_stats', 'w'), ('worker_stats', 'v')]", "[True, 'a', 'running', 'queued', 'a', False, True, (0, 0), (0, 1)]"),
        queueTest("levels 1 and 2 still work", "[('enqueue', 'a', 2), ('enqueue', 'b', 7), ('enqueue', 'b', 1), ('peek', 5), ('dequeue', 'w1'), ('dequeue', 'w2'), ('complete', 'w1', 'b'), ('cancel', 'a'), ('top_workers', 2), ('worker_stats', 'w2')]", "[True, True, False, ['b', 'a'], 'b', 'a', True, False, ['w1(1)', 'w2(0)'], (1, 0)]", true),
        queueTest("a failed job leaves room for others", "[('enqueue', 'bad', 9), ('enqueue', 'ok', 1), ('dequeue_at', 1, 'w', 1), ('dequeue_at', 2, 'w', 1), ('dequeue_at', 3, 'w', 1), ('dequeue_at', 4, 'w', 10), ('status_at', 5, 'bad'), ('worker_stats', 'w'), ('peek', 5)]", "[True, True, 'bad', 'bad', 'bad', 'ok', 'failed', (1, 0), []]", true),
        queueTest("a late completion is refused", "[('enqueue', 'j', 1), ('dequeue_at', 10, 'w', 5), ('complete_at', 15, 'w', 'j'), ('status_at', 15, 'j'), ('dequeue_at', 16, 'w', 5), ('complete_at', 20, 'w', 'j'), ('top_workers', 1)]", "[True, 'j', False, 'queued', 'j', True, ['w(1)']]", true)
      ]
    },
    {
      title: "Level 4: pause, snapshot and restore",
      spec: md(
        "Add pausing and snapshots.",
        "",
        "- `pause(timestamp) -> bool` and `resume(timestamp) -> bool`: while the queue is paused, `dequeue` and `dequeue_at` return `None`. Everything else keeps working, including leases running out. `pause` returns `False` if already paused; `resume` returns `False` if not paused.",
        "- `snapshot(timestamp) -> str`: save the complete state of the queue at `timestamp` (after any leases that ran out by then) and return its id: `\"snap1\"`, `\"snap2\"`, ... in order.",
        "- `restore(timestamp, snapshot_id) -> bool`: replace the complete state of the queue with the snapshot: every job's status, priority, place and attempts, every worker's counts, and whether the queue is paused. Return `False` (and change nothing) if there is no such snapshot.",
        "",
        "Leases are restored as remaining time: a job whose lease had `r` time units left at the snapshot is leased until `timestamp + r` after the restore. Jobs taken with `dequeue` still have no lease. Snapshots are not part of the state: restoring keeps every snapshot, and new snapshot ids keep counting up. Jobs enqueued after the snapshot no longer exist after a restore, so their ids can be enqueued again.",
        "",
        "```",
        "enqueue(\"j1\", 1); dequeue_at(1, \"w1\", 10)   (lease ends at 11)",
        "snapshot(4)            -> \"snap1\"   (7 left)",
        "complete_at(5, \"w1\", \"j1\") -> True",
        "restore(20, \"snap1\")   -> True",
        "status_at(26, \"j1\")    -> \"running\"",
        "status_at(27, \"j1\")    -> \"queued\"",
        "```"
      ),
      tests: [
        queueTest("pause and resume", "[('enqueue', 'a', 1), ('pause', 1), ('pause', 2), ('dequeue_at', 3, 'w', 5), ('dequeue', 'w'), ('enqueue', 'b', 9), ('resume', 4), ('resume', 5), ('dequeue_at', 6, 'w', 5)]", "[True, True, False, None, None, True, True, False, 'b']"),
        queueTest("leases still run out while paused", "[('enqueue', 'a', 1), ('dequeue_at', 1, 'w', 3), ('pause', 2), ('status_at', 4, 'a'), ('dequeue_at', 5, 'w', 3), ('resume', 6), ('dequeue_at', 7, 'w', 3), ('attempts', 'a')]", "[True, 'a', True, 'queued', None, True, 'a', 2]"),
        queueTest("snapshot and restore", "[('enqueue', 'a', 1), ('enqueue', 'b', 2), ('snapshot', 1), ('dequeue_at', 2, 'w', 10), ('complete_at', 3, 'w', 'b'), ('enqueue', 'c', 5), ('restore', 4, 'snap1'), ('peek', 5), ('status_at', 5, 'c'), ('worker_stats', 'w'), ('enqueue', 'c', 5)]", "[True, True, 'snap1', 'b', True, True, True, ['b', 'a'], None, None, True]"),
        queueTest("restored leases keep their remaining time", "[('enqueue', 'j1', 1), ('dequeue_at', 1, 'w1', 10), ('snapshot', 4), ('complete_at', 5, 'w1', 'j1'), ('restore', 20, 'snap1'), ('status_at', 26, 'j1'), ('status_at', 27, 'j1')]", "[True, 'j1', 'snap1', True, True, 'running', 'queued']"),
        queueTest("unknown snapshot", "[('enqueue', 'a', 1), ('snapshot', 1), ('restore', 2, 'snap2'), ('restore', 3, 'nope'), ('status', 'a'), ('snapshot', 4), ('snapshot', 5)]", "[True, 'snap1', False, False, 'queued', 'snap2', 'snap3']"),
        queueTest("the paused flag is part of the state", "[('enqueue', 'a', 1), ('pause', 1), ('snapshot', 2), ('resume', 3), ('restore', 4, 'snap1'), ('dequeue_at', 5, 'w', 1), ('resume', 6), ('dequeue_at', 7, 'w', 1)]", "[True, True, 'snap1', True, True, None, True, 'a']"),
        queueTest("restoring keeps every snapshot", "[('enqueue', 'a', 1), ('snapshot', 1), ('enqueue', 'b', 1), ('snapshot', 2), ('restore', 3, 'snap1'), ('peek', 5), ('restore', 4, 'snap2'), ('peek', 5), ('snapshot', 5)]", "[True, 'snap1', True, 'snap2', True, ['a'], True, ['a', 'b'], 'snap3']"),
        queueTest("attempts and worker counts are restored", "[('enqueue', 'a', 1), ('enqueue', 'b', 1), ('dequeue_at', 1, 'w', 1), ('dequeue_at', 2, 'w', 1), ('complete_at', 2, 'w', 'b'), ('snapshot', 3), ('dequeue_at', 4, 'w', 1), ('dequeue_at', 5, 'w', 1), ('status_at', 6, 'a'), ('restore', 7, 'snap1'), ('attempts', 'a'), ('status_at', 8, 'a'), ('top_workers', 1)]", "[True, True, 'a', 'a', False, 'snap1', 'a', 'b', 'failed', True, 2, 'queued', ['w(0)']]", true),
        queueTest("earlier levels after a restore", "[('enqueue', 'x', 3), ('enqueue', 'y', 4), ('dequeue', 'u'), ('snapshot', 1), ('restore', 2, 'snap1'), ('status_at', 100, 'y'), ('complete', 'u', 'y'), ('dequeue_at', 101, 'v', 2), ('cancel', 'x'), ('peek', 3), ('top_workers', 3)]", "[True, True, 'y', 'snap1', True, 'running', True, 'x', False, [], ['u(1)', 'v(0)']]", true),
        queueTest("a failed job stays failed after a restore", "[('enqueue', 'j', 1), ('dequeue_at', 1, 'w', 1), ('dequeue_at', 2, 'w', 1), ('dequeue_at', 3, 'w', 1), ('snapshot', 4), ('restore', 5, 'snap1'), ('status_at', 6, 'j'), ('dequeue_at', 7, 'w', 1)]", "[True, 'j', 'j', 'j', 'snap1', True, 'failed', None]", true)
      ]
    }
  ],
  solution: QUEUE_SOLUTION,
  solutionAtLevel2: QUEUE_SOLUTION_L2
}

export const BUILDS: ProgressiveBuild[] = [BANK, KVDB, FILES, TASKS, LIBRARY, QUEUE]
