import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gatherFacts } from '../../scripts/pitch-deck/facts.mjs'
import { slides } from '../../scripts/pitch-deck/slides.mjs'

// The previous deck was kept in a slide program, so it went on saying "vetted",
// "certificates" and an old tool count long after the site had stopped.
const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url))
const printed = JSON.parse(read('scripts/pitch-deck/printed.json').toString())
const now = gatherFacts()
const REPRINT = 'Run `npm run build && npm run deck`.'

test('the PDF is the one the deck script printed', () => {
  const pdf = read('public/assets/doc/Abakada-Impact-Pitch-Deck-2026.pdf')
  assert.equal(createHash('sha256').update(pdf).digest('hex'), printed.sha256, REPRINT)
})

test('the printed figures still describe the site', () => {
  for (const key of ['categories', 'paths', 'tracks', 'roles', 'stages', 'languages', 'press']) {
    assert.equal(printed[key], now[key], `${key} changed since the deck was printed. ${REPRINT}`)
  }
  // The deck carries a date, so a few new tools do not make it wrong. Losing
  // tools does, and so does falling far behind.
  assert.ok(printed.tools <= now.tools && now.tools - printed.tools < 100, `The deck says ${printed.tools} tools, the catalog has ${now.tools}. ${REPRINT}`)
})

test('the deck does not promise what the site cannot show', () => {
  const text = slides(now).map((s) => s.html).join('\n').replace(/<[^>]+>/g, ' ')
  for (const claim of [
    /\bvetted\b/i, /certificate/i, /\bverified\b/i, /trusted/i, /largest|biggest|leading/i,
    /100%/, /no tracking/i, /not machine.translated/i,
  ]) assert.doesNotMatch(text, claim)
  assert.match(text, /self-reported/)
  assert.match(text, /Google Analytics/)
})

test('the label table adds up to the whole catalog', () => {
  assert.equal(Object.values(now.access).reduce((a, b) => a + b, 0), now.tools)
})
