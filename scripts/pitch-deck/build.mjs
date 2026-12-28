#!/usr/bin/env node
// Prints the downloadable pitch deck: `npm run build && npm run deck`.
//
// Screenshots come from the built site, numbers from its data, and colours and
// type from its stylesheets, so the PDF cannot drift from the product the way a
// deck kept in a separate slide program does. Edit the text in slides.mjs.
//
// Pass --preview <folder> to also save every slide as a PNG.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { startServer } from '../serve-dist.mjs'
import { gatherFacts } from './facts.mjs'
import { deckHtml } from './slides.mjs'

const PORT = 4179
const ORIGIN = `http://localhost:${PORT}`
const repo = (path) => new URL(`../../${path}`, import.meta.url)
const PDF = repo('public/assets/doc/Abakada-Impact-Pitch-Deck-2026.pdf')
const preview = process.argv.includes('--preview') ? process.argv[process.argv.indexOf('--preview') + 1] : null

const server = await startServer({ port: PORT })
const browser = await chromium.launch()
try {
  const facts = gatherFacts()
  const shots = { ...(await screenshots()), 'flag.png': readFileSync(new URL('./philippine-flag.png', import.meta.url)) }

  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })
  const css = ['src/styles/inter.css', 'src/styles/base.css', 'src/styles/themes.css', 'scripts/pitch-deck/deck.css'].map((f) => readFileSync(repo(f), 'utf8')).join('\n')
  await page.route(`${ORIGIN}/deck`, (route) => route.fulfill({ contentType: 'text/html', body: deckHtml(facts, css) }))
  await page.route(`${ORIGIN}/deck-shots/*`, (route) => route.fulfill({ contentType: 'image/png', body: shots[route.request().url().split('/').pop()] }))
  await page.goto(`${ORIGIN}/deck`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  if (!(await page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Inter') && f.status === 'loaded')))) throw new Error('The Inter font did not load')

  const problems = await page.evaluate(findLayoutProblems)
  if (preview) {
    mkdirSync(preview, { recursive: true })
    const all = await page.locator('.slide').all()
    for (const [i, slide] of all.entries()) await slide.screenshot({ path: `${preview}/${String(i + 1).padStart(2, '0')}.png` })
  }
  if (problems.length) throw new Error(`The slides do not fit:\n${problems.join('\n')}`)

  await page.emulateMedia({ media: 'screen' })
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, outline: true })
  writeFileSync(PDF, pdf)
  // What this PDF says, so tests can tell when the site has moved on.
  const record = { ...facts, sha256: createHash('sha256').update(pdf).digest('hex') }
  writeFileSync(repo('scripts/pitch-deck/printed.json'), JSON.stringify(record, null, 2) + '\n')
  console.log(`[deck] ${Math.round(pdf.length / 1024)} KB, figures as of ${facts.asOf}`)
} finally {
  await browser.close()
  server.close()
}

async function screenshots() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme: 'dark', serviceWorkers: 'block' })
  await context.route((url) => url.hostname !== 'localhost', (route) => route.abort())
  const open = async (path, role) => {
    const page = await context.newPage()
    await page.addInitScript((r) => {
      localStorage.setItem('abakada-consent', 'denied')
      if (r) localStorage.setItem('abakada_onboarding_role', r)
    }, role)
    await page.goto(ORIGIN + path, { waitUntil: 'networkidle' })
    return page
  }
  const shoot = async (page, clip) => {
    await page.waitForTimeout(1200) // entrance animations
    return page.screenshot({ clip })
  }

  const home = await open('/', 'student')
  const tool = await open('/tools/libreoffice', 'student')
  const roles = await open('/')
  const picker = roles.locator('.onboarding-modal')
  await roles.getByRole('button', { name: 'Help me get started' }).click()
  await roles.waitForTimeout(1200)
  const box = await picker.boundingBox()
  const height = box.height + 48
  const width = height * 1.52 // the shape of the picture on the slide
  return {
    'home.png': await shoot(home),
    'tool.png': await shoot(tool),
    'roles.png': await shoot(roles, { x: box.x + box.width / 2 - width / 2, y: box.y - 24, width, height }),
  }
}

// Runs in the page. Text that spills out of its slide or runs into the footer is
// invisible in the source and obvious in the PDF.
function findLayoutProblems() {
  const problems = []
  document.querySelectorAll('.slide').forEach((slide, i) => {
    const box = slide.getBoundingClientRect()
    const foot = slide.querySelector('.slide__foot')
    const floor = foot ? foot.getBoundingClientRect().top - box.top : 720 - 24
    for (const el of slide.querySelectorAll('.slide *')) {
      if (el.closest('.slide__foot')) continue
      if (el.matches('.body, .cover, .contact')) continue // these stretch to fill the slide
      const r = el.getBoundingClientRect()
      if (r.right > box.right - 40 || r.bottom - box.top > floor || r.left < box.left + 40) {
        problems.push(`slide ${i + 1}: ${el.className || el.tagName} "${(el.textContent || el.getAttribute('alt') || '').trim().slice(0, 40)}" ends at ${Math.round(r.right - box.left)}, ${Math.round(r.bottom - box.top)}`)
      }
    }
    for (const img of slide.querySelectorAll('img')) if (!img.naturalWidth) problems.push(`slide ${i + 1}: missing picture ${img.getAttribute('src')}`)
  })
  return problems
}
