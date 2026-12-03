import {expect, test} from '@playwright/test'
import sharp from 'sharp'
import {manualWorkflowPassword} from './support/manual-target'

const password = process.env.SITEPROOF_PHASE3_HOSTED === '1' ? undefined : manualWorkflowPassword(process.env)
test.skip(!password, 'Requires a loopback Supabase stack with the report media migration')
test.use({
  trace: 'off', viewport: {width: 360, height: 800},
  launchOptions: {args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']},
})

test('captures report evidence and recovers an interrupted upload without duplicates', async ({page}) => {
  test.setTimeout(90_000)
  async function login(role: string) {
    await page.context().clearCookies()
    await page.goto('/en-IN/login')
    await page.getByLabel('Work email').fill(role + '@siteproof.example')
    await page.getByLabel('Password').fill(password ?? '')
    await page.getByRole('button', {name: 'Sign in', exact: true}).click()
    await expect(page).toHaveURL(/\/en-IN$/)
  }

  await login('worker')
  await page.getByRole('link', {name: 'Report an issue'}).click()
  const photo = await sharp({create: {width: 8, height: 8, channels: 3, background: '#2288cc'}}).png().toBuffer()
  const pickPhoto = () => page.getByLabel('Choose photo').setInputFiles({name: 'site.png', mimeType: 'image/png', buffer: photo})
  await pickPhoto()
  await expect(page.getByRole('img', {name: 'Report photo'})).toBeVisible()
  await page.getByRole('button', {name: 'Remove photo'}).click()
  await expect(page.getByRole('img', {name: 'Report photo'})).toHaveCount(0)
  await pickPhoto()

  await page.getByRole('button', {name: 'Record voice'}).click()
  await expect(page.getByText('Recording. Stops after 30 seconds.')).toBeVisible()
  await page.getByRole('button', {name: 'Stop recording'}).click()
  await expect(page.locator('audio')).toHaveAttribute('src', /^blob:/, {timeout: 10_000})

  let interrupted: {url: string; bytes: Buffer} | undefined
  await page.route('**/api/reports/*/media/*', async route => {
    const outgoing = route.request()
    const bytes = outgoing.postDataBuffer()
    if (!interrupted && outgoing.headers()['content-type'] === 'image/jpeg' && bytes) {
      const uploaded = await route.fetch()
      expect(uploaded.status()).toBe(200)
      interrupted = {url: outgoing.url(), bytes}
      await route.abort()
      return
    }
    await route.continue()
  })
  await page.getByRole('button', {name: 'Submit report'}).click()
  const retry = page.getByRole('button', {name: 'Retry submission'})
  await expect(retry).toBeVisible()
  expect(interrupted).toBeDefined()
  const {url, bytes} = interrupted!
  const origin = new URL(url).origin
  const premature = await page.request.post(url.split('/media/')[0] + '/finalise', {headers: {origin}, data: {}})
  expect(premature.status()).toBe(409)
  const duplicate = await page.request.put(url, {headers: {origin, 'content-type': 'image/jpeg'}, data: bytes})
  expect(duplicate.status()).toBe(200)

  await retry.click()
  await expect(page).toHaveURL(/\/reports\/[0-9a-f-]+$/)
  const reportUrl = page.url()
  const reportId = new URL(reportUrl).pathname.split('/').at(-1)
  const detail = await page.request.get('/api/reports/' + reportId)
  expect(detail.status()).toBe(200)
  const {report, media} = await detail.json()
  expect(report.notes).toBeNull()
  expect(media).toHaveLength(2)
  const voice = media.find((item: {kind: string}) => item.kind === 'voice')
  expect(voice.duration_ms).toBeGreaterThan(0)
  expect(voice.duration_ms).toBeLessThanOrEqual(30_000)

  await login('supervisor')
  await page.goto(reportUrl)
  await page.getByRole('button', {name: 'Show photo'}).click()
  await expect(page.getByRole('img', {name: 'Report photo'})).toHaveAttribute('src', /\/object\/sign\/report-evidence\//)
  await page.getByRole('button', {name: 'Load voice recording'}).click()
  await expect(page.locator('audio')).toHaveAttribute('src', /\/object\/sign\/report-evidence\//)

  await login('isolated')
  expect((await page.request.get('/api/reports/' + reportId)).status()).toBe(404)
  expect((await page.request.get('/api/media/' + voice.id + '/access?source=report')).status()).toBe(404)
})
