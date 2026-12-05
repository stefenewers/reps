import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { CASE_BY_ID } from '@/data/applied'
import { BUILD_BY_ID } from '@/data/builds'

/** The career plan from Dec 3: Today's applied block, the case workspace (API, files, SQL, findings, rubric), mocks, mobile layout. */

async function at(page: Page, iso: string) {
  await page.clock.setFixedTime(new Date(iso))
}

const noHorizontalScroll = async (page: Page) => page.evaluate(() => document.scrollingElement!.scrollWidth <= window.innerWidth + 1)

test('Dec 4: Today leads with the applied block, then the SWE lane, a story and the job search', async ({ page }) => {
  await at(page, '2026-12-04T09:30:00-05:00')
  await page.goto('/')
  const panel = page.getByTestId('career-panel')
  await expect(panel).toBeVisible()
  const applied = panel.getByTestId('career-applied')
  await expect(applied.locator('li').first()).toBeVisible()
  await expect(applied).toContainText('Learn')
  await expect(panel.getByTestId('job-search')).toHaveAttribute('data-stage', 'start')
  // Every applied link resolves to a real page.
  for (const href of await applied.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')!))) {
    const res = await page.request.get(href)
    expect(res.status(), href).toBe(200)
  }
})

test('an API case: the simulated server answers the edited request, and a finished case is scored and kept', async ({ page }) => {
  await at(page, '2026-12-03T10:00:00-05:00')
  const c = CASE_BY_ID['a01-missing-key']
  await page.goto(`/case/${c.id}`)
  await page.getByTestId('case-begin').click()
  await page.getByRole('tab', { name: 'API' }).click()
  await page.getByTestId('api-send').click()
  await expect(page.getByTestId('api-response')).toContainText('401', { timeout: 90_000 })
  // Fix the request the way the reference does, then send again.
  const r = c.solution.request!
  await page.getByLabel('Headers (Name: value per line)').fill(Object.entries(r.headers ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n'))
  if (r.path) await page.locator('#api-path').fill(r.path)
  await page.getByTestId('api-send').click()
  await expect(page.getByTestId('api-response')).toContainText(/→ 2\d\d/)
  // Findings: a diagnosis and a decision are required before review.
  await page.getByRole('tab', { name: 'Findings' }).click()
  await page.getByTestId('case-findings').locator('input[name="diagnosis"]').nth(c.diagnosis.answer).check()
  await page.getByTestId('case-findings').locator('input[name="decision"]').first().check()
  for (const id of c.keyEvidence) await page.getByTestId('case-findings').getByLabel(id).check()
  await page.getByTestId('case-submit').click()
  await expect(page.getByTestId('case-review')).toContainText('every objective check passes', { timeout: 30_000 })
  await page.getByTestId('case-finish').click()
  await expect(page.getByTestId('case-result')).toBeVisible()
  // Kept in study state: the start screen remembers the attempt.
  await page.reload()
  await expect(page.getByTestId('case-start')).toContainText('tried 1×')
})

test('a codebase case runs its visible tests in the browser; a SQL case runs a read-only query', async ({ page }) => {
  await at(page, '2026-12-03T11:00:00-05:00')
  await page.goto('/case/c01-parcel-transition')
  await page.getByTestId('case-begin').click()
  await page.getByRole('tab', { name: 'Files' }).click()
  await page.getByRole('button', { name: /Run visible tests/ }).click()
  await expect(page.getByTestId('case-test-output')).toContainText(/PASS|FAIL/, { timeout: 90_000 })
  await page.goto('/case/s01-missing-joined-record')
  await page.getByTestId('case-begin').click()
  await page.getByRole('tab', { name: 'SQL' }).click()
  await page.getByRole('button', { name: /Run query/ }).click()
  await expect(page.getByTestId('case-sql').locator('table, pre')).toBeVisible({ timeout: 90_000 })
})

test('the interview library, a worked interview and a timed mock open; Learn lists the pathway', async ({ page }) => {
  await at(page, '2026-12-03T12:00:00-05:00')
  await page.goto('/interview')
  await expect(page.getByTestId('applied-library')).toBeVisible()
  await expect(page.getByTestId('applied-mocks')).toBeVisible()
  await page.goto('/case/w01-api-troubleshooting')
  await expect(page.getByTestId('worked-case')).toBeVisible()
  await page.goto('/case-mock/m1-api-data-30')
  await expect(page.getByTestId('case-mock-start')).toBeVisible()
  await page.goto('/learn')
  await expect(page.getByTestId('applied-pathway').locator('li[data-unit]')).toHaveCount(11)
})

test('phone width: Today, a case, Interview and Learn never scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await at(page, '2026-12-03T13:00:00-05:00')
  for (const path of ['/', '/interview', '/learn']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    expect(await noHorizontalScroll(page), path).toBe(true)
  }
  await page.goto('/case/c03-duplicate-payment')
  await page.getByTestId('case-begin').click()
  await expect(page.getByTestId('case-workspace')).toBeVisible()
  expect(await noHorizontalScroll(page), 'case workspace').toBe(true)
})

test('Dec 3 is a reset day: nothing due, but the first day is open as an optional head start', async ({ page }) => {
  await at(page, '2026-12-03T15:00:00-05:00')
  await page.goto('/')
  await expect(page.getByTestId('course-today')).toHaveAttribute('data-optional', 'true')
  await expect(page.getByTestId('rest-title')).toHaveText('Nothing due today.')
  await expect(page.getByTestId('career-panel')).toBeVisible()
  await expect(page.getByTestId('finish-line')).toContainText('Optional head start')
  await expect(page.getByTestId('training-start')).toContainText('Start early')
})

test('live debugging in the browser: send the customer\'s request, fix the code, add a test, run the suite, write the update, and the checks score it', async ({ page }) => {
  test.setTimeout(300_000)
  const lab = JSON.parse(readFileSync('public/live/pulse-api.json', 'utf8')) as { files: Record<string, string> }
  const replaceEditor = async (text: string) => {
    const editor = page.getByTestId('lab-code').locator('.cm-content')
    await editor.click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('Backspace')
    await page.keyboard.insertText(text)
  }
  await at(page, '2026-12-04T10:00:00-05:00')
  await page.goto('/')
  await expect(page.getByTestId('career-applied')).toContainText('Live debugging: Walkthrough')
  await expect(page.getByTestId('career-applied')).not.toContainText('laptop')
  await page.goto('/live/00')
  await page.getByTestId('live-begin').click()
  await expect(page.getByTestId('live-steps')).toBeVisible()
  await expect(page.getByTestId('live-session')).not.toContainText('reps.py')

  // Reproduce: the service runs in the browser with its demo data.
  await page.getByTestId('lab-send').click()
  await expect(page.getByTestId('lab-response-summary')).toContainText('5 items', { timeout: 180_000 })
  await expect(page.getByTestId('lab-response')).toContainText('GET /v1/users -> 200')

  // The interviewer answers.
  const interviewer = page.getByTestId('live-interviewer')
  await interviewer.getByRole('button', { name: 'Are there tests I can run?' }).click()
  await expect(interviewer).toContainText('Run tests runs the whole suite')

  // Fix: put the documented default back, then add a regression test.
  await page.getByTestId('lab-tab-code').click()
  await replaceEditor(lab.files['app/main.py'])
  await expect(page.getByTestId('lab-tab-code')).toContainText('1 changed')
  await page.getByTestId('lab-code').getByRole('button', { name: 'tests/test_users.py' }).click()
  await replaceEditor(
    lab.files['tests/test_users.py'] +
      '\n\ndef test_default_page_is_50(client, make_user):\n    for i in range(55):\n        make_user(f"u{i}")\n    body = client.get("/v1/users", headers=NORTHWIND).json()\n    assert len(body["data"]) == 50 and body["next_cursor"]\n'
  )
  await page.getByTestId('lab-tab-tests').click()
  await page.getByTestId('lab-run-tests').click()
  await expect(page.getByTestId('lab-test-results')).toContainText(/\d+ passed$/, { timeout: 60_000 })

  // The same request now returns the full page.
  await page.getByTestId('lab-tab-request').click()
  await page.getByTestId('lab-send').click()
  await expect(page.getByTestId('lab-response-summary')).toContainText('50 items')

  // The write-up, as short answers.
  await page.getByLabel('I think the problem is…').fill('the default page size changed')
  await page.getByLabel('I checked it by…').fill('sending the request with and without ?limit=50')
  await page.getByRole('radio', { name: 'That was it' }).click()
  await page.getByLabel(/What went wrong/).fill('A change on our side set the default page size of the user list to 5 instead of 50')
  await page.getByLabel(/Who was affected/).fill('Every team that lists users without a limit. No data was lost')
  await page.getByLabel(/What did you change/).fill('We put the default back to 50 and added a test so it stays that way')
  await page.getByLabel(/What does the customer do now/).fill('Nothing: refresh the dashboard')
  await expect(page.getByTestId('live-update-preview')).toContainText('instead of 50. Every team')
  for (const box of await page.getByTestId('live-finish').getByRole('checkbox').all()) await box.check()
  await page.getByTestId('live-submit').click()
  await expect(page.getByTestId('live-score')).toContainText('100 / 100 · passed', { timeout: 120_000 })
  await expect(page.getByTestId('live-debrief')).not.toContainText('reps.py')
  await page.goto('/')
  await expect(page.getByTestId('career-applied')).toContainText('Done')
})

test('a four-level build: level 1 runs in the browser, a passing level unlocks the next, and submit scores with partial credit', async ({ page }) => {
  const b = BUILD_BY_ID['b-bank']
  await at(page, '2027-01-20T10:00:00-05:00')
  await page.goto('/')
  await expect(page.getByTestId('career-applied')).toContainText('SWE four-level build')
  await page.goto('/build/b-bank')
  await page.getByTestId('build-begin').click()
  await page.getByTestId('build-run').click()
  await expect(page.getByTestId('build-results')).toContainText('✗', { timeout: 90_000 })
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  await page.keyboard.insertText(b.solution)
  await page.getByTestId('build-run').click()
  await expect(page.getByRole('tab', { name: 'Level 2' })).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 })
  await page.getByTestId('build-submit').click()
  await page.getByTestId('build-submit-confirm').click()
  await expect(page.getByTestId('build-score')).toContainText('40 / 100 · 2 of 4 levels complete', { timeout: 30_000 })
})
