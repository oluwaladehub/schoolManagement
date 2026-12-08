import { expect, test } from '@playwright/test'

test('homepage renders on first visit and reload without React runtime errors', async ({ page }) => {
  const runtimeErrors: string[] = []
  page.on('pageerror', error => runtimeErrors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' && /invalid hook call/i.test(message.text())) runtimeErrors.push(message.text())
  })
  // External photos should not determine whether the app can start.
  await page.route('**/images.unsplash.com/**', route => route.abort())

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/welcome to wesley nur & pri/i)
  await expect(page.getByRole('link', { name: 'Explore admissions' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/welcome to wesley nur & pri/i)
  expect(runtimeErrors).toEqual([])
})
