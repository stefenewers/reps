import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkFix, changedFiles, HIDDEN_PATH, plant, type LabFiles, type PytestResult } from '@/lib/live/lab'
import { parseRepro, requestLabel } from '@/lib/live/requests'
import { composeNotes, composeUpdate } from '@/lib/live/writeups'

test('a bug is planted by one exact find-and-replace, and only the learner’s edits count as changes', () => {
  const files = { 'app/main.py': 'limit: int = 50\n', 'tests/test_a.py': 'def test_a(): pass\n' }
  const planted = plant(files, [{ file: 'app/main.py', find: 'limit: int = 50', replace: 'limit: int = 5' }])
  assert.equal(planted['app/main.py'], 'limit: int = 5\n')
  assert.equal(files['app/main.py'], 'limit: int = 50\n', 'the original is not touched')
  assert.throws(() => plant(files, [{ file: 'app/main.py', find: 'nope', replace: 'x' }]))
  assert.throws(() => plant(files, [{ file: 'app/other.py', find: 'a', replace: 'b' }]))
  // `$` in the replacement is literal, not a regex group.
  assert.equal(plant({ f: 'x' }, [{ file: 'f', find: 'x', replace: '$&$1' }]).f, '$&$1')
  assert.deepEqual(changedFiles(planted, { ...planted, 'tests/test_b.py': 'new' }), ['tests/test_b.py'])
})

test('the fix check: hidden checks on the learner’s code, the whole suite, and the learner’s tests against the planted original', async () => {
  const original: LabFiles = { 'app/main.py': 'GOOD', 'tests/test_a.py': 'old test', 'pytest.ini': '' }
  const patch = [{ file: 'app/main.py', find: 'GOOD', replace: 'BAD' }]
  const calls: { files: LabFiles; args: string[] }[] = []
  // A fake pytest: passes when the app is GOOD, unless a "catches" test is there and the app is BAD.
  const run = async (files: LabFiles, args: string[] = []): Promise<PytestResult> => {
    calls.push({ files, args })
    const bad = files['app/main.py'] === 'BAD'
    const catches = Object.values(files).some((t) => t.includes('catches'))
    const hidden = args.includes(HIDDEN_PATH)
    const fail = hidden ? bad : catches && bad
    return { code: fail ? 1 : 0, out: '', tests: [{ id: `${hidden ? HIDDEN_PATH : 'tests/test_a.py'}::test_x`, outcome: fail ? 'failed' : 'passed', message: '' }] }
  }
  const fixedWithTest = await checkFix(run, { original, patch, hidden: 'hidden', current: { ...original, 'tests/test_b.py': 'catches' } })
  assert.deepEqual([fixedWithTest.fixed, fixedWithTest.suite, fixedWithTest.regression], [true, true, true])
  assert.equal(calls[2].files['app/main.py'], 'BAD', 'the regression run plants the bug in the original app')
  assert.equal(calls[2].files['tests/test_b.py'], 'catches', 'with the learner’s tests')
  assert.ok(!(HIDDEN_PATH in calls[2].files))
  const notFixed = await checkFix(run, { original, patch, hidden: 'hidden', current: { ...original, 'app/main.py': 'BAD' } })
  assert.deepEqual([notFixed.fixed, notFixed.regression], [false, false])
  assert.deepEqual(notFixed.hiddenFailed, ['test_x'])
})

test('a reproduction written as terminal commands becomes requests to send, with the same headers, body, repeats and server settings', () => {
  const one = parseRepro(`With the server running: curl -s -H 'x-api-key: pk_test_northwind' http://127.0.0.1:8000/v1/users | python3 -c "import sys, json; print(1)"`)
  assert.deepEqual(one.requests, [{ method: 'GET', path: '/v1/users', headers: { 'x-api-key': 'pk_test_northwind' } }])
  assert.equal(one.text, '`GET /v1/users`')

  const post = parseRepro(`curl -s -X POST -H 'x-api-key: k' -H 'content-type: application/json' -d '{"a": 1}' http://127.0.0.1:8000/v1/refunds  then GET /v1/payments/pay_0003`)
  assert.deepEqual(post.requests, [
    { method: 'POST', path: '/v1/refunds', headers: { 'x-api-key': 'k', 'content-type': 'application/json' }, body: '{"a": 1}' },
    { method: 'GET', path: '/v1/payments/pay_0003', headers: { 'x-api-key': 'k' } }
  ])

  const loop = parseRepro(`Start the server the way ops did:  PULSE_RATE_LIMIT=600 uvicorn app.main:app --reload   then   for i in $(seq 130); do curl -s -o /dev/null -w '%{http_code}\\n' -H 'x-api-key: k' 'http://127.0.0.1:8000/v1/users?limit=1'; done | sort | uniq -c`)
  assert.deepEqual(loop.env, { PULSE_RATE_LIMIT: '600' })
  assert.equal(loop.requests[0].repeat, 130)
  assert.equal(requestLabel(loop.requests[0]), 'GET /v1/users?limit=1 ×130')
  assert.ok(!/curl|uvicorn|seq/.test(loop.text), loop.text)

  const vars = parseRepro(`W='http://127.0.0.1:8000/v1/users/6/activity?start=1'; curl -s -H 'x-api-key: k' "$W"; curl -s -X POST -H 'x-api-key: k' http://127.0.0.1:8000/v1/users/6/sync`)
  assert.deepEqual(
    vars.requests.map((r) => `${r.method} ${r.path}`),
    ['GET /v1/users/6/activity?start=1', 'POST /v1/users/6/sync']
  )
})

test('the write-up: short answers join into the update and the notes, skipping blanks', () => {
  assert.equal(composeUpdate({ what: 'A change on our side broke paging', who: 'Every team. No data was lost.', next: ' Nothing to do ' }), 'A change on our side broke paging. Every team. No data was lost. Nothing to do.')
  assert.equal(composeUpdate({}), '')
  assert.equal(
    composeNotes([
      { think: 'the default limit', check: 'sent it with ?limit=50', verdict: 'cause' },
      { think: '', check: '', verdict: 'unsure' }
    ]),
    '1. I thought: the default limit. I checked: sent it with ?limit=50. That was it.'
  )
})
