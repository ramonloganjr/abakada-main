import { test, expect } from './fixtures'

// "Available offline" means a learner with no connection can open the path, any
// tool in it, refresh, and come back to it from a fresh tab. These tests cut the
// network for real and do exactly that.

const PATH = 'digital-foundations'

async function download(page, base) {
  await page.goto(`${base}/learning-paths/${PATH}`)
  await expect(page.locator('.offline-pack__hint').first()).toContainText(/\d (KB|MB).*\d (KB|MB)/)
  await page.locator('.offline-pack__btn').click()
  await expect(page.locator('.offline-pack--ready')).toBeVisible({ timeout: 30_000 })
}

for (const { base, title, html, saved } of [
  { base: '', title: "You're offline", html: 'en', saved: 'Saved on this device' },
  { base: '/tl', title: 'Offline ka', html: 'tl', saved: 'Naka-save sa device na ito' },
]) {
  test(`a downloaded path opens with no connection (${html})`, async ({ page, context }) => {
    const toolIds = await (await context.request.get('/assets/data/learning-paths.json')).json()
      .then((d) => [...new Set(d.toolkits.find((t) => t.id === PATH).stages.flatMap((s) => s.toolIds))])
    await download(page, base)
    await page.close()
    await context.setOffline(true)

    // A fresh tab, straight to the path.
    const tab = await context.newPage()
    await tab.goto(`${base}/learning-paths/${PATH}`)
    await expect(tab.locator('h1')).toContainText('Digital Foundations')
    await expect(tab.locator('html')).toHaveAttribute('lang', html)
    await expect(tab.locator('.offline-pack--ready')).toBeVisible()

    // Every tool in the path, opened directly.
    for (const id of toolIds) {
      await tab.goto(`${base}/tools/${id}`)
      await expect(tab.locator('.tool-detail__definition'), `${base}/tools/${id}`).toBeVisible()
    }

    // The way in, from the list and from the home page.
    await tab.goto(`${base}/learning-paths`)
    await tab.locator(`a[href="${base}/learning-paths/${PATH}"]`).first().click()
    await expect(tab.locator('h1')).toContainText('Digital Foundations')
    await tab.goto(base || '/')
    await expect(tab.locator('.hero__title')).toBeVisible()

    // Something that was never saved says so, in the right language, and points
    // back to what was.
    await tab.goto(`${base}/tools/blender`)
    await expect(tab.locator('h1')).toHaveText(title)
    await expect(tab.locator('#saved')).toContainText(saved)
    await tab.locator('#saved a').click()
    await expect(tab.locator('h1')).toContainText('Digital Foundations')
  })
}

test('the homepage opens offline after one visit', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.goto('/')
  await expect(page.locator('.hero__title')).toBeVisible()
  await expect(page.locator('.tool-card, .card').first()).toBeVisible()
})

test('an in-app link to a page that was not saved ends at the offline page, not an error', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.locator('footer a[href="/terms"]').first().click()
  await expect(page.locator('h1')).toHaveText("You're offline")
})

test('a download with a missing file is reported, and can be finished', async ({ page, context }) => {
  let block = true
  // The first load happens before the service worker takes over, so blocking a
  // tool's page here affects only the download.
  await context.route('**/tools/libreoffice', (route) => (block ? route.abort() : route.continue()))
  await page.goto(`/learning-paths/${PATH}`)
  await page.locator('.offline-pack__btn').click()
  await expect(page.locator('.offline-pack__error')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.offline-pack--ready')).toHaveCount(0)

  block = false
  await page.locator('.offline-pack__btn').click()
  await expect(page.locator('.offline-pack--ready')).toBeVisible({ timeout: 30_000 })
})

test('"Available offline" disappears when the browser has cleared the files', async ({ page }) => {
  await download(page, '')
  await page.evaluate(() => caches.delete('abakada-packs'))
  await page.reload()
  await expect(page.locator('.offline-pack__error')).toBeVisible()
  await expect(page.locator('.offline-pack--ready')).toHaveCount(0)
})

test('packs saved by the old format are not reported as ready', async ({ page }) => {
  await page.goto(`/learning-paths/${PATH}`)
  await page.evaluate((id) => {
    localStorage.setItem('abakada_packs', JSON.stringify({ [id]: { urls: ['/assets/data/tools.json'], bytes: 1, count: 1, downloadedAt: '2026-01-01' } }))
  }, PATH)
  await page.reload()
  await expect(page.locator('.offline-pack__error')).toBeVisible()
  await expect(page.locator('.offline-pack--ready')).toHaveCount(0)
})
