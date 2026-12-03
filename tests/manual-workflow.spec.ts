import {expect, test} from '@playwright/test'
import sharp from 'sharp'

const password = process.env.SITEPROOF_PHASE3_LOCAL_PASSWORD
test.skip(!password, 'Requires an isolated local Supabase stack and local synthetic accounts')
test.use({trace: 'off', viewport: {width: 360, height: 800}})

test('manual report to closed and reopened issue', async ({page}) => {
  test.setTimeout(90_000)
  page.setDefaultTimeout(12_000)
  expect(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').hostname).toMatch(/^(localhost|127\.0\.0\.1)$/)
  async function login(role: string) {
    await page.context().clearCookies()
    await page.goto('/en-IN/login')
    await page.getByLabel('Work email').fill(role + '@siteproof.example')
    await page.getByLabel('Password').fill(password ?? '')
    await page.getByRole('button', {name: 'Sign in', exact: true}).click()
    await expect(page).toHaveURL(/\/en-IN$/)
  }
  await login('worker')
  const crossOrigin = await page.request.post('/api/reports', {
    headers: {origin: 'https://other.example'}, data: {},
  })
  expect(crossOrigin.status()).toBe(403)
  await page.getByRole('link', {name: 'Report an issue'}).click()
  const note = 'Missing clamps ' + crypto.randomUUID()
  await page.getByLabel('Describe the issue').fill(note)
  await page.getByRole('button', {name: 'Submit report'}).click()
  await expect(page.getByText(note)).toBeVisible()
  const report = page.url()

  await login('supervisor')
  await page.goto(report)
  await page.getByRole('button', {name: 'Add issue'}).click()
  for (const i of [0, 1]) {
    await page.getByLabel('Issue title').nth(i).fill('Manual clamp issue ' + i)
    await page.getByLabel('Description').nth(i).fill('Check the clamp installation')
    await page.getByLabel('Location').nth(i).fill('Tower B')
  }
  await page.getByRole('button', {name: 'Confirm issues'}).click()
  await page.getByRole('link', {name: /Manual clamp issue 0/}).click()
  await expect(page).toHaveURL(/\/work\/[0-9a-f-]+$/)
  const issue = page.url()

  await login('operations')
  await page.goto(issue)
  await page.getByLabel('Assignee').selectOption({label: 'Meera Demo'})
  await page.getByLabel('Department').selectOption({label: 'Installation'})
  await page.getByLabel('Deadline').fill('2027-01-30T10:00')
  await page.getByRole('button', {name: 'Save assignment'}).click()
  await expect(page.locator('article > p').filter({hasText: /^Assigned ·/})).toBeVisible()

  await login('worker')
  await page.goto(issue)
  await page.getByRole('button', {name: 'Start work'}).click()
  await page.getByLabel('Resolution notes').fill('Clamps installed')
  const photo = await sharp({create: {width: 8, height: 8, channels: 3, background: '#2288cc'}}).jpeg().toBuffer()
  await page.getByLabel('Resolution photo', {exact: false}).setInputFiles({name: 'work.jpg', mimeType: 'image/jpeg', buffer: photo})
  await page.getByRole('button', {name: 'Resolve issue'}).click()
  await expect(page.locator('article > p').filter({hasText: /^Resolved ·/})).toBeVisible()
  const id = new URL(issue).pathname.split('/').at(-1)
  const response = await page.request.get('/api/issues/' + id)
  const {evidence} = await response.json()
  expect(evidence).toHaveLength(1)
  const mediaPath = '/api/media/' + evidence[0].id + '/access'
  const signed = await page.request.get(mediaPath)
  expect(signed.status()).toBe(200)
  const signedPhoto = await signed.json()
  expect(signedPhoto.expiresIn).toBe(60)
  const photoResponse = await page.request.get(signedPhoto.url)
  expect(photoResponse.status()).toBe(200)
  expect(photoResponse.headers()['content-type']).toContain('image/jpeg')

  await login('supervisor')
  await page.goto(issue)
  await page.getByRole('button', {name: 'Verify resolution'}).click()
  await page.getByRole('button', {name: 'Close issue'}).click()
  await expect(page.locator('article > p').filter({hasText: /^Closed ·/})).toBeVisible()
  await page.getByLabel('Reason for reopening').fill('Inspect the base channel again')
  await page.getByRole('button', {name: 'Reopen issue'}).click()
  await expect(page.locator('article > p').filter({hasText: /^Reviewed ·/})).toBeVisible()
  await expect(page.getByText('Inspect the base channel again')).toBeVisible()

  await login('admin')
  expect((await page.request.get('/api/issues/' + id)).status()).toBe(404)
  expect((await page.request.get(mediaPath)).status()).toBe(404)
})
