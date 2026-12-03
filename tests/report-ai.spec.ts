import {mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {encodeVoice} from '../src/lib/media/wav'
import {expect, test} from '@playwright/test'
import {manualWorkflowPassword} from './support/manual-target'

const password = manualWorkflowPassword(process.env)
test.skip(!password || process.env.SITEPROOF_AI_PROVIDER === 'live',
  'Requires a local or explicitly opted-in hosted Supabase with the AI migration and mock providers')
const audio = test.extend({
  launchOptions: async ({launchOptions}, runFixture) => {
    const directory = mkdtempSync(join(tmpdir(), 'siteproof-fake-mic-'))
    try {
      const path = join(directory, 'tone.wav')
      writeFileSync(path, encodeVoice(Int16Array.from({length: 16000}, (_, i) => Math.round(8000 * Math.sin(i / 8)))))
      await runFixture({...launchOptions, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
        '--use-file-for-fake-audio-capture=' + path]})
    } finally {
      rmSync(directory, {recursive: true, force: true})
    }
  },
})
audio.use({
  trace: 'off', viewport: {width: 360, height: 800},
})

audio('reviews a persisted transcript and explicitly confirms an edited AI draft', async ({page}) => {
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
  const notes = 'Synthetic railing snag ' + crypto.randomUUID()
  await page.getByLabel('Describe the issue').fill(notes)
  await page.getByRole('button', {name: 'Record voice'}).click()
  await expect(page.getByText('Recording. Stops after 30 seconds.')).toBeVisible()
  // Capture enough active samples to exceed the transcription silence threshold.
  await new Promise(resolve => setTimeout(resolve, 600))
  await page.getByRole('button', {name: 'Stop recording'}).click()
  await expect(page.locator('audio')).toHaveAttribute('src', /^blob:/)
  await page.getByRole('button', {name: 'Submit report'}).click()
  await expect(page.getByText(notes, {exact: true})).toBeVisible()
  const url = new URL(page.url())
  const id = url.pathname.split('/').pop()
  const request = '/api/reports/' + id
  const headers = {origin: url.origin}
  expect((await page.request.post(request + '/ai', {headers})).status()).toBe(403)

  await login('isolated')
  expect((await page.request.post(request + '/ai', {headers})).status()).toBe(404)
  await login('supervisor')
  await page.goto(url.href)
  await expect(page.getByText('Mock transcript for review.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Mock transcript for review.')).toBeVisible()
  await expect(page.getByText('Drafts ready for human review.')).toBeVisible()
  await expect(page.getByRole('heading', {name: 'Mock transcript'})).toBeVisible()
  await expect(page.getByText('Mock AI suggestions', {exact: true})).toBeVisible()
  expect((await (await page.request.get(request)).json()).issues).toEqual([])
  await page.getByRole('button', {name: 'Replace form with AI suggestions'}).click()
  await expect(page.getByLabel('Description')).toHaveValue('Review the attached evidence.')
  await expect(page.getByLabel('Location')).toHaveValue('')
  await page.getByLabel('Issue title').fill('Reviewed railing snag')
  await page.getByRole('button', {name: 'Save draft edits'}).click()
  await expect(page.getByText('Draft edits saved.')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Issue title')).toHaveValue('Reviewed railing snag')
  await page.getByRole('button', {name: 'Confirm issues'}).click()
  await expect(page.getByRole('link', {name: /Reviewed railing snag/})).toBeVisible()
  const data = await (await page.request.get(request)).json()
  expect(data.issues).toMatchObject([{title: 'Reviewed railing snag', location: null, status: 'reviewed'}])
})
