import {expect, test} from '@playwright/test'

test.use({viewport: {width: 360, height: 800}})

test('worker navigation and report preview', async ({page}) => {
  await page.goto('/en-IN')
  await expect(page.getByRole('heading', {name: 'Hello, Meera'})).toBeVisible()
  const nav = page.getByRole('navigation', {name: 'Worker navigation'})
  await nav.getByRole('link', {name: 'My Reports'}).click()
  await page.getByRole('link', {name: /Clamps missing/}).click()
  await expect(page.getByText(/two clamps missing/)).toHaveAttribute('lang', 'mr-IN')
  await nav.getByRole('link', {name: 'My Work'}).click()
  await expect(page.getByRole('heading', {name: 'No assigned work'})).toBeVisible()
  await nav.getByRole('link', {name: 'Profile'}).click()
  await expect(page.getByText(/DEMO-104/)).toBeVisible()
  await nav.getByRole('link', {name: 'Home'}).click()
  const report = page.getByRole('link', {name: 'Report an issue'})
  const touchTargets = [report, ...await nav.getByRole('link').all()]
  for (const target of touchTargets) {
    const bounds = await target.boundingBox()
    expect(bounds?.width).toBeGreaterThanOrEqual(48)
    expect(bounds?.height).toBeGreaterThanOrEqual(48)
  }
  await report.click()
  await page.getByLabel('Reported location').fill('Level 3')
  await page.getByLabel('Notes (optional)').press('Enter')
  await expect(page.getByLabel('Reported location')).toHaveValue('Level 3')
  for (const name of ['Take a photo', 'Record a voice note', 'Submit report']) {
    await expect(page.getByRole('button', {name})).toBeDisabled()
  }
  await expect(page.getByText('Submitting and saving are unavailable in this preview.')).toBeVisible()
  await expect(page.getByText(/^(Submitted|Synced|AI Completed)$/)).toHaveCount(0)
  await page.goto('/en-IN/reports/unknown')
  await expect(page.getByRole('heading', {name: 'This page could not be found.'})).toBeVisible()
})

test('language links preserve the page and remember preference', async ({page}) => {
  await page.goto('/en-IN/reports/new')
  await page.getByRole('link', {name: 'हिन्दी'}).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN')
  await expect(page.getByRole('heading', {name: 'समस्या की रिपोर्ट करें'})).toBeVisible()
  await expect(page.getByLabel('समस्या कहाँ है?')).toBeVisible()
  await page.getByRole('link', {name: 'मराठी'}).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'mr-IN')
  await expect(page.getByRole('heading', {name: 'समस्येचा अहवाल द्या'})).toBeVisible()
  await expect(page.getByLabel('समस्या कुठे आहे?')).toBeVisible()
  await page.goto('/')
  await expect(page).toHaveURL(/\/mr-IN$/)
  await page.getByRole('link', {name: 'English'}).click()
  await expect(page.getByRole('heading', {name: 'Hello, Meera'})).toBeVisible()
})

test('connectivity reflects browser events and qualifies server reachability', async ({page, context}) => {
  await page.goto('/en-IN')
  await expect(page.getByRole('banner').getByRole('status')).toContainText('Browser online')
  await context.setOffline(true)
  await expect(page.getByRole('banner').getByRole('status')).toContainText('Browser offline')
  await expect(page.getByRole('banner').getByRole('status')).toContainText('Server reachability is unchecked.')
  await context.setOffline(false)
  await expect(page.getByRole('banner').getByRole('status')).toContainText('Browser online')
})

for (const width of [320, 360, 390, 412, 768, 1440]) {
  test(`worker pages reflow at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 800})
    for (const path of ['', '/reports/new', '/reports', '/reports/SP-103', '/work', '/profile']) {
      await page.goto('/mr-IN' + path)
      await expect(page.getByRole('heading', {level: 1})).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
  })
}
