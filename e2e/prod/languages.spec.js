import { test, expect } from './fixtures'

// A reader who picks a language keeps it: through links, refreshes and the next
// visit. Each of these failed on the live site while the dev-server tests passed.

const LANGS = [
  { code: 'tl', html: 'tl', notice: 'Sa Ingles pa lang ang nilalaman ng pahinang ito' },
  { code: 'ilo', html: 'ilo', notice: 'Iti Ingles laeng pay ti linaon daytoy a panid' },
  { code: 'bis', html: 'ceb', notice: 'Sa Ingles pa lang ang sulod niini nga panid' },
]

const path = (page) => new URL(page.url()).pathname

for (const { code, html, notice } of LANGS) {
  test(`${code}: from the list of paths to a tool and back through a refresh`, async ({ page }) => {
    await page.goto(`/${code}/learning-paths`)
    await page.keyboard.press('Escape')
    await page.locator('a[href*="/learning-paths/digital-foundations"]').first().click()
    await expect(page).toHaveURL(`/${code}/learning-paths/digital-foundations`)
    await expect(page.locator('.language-notice')).toContainText(notice)

    const refreshed = await page.reload()
    expect(refreshed.status()).toBe(200)
    await expect(page.locator('html')).toHaveAttribute('lang', html)
    await expect(page.locator('.language-notice')).toContainText(notice)

    const tool = await page.goto(`/${code}/tools/libreoffice`)
    expect(tool.status()).toBe(200)
    await expect(page.locator('h1')).toHaveText('LibreOffice')
    await page.locator('.tool-detail__related-list a').first().click()
    await expect(page).toHaveURL(new RegExp(`/${code}/tools/`))
  })

  test(`${code}: every link on the main pages stays in the language and opens`, async ({ page, request }) => {
    const seen = new Set()
    for (const from of ['', '/about', '/faq', '/learning-paths', '/educators', '/students', '/guide', '/sitemap', '/partnerships', '/learning-paths/digital-foundations', '/tools/gimp']) {
      await page.goto(`/${code}${from}`)
      await expect(page.locator('.brand-loader')).toHaveCount(0)
      await expect(page.locator('footer a').first()).toBeAttached()
      const hrefs = await page.locator('a[href^="/"]').evaluateAll((els) => els.map((el) => el.getAttribute('href')))
      hrefs.filter((h) => !h.startsWith('/assets/')).forEach((h) => seen.add(`${h.split(/[?#]/)[0]} (on ${from || '/'})`))
    }
    const leaving = [...seen].filter((s) => !new RegExp(`^/${code}(/| |$)`).test(s))
    expect(leaving, 'links that drop the language').toEqual([])

    const broken = []
    for (const href of new Set([...seen].map((s) => s.split(' ')[0]))) {
      const res = await request.get(href)
      if (res.status() !== 200) broken.push(`${href} ${res.status()}`)
    }
    expect(broken).toEqual([])
  })
}

test('arriving on a language address is remembered on the next visit', async ({ page }) => {
  await page.goto('/ilo/about')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ilo')
  await page.goto('/about')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ilo')
})

test('the English version offered on an untranslated page is English, and stays so', async ({ page }) => {
  await page.goto('/tl/tools/libreoffice')
  await page.locator('.language-notice button').click()
  await expect(page).toHaveURL('/tools/libreoffice')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('.language-notice')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  expect(path(page)).toBe('/tools/libreoffice')
})

test('an unknown address is a real 404 that still shows the site', async ({ page }) => {
  const res = await page.goto('/tl/walang-ganito')
  expect(res.status()).toBe(404)
  await expect(page.locator('h1')).toHaveText('Hindi Nahanap ang Pahina')
})
