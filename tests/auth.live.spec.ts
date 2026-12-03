import {expect, test} from '@playwright/test'

const password = process.env.SITEPROOF_TEST_PASSWORD
test.skip(!password, 'Requires approved Phase 2 Supabase synthetic accounts')

test('worker signs in, sees only their site, and signs out', async ({page}, info) => {
  info.setTimeout(45_000)
  expect(process.env.NEXT_PUBLIC_SUPABASE_URL).toMatch(/^https:\/\/fwhnqhwssksnuyiwcahq\.supabase\.co\/?$/)
  await page.setViewportSize({width: 360, height: 800})
  await page.goto('/en-IN/login')
  await page.getByLabel('Work email').fill('worker@siteproof.example')
  await page.getByLabel('Password').fill(password ?? '')
  await page.getByRole('button', {name: 'Sign in', exact: true}).click()
  await expect(page.getByRole('heading', {name: 'Hello, Meera Demo'})).toBeVisible({timeout: 15_000})
  await expect(page.getByText('Tower B')).toBeVisible()
  await expect(page.getByText('Tower C')).toHaveCount(0)
  const response = await page.request.get('/api/sites')
  expect(response.status()).toBe(200)
  const payload = await response.json()
  expect(payload.sites.map((site: {label: string}) => site.label)).toEqual(['Tower B'])
  await page.getByRole('link', {name: 'Report an issue'}).click()
  await expect(page.getByRole('button', {name: 'Submit report'})).toBeDisabled()
  await page.getByRole('link', {name: 'Profile'}).click()
  await page.getByRole('button', {name: 'Sign out'}).click()
  await expect(page).toHaveURL(/\/login$/)
  expect((await page.request.get('/api/sites')).status()).toBe(401)
})
