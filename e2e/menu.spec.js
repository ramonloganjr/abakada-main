import { test, expect } from '@playwright/test'
import { closeDockedMenu, gotoStaticPage } from './helpers.js'

// The category menu used to lie on top of every non-home page from 768px up,
// covering the left of the text until the visitor clicked somewhere else. The 404
// page had no way to close it at all.

test.beforeEach(async ({ page }) => {
  await page.route((url) => url.hostname !== 'localhost', (route) => route.abort())
  await page.addInitScript(() => {
    localStorage.setItem('abakada-consent', 'denied')
    localStorage.setItem('abakada_onboarding_role', 'student')
  })
})

const menu = (page) => page.locator('#sidebar')

for (const path of ['/tools/libreoffice', '/guide', '/no-such-page']) {
  for (const width of [768, 1024, 1279, 1280, 1440, 1700]) {
    test(`the menu does not cover ${path} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await gotoStaticPage(page, path)

      if (width < 1280) {
        await expect(menu(page)).toBeHidden()
        return
      }
      await expect(menu(page)).toBeVisible()
      for (const part of ['.site-main', '.site-footer']) {
        await expect
          .poll(async () => {
            const [m, p] = [await menu(page).boundingBox(), await page.locator(part).boundingBox()]
            // The page may still be drawing: measure again.
            return m && p ? p.x - (m.x + m.width) : -1
          })
          .toBeGreaterThanOrEqual(0)
      }
    })
  }
}

test('using the page leaves the docked menu alone', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 })
  await gotoStaticPage(page, '/tools/libreoffice')

  await page.locator('.install-guide summary').click()
  await page.keyboard.press('Escape')
  // Long enough for the slide-away animation the old version would have started.
  await page.waitForTimeout(500)
  await expect(menu(page)).toBeInViewport()
})

test('a closed menu stays closed on the next page', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 })
  await gotoStaticPage(page, '/tools/libreoffice')
  await closeDockedMenu(page)

  await page.locator('.site-footer a[href="/faq"]').first().click()
  await expect(page).toHaveURL(/\/faq$/)
  await expect(menu(page)).toBeHidden()

  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  await expect(menu(page)).toBeVisible()
})

test('below 1280px the header button opens the menu and Escape closes it', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 })
  await gotoStaticPage(page, '/tools/libreoffice')

  const button = page.locator('#menu-toggle')
  await button.click()
  await expect(menu(page)).toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'true')

  await page.keyboard.press('Escape')
  await expect(menu(page)).toBeHidden()
  await expect(button).toBeFocused()
})
