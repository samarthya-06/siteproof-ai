import {expect, test} from '@playwright/test'

test.use({viewport: {width: 360, height: 800}})

test('protected routes and API require an employee session', async ({page, request}) => {
  for (const route of ['', '/reports', '/reports/new', '/work', '/profile']) {
    await page.goto('/en-IN' + route)
    await expect(page).toHaveURL(/\/en-IN\/login$/)
    await expect(page.getByRole('heading', {name: 'Employee sign-in'})).toBeVisible()
    await expect(page.getByRole('navigation', {name: 'Worker navigation'})).toHaveCount(0)
  }
  const response = await request.get('/api/sites')
  expect(response.status()).toBe(401)
  expect(response.headers()['cache-control']).toContain('no-store')
  await expect(response.json()).resolves.toMatchObject({code: 'authentication_required'})
})

test('login language links preserve the page and remember preference', async ({page}) => {
  await page.goto('/en-IN/login')
  await page.getByRole('link', {name: 'हिन्दी'}).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN')
  await expect(page.getByRole('heading', {name: 'कर्मचारी साइन इन'})).toBeVisible()
  await expect(page.getByLabel('कार्यस्थल का ईमेल')).toBeVisible()
  await page.getByRole('link', {name: 'मराठी'}).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'mr-IN')
  await expect(page.getByLabel('कामाचा ईमेल')).toBeVisible()
  await page.goto('/')
  await expect(page).toHaveURL(/\/mr-IN\/login$/)
  await page.getByRole('link', {name: 'English'}).click()
  await expect(page.getByRole('heading', {name: 'Employee sign-in'})).toBeVisible()
})

test('connectivity reflects browser events and qualifies server reachability', async ({page, context}) => {
  await page.goto('/en-IN/login')
  const status = page.getByRole('banner').getByRole('status')
  await expect(status).toContainText('Browser online')
  await context.setOffline(true)
  await expect(status).toContainText('Browser offline')
  await expect(status).toContainText('Server reachability is unchecked.')
  await context.setOffline(false)
  await expect(status).toContainText('Browser online')
})

for (const width of [320, 360, 390, 412, 768, 1440]) {
  test(`employee login reflows at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 800})
    await page.goto('/mr-IN/login')
    await expect(page.getByRole('heading', {level: 1})).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    for (const field of ['कामाचा ईमेल', 'पासवर्ड']) {
      const bounds = await page.getByLabel(field).boundingBox()
      expect(bounds?.height).toBeGreaterThanOrEqual(48)
    }
  })
}
