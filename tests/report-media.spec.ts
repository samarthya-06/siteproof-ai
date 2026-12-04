import {createHash} from 'node:crypto'
import {expect, test} from '@playwright/test'
import sharp from 'sharp'
import {voiceDuration} from '../src/lib/media/wav'
import type {ReportEvidence} from '../src/lib/workflow/domain'
import {manualWorkflowPassword} from './support/manual-target'

const password = manualWorkflowPassword(process.env)
test.skip(!password, 'Requires local synthetic accounts or explicit hosted opt-in and the report media migration')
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
  const {report, media}: {report: {notes: string | null}; media: ReportEvidence[]} = await detail.json()
  expect(report.notes).toBeNull()
  expect(media).toHaveLength(2)
  const voice = media.find(item => item.kind === 'voice')
  const image = media.find(item => item.kind === 'photo')
  if (!voice || !image) throw new Error('Expected both report evidence types')
  expect(voice.duration_ms).toBeGreaterThan(0)
  expect(voice.duration_ms).toBeLessThanOrEqual(30_000)

  await login('supervisor')
  await page.goto(reportUrl)
  for (const [item, selector, action] of [
    [image, 'img[alt="Report photo"]', 'Show photo'],
    [voice, 'audio', 'Load voice recording'],
  ] as const) {
    await page.getByRole('button', {name: action}).click()
    const preview = page.locator(selector)
    await expect.poll(async () => Boolean(await preview.getAttribute('src'))).toBe(true)
    const signed = new URL((await preview.getAttribute('src')) ?? '')
    expect(signed.origin).toBe(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').origin)
    expect(signed.pathname).toBe('/storage/v1/object/sign/report-evidence/' + reportId + '/' + item.id)
    const object = await page.request.get(signed.href)
    expect(object.status()).toBe(200)
    expect(object.headers()['content-type']?.split(';')[0]).toBe(item.mime)
    const body = await object.body()
    expect(body.length).toBe(item.byte_size)
    expect(createHash('sha256').update(body).digest('hex')).toBe(item.sha256)
    if (item.kind === 'voice') expect(voiceDuration(body)).toBe(item.duration_ms)
    else expect((await sharp(body).metadata()).format).toBe('jpeg')
  }

  await login('isolated')
  expect((await page.request.get('/api/reports/' + reportId)).status()).toBe(404)
  expect((await page.request.get('/api/media/' + voice.id + '/access?source=report')).status()).toBe(404)
})

test('times out stalled microphone setup, releases tracks and records on retry', async ({page}) => {
  await page.addInitScript(() => {
    const device = navigator.mediaDevices
    const getUserMedia = device.getUserMedia.bind(device)
    const tracks: MediaStreamTrack[] = []
    const resume = AudioContext.prototype.resume
    let stalled = false
    AudioContext.prototype.resume = function () {
      if (stalled) return resume.call(this)
      stalled = true
      return new Promise<void>(() => {})
    }
    Object.defineProperty(window, 'testMicTracks', {value: tracks})
    device.getUserMedia = async options => {
      const stream = await getUserMedia(options)
      tracks.push(...stream.getTracks())
      return stream
    }
  })
  await page.goto('/en-IN/login')
  await page.getByLabel('Work email').fill('worker@siteproof.example')
  await page.getByLabel('Password').fill(password ?? '')
  await page.getByRole('button', {name: 'Sign in', exact: true}).click()
  await page.getByRole('link', {name: 'Report an issue'}).click()
  await page.clock.install()
  const trackStates = () => page.evaluate(() => {
    const {testMicTracks} = window as Window & {testMicTracks?: MediaStreamTrack[]}
    return testMicTracks?.map(track => track.readyState)
  })
  await page.getByRole('button', {name: 'Record voice'}).click()
  await expect(page.getByText('Starting microphone. Allow access if asked.')).toBeVisible()
  await expect.poll(trackStates).toEqual(['live'])
  await page.clock.fastForward(12_000)
  await expect(page.getByRole('alert').filter({hasText: 'Microphone setup timed out'})).toBeVisible()
  await expect.poll(trackStates).toEqual(['ended'])
  await page.getByRole('button', {name: 'Record voice'}).click()
  await expect(page.getByText('Recording. Stops after 30 seconds.')).toBeVisible()
  await page.getByRole('button', {name: 'Stop recording'}).click()
  await expect(page.locator('audio')).toHaveAttribute('src', /^blob:/, {timeout: 10_000})
})
