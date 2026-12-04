import {expect, test} from '@playwright/test'
import {manualWorkflowPassword} from './support/manual-target'

const password = manualWorkflowPassword(process.env)
test.skip(!password || process.env.SITEPROOF_PHASE6_FIXTURES !== '1' || process.env.SITEPROOF_PHASE3_HOSTED === '1',
  'Requires Phase 6 fixtures on isolated local Supabase')
test.use({trace: 'off', viewport: {width: 1280, height: 960}})

const project = '20000000-0000-4000-8000-000000000060'
const empty = '20000000-0000-4000-8000-000000000061'
const foreign = '20000000-0000-4000-8000-000000000002'
const query = '?projectId=' + project + '&from=2026-12-03&to=2026-12-03'

test('management sees exact dashboard aggregates and localised mobile drill-down', async ({page}) => {
  await page.goto('/en-IN/login')
  await page.getByLabel('Work email').fill('admin@siteproof.example')
  await page.getByLabel('Password').fill(password ?? '')
  await page.getByRole('button', {name: 'Sign in', exact: true}).click()
  await expect(page).toHaveURL(/\/en-IN$/)
  await page.getByRole('link', {name: 'Dashboard', exact: true}).click()
  await expect(page.getByRole('heading', {name: 'Management dashboard'})).toBeVisible()

  await page.getByRole('link', {name: 'Dashboard fixtures 3 open issues'}).click()
  await expect(page.getByRole('combobox', {name: 'Project', exact: true})).toHaveValue(project)
  await page.getByLabel('From date').fill('2026-12-03')
  await page.getByLabel('To date').fill('2026-12-03')
  await page.getByRole('button', {name: 'Apply filters'}).click()
  for (const [label, value] of [
    ['Active projects', '1'], ['Open issues', '3'], ['Urgent issues', '2'], ['Overdue issues', '1'],
    ['Blocked installations', '2'], ['Resolved issues', '2'], ['Mean resolution time', '3 h'],
  ]) {
    await expect(page.getByText(label, {exact: true}).locator('..').locator('dd')).toHaveText(value)
  }

  const api = await page.request.get('/api/analytics' + query)
  expect(api.status()).toBe(200)
  expect(api.headers()['cache-control']).toContain('no-store')
  const result = await api.json()
  expect(result.breakdown).toMatchObject([{id: project, open: 3, reviewed: 1, in_progress: 1, verified: 1}])
  expect(result.asOf).toBeTruthy()
  expect((await page.request.get('/api/analytics?projectId=' + foreign)).status()).toBe(404)
  for (const path of [
    '/api/reports/50000000-0000-4000-8000-000000000060',
    '/api/issues/60000000-0000-4000-8000-000000000060',
    '/api/media/60000000-0000-4000-8000-000000000060/access',
  ]) expect((await page.request.get(path)).status()).toBe(404)

  await page.getByRole('combobox', {name: 'Project', exact: true}).selectOption(empty)
  await page.getByRole('button', {name: 'Apply filters'}).click()
  await expect(page.getByText('No issues reached a first resolution in this period.')).toBeVisible()
  await expect(page.getByRole('link', {name: 'Empty project fixture 0 open issues'})).toBeVisible()

  await page.setViewportSize({width: 360, height: 800})
  for (const [locale, heading] of [
    ['en-IN','Management dashboard'], ['hi-IN','प्रबंधन डैशबोर्ड'], ['mr-IN','व्यवस्थापन डॅशबोर्ड'],
  ]) {
    await page.goto('/' + locale + '/dashboard' + query)
    await expect(page.getByRole('heading', {name: heading})).toBeVisible()
    await expect(page.locator('.recharts-surface').first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  }
})

for (const role of ['operations', 'worker', 'supervisor'] as const) {
  test(role + ' receives only role-authorised analytics', async ({page}) => {
    await page.goto('/en-IN/login')
    await page.getByLabel('Work email').fill(role + '@siteproof.example')
    await page.getByLabel('Password').fill(password ?? '')
    await page.getByRole('button', {name: 'Sign in', exact: true}).click()
    await expect(page).toHaveURL(/\/en-IN$/)
    const response = await page.request.get('/api/analytics' + query)
    if (role === 'operations') {
      expect(response.status()).toBe(200)
      expect(Object.keys(await response.json()).sort()).toEqual(['asOf', 'from', 'projects', 'to', 'workload'])
      await page.goto('/en-IN/dashboard' + query)
      await expect(page.getByRole('heading', {name: 'Department workload', level: 1})).toBeVisible()
      await expect(page.getByText('Urgent issues', {exact: true})).toHaveCount(0)
    } else {
      expect(response.status()).toBe(403)
      await expect(page.getByRole('link', {name: 'Dashboard', exact: true})).toHaveCount(0)
    }
  })
}
