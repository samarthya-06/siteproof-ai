import {expect, test} from '@playwright/test'
import sharp from 'sharp'
import {manualWorkflowPassword} from './support/manual-target'

const password = manualWorkflowPassword(process.env)
test.skip(!password, 'Requires local synthetic accounts or explicit hosted opt-in')
test.use({trace: 'off', viewport: {width: 360, height: 800}, timezoneId: 'Asia/Kolkata'})

test('manual report to closed and reopened issue', async ({page}) => {
  test.setTimeout(90_000)
  page.setDefaultTimeout(12_000)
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
  await expect(page.getByText(note, {exact: true})).toBeVisible()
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

  await page.reload()
  await expect(page.getByLabel('Deadline')).toHaveValue('2027-01-30T10:00')

  await login('worker')
  await page.goto(issue)
  await page.getByRole('button', {name: 'Start work'}).click()
  await page.getByLabel('Resolution notes').fill('Clamps installed')
  const photo = await sharp({create: {width: 8, height: 8, channels: 3, background: '#2288cc'}}).jpeg().toBuffer()
  const id = new URL(issue).pathname.split('/').at(-1)
  const extraPhoto = await page.request.put('/api/issues/' + id + '/attachments/' + crypto.randomUUID(), {
    headers: {origin: new URL(issue).origin, 'content-type': 'image/jpeg'}, data: photo,
  })
  expect(extraPhoto.status()).toBe(200)
  await page.getByLabel('Resolution photo', {exact: false}).setInputFiles({name: 'work.jpg', mimeType: 'image/jpeg', buffer: photo})
  await page.getByRole('button', {name: 'Resolve issue'}).click()
  await expect(page.locator('article > p').filter({hasText: /^Resolved ·/})).toBeVisible()
  const response = await page.request.get('/api/issues/' + id)
  const {evidence} = await response.json()
  expect(evidence).toHaveLength(2)
  const linked = evidence.find((item: {resolution_version: number | null}) => item.resolution_version !== null)
  const mediaPath = '/api/media/' + linked.id + '/access'
  const signed = await page.request.get(mediaPath)
  expect(signed.status()).toBe(200)
  const signedPhoto = await signed.json()
  expect(signedPhoto.expiresIn).toBe(60)
  const photoResponse = await page.request.get(signedPhoto.url)
  expect(photoResponse.status()).toBe(200)
  expect(photoResponse.headers()['content-type']).toContain('image/jpeg')

  await login('supervisor')
  await page.goto(issue)
  await expect(page.getByRole('region', {name: 'Current resolution photos'}).getByRole('button', {name: 'Open photo'})).toHaveCount(1)
  await expect(page.getByRole('region', {name: 'Photos without a resolution link'}).getByRole('button', {name: 'Open photo'})).toHaveCount(1)
  await page.getByRole('button', {name: 'Verify resolution'}).click()
  await page.getByRole('button', {name: 'Close issue'}).click()
  await expect(page.locator('article > p').filter({hasText: /^Closed ·/})).toBeVisible()
  await page.getByLabel('Reason for reopening').fill('Inspect the base channel again')
  await page.getByRole('button', {name: 'Reopen issue'}).click()
  await expect(page.locator('article > p').filter({hasText: /^Reviewed ·/})).toBeVisible()
  await expect(page.getByText('Inspect the base channel again')).toBeVisible()
  await expect(page.getByRole('region', {name: 'Current resolution photos'})).toHaveCount(0)
  await expect(page.getByRole('region', {name: 'Historical resolution photos'}).getByRole('button', {name: 'Open photo'})).toHaveCount(1)

  await login('admin')
  expect((await page.request.get('/api/issues/' + id)).status()).toBe(404)
  expect((await page.request.get(mediaPath)).status()).toBe(404)
})
