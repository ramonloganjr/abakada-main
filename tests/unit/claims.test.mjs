import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import {
  ACCESS_LABELS, ACTIVITY_VALID_DAYS, CATALOG_FOSS_COUNT, CATALOG_FOSS_PERCENT, CATALOG_TOOL_COUNT,
  catalogFossCount, catalogToolCount, projectActivity, toolAccess, toolReview,
} from '../../src/lib/catalog.js'
import { costAnswer, hasFreeVersion, toolDefinition } from '../../src/lib/toolFacts.js'
import { buildToolMeta, pageMeta } from '../../src/lib/pageMeta.js'
import { STUDENT_GOALS } from '../../src/lib/studentGoals.js'
import { isCodeHost } from '../../scripts/refresh-activity.mjs'
import { MERGED_TOOLS, currentToolIds } from '../../src/lib/mergedTools.js'

// What the site tells visitors as fact, checked against the data behind it.
const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8')
const { tools } = JSON.parse(read('public/assets/data/tools.json'))
const byId = new Map(tools.map((t) => [t.id, t]))
const bundles = Object.fromEntries(['en', 'tl', 'ilo', 'bis'].map((l) =>
  [l, JSON.parse(read(`public/assets/data/translations/${l}.json`))]))
const sample = (extra) => ({ id: 'x', name: 'X', category: 'media', is_foss: false, ...extra })
const markup = (tool) => JSON.stringify(buildToolMeta(tool))

test('the open-source count quoted in site copy matches the data', () => {
  assert.equal(CATALOG_FOSS_COUNT, tools.filter((t) => t.is_foss === true).length)
  assert.ok(CATALOG_FOSS_PERCENT / 100 <= CATALOG_FOSS_COUNT / CATALOG_TOOL_COUNT)
})

test('each tool gets the label its record supports', () => {
  assert.equal(toolAccess(sample({ is_foss: true })), 'open-source')
  assert.equal(toolAccess(sample({ license_type: 'Source-available' })), 'source-available')
  assert.equal(toolAccess(sample({ cost: 'free' })), 'free')
  assert.equal(toolAccess(sample({ cost: 'partly-paid' })), 'partly-paid')
  assert.equal(toolAccess(sample({ cost: 'paid' })), 'paid')
  assert.equal(toolAccess(sample({ license: 'Freeware' })), 'unchecked')
  for (const [lang, bundle] of Object.entries(bundles)) {
    for (const { key } of Object.values(ACCESS_LABELS)) {
      assert.ok(key.split('.').reduce((o, k) => o?.[k], bundle), `${lang} has no ${key}`)
    }
  }
})

test('a tool is called free only when someone checked', () => {
  const unchecked = sample({ license: 'Freeware' })
  assert.match(costAnswer(unchecked), /not checked the price/)
  assert.match(costAnswer(sample({ cost: 'paid' })), /^No\./)
  assert.doesNotMatch(toolDefinition(unchecked), /free|open.source/i)
  for (const tool of [unchecked, sample({ cost: 'paid' })]) {
    assert.equal(hasFreeVersion(tool), false)
    assert.doesNotMatch(markup(tool), /"offers"/)
  }
  assert.match(markup(sample({ is_foss: true })), /"price":"0"/)
})

// Tool pages used to print a "last reviewed" date that came from the code.
test('a review is shown only when a person and a date are recorded', () => {
  assert.equal(toolReview(sample()), null)
  assert.equal(toolReview(sample({ lastReviewed: '2026-01-02' })), null)
  assert.deepEqual(toolReview(sample({ lastReviewed: '2026-01-02', reviewedBy: 'Ana' })), { date: '2026-01-02', by: 'Ana' })
  assert.doesNotMatch(markup(sample()), /"review"|datePublished|dateModified/)
  assert.match(markup(sample({ lastReviewed: '2026-01-02', reviewedBy: 'Ana' })), /"datePublished":"2026-01-02"/)
})

// The badge used to be worked out from dates typed in once and never read again:
// 557 tools were called stale, Kdenlive among them, and not one was called active.
test('an activity badge needs a date read from the repository, and expires', () => {
  const now = Date.parse('2026-12-28')
  const status = (extra) => projectActivity(sample({ updateChecked: '2026-12-28', ...extra }), now)
  assert.equal(status({ last_update: '2026-12-01' }), 'active')
  assert.equal(status({ last_update: '2026-06-01' }), 'stable')
  assert.equal(status({ last_update: '2025-06-01' }), 'stale')
  assert.equal(status({ last_update: '2026-12-01', archived: true }), 'archived')
  assert.equal(projectActivity(sample({ last_update: '2026-12-01' }), now), null)
  assert.equal(projectActivity(sample({ last_update: '2026-12-01', updateChecked: '2026-12-28' }), now + (ACTIVITY_VALID_DAYS + 1) * 864e5), null)
  // Judged on the day it was read, so a badge does not decay between runs.
  assert.equal(projectActivity(sample({ last_update: '2026-12-01', updateChecked: '2026-12-28' }), now + 100 * 864e5), 'active')
  assert.deepEqual(tools.filter((t) => t.last_update && !t.updateChecked).map((t) => t.id), [])
  for (const [lang, { health }] of Object.entries(bundles)) {
    for (const key of ['active', 'stable', 'stale', 'archived', 'lastUpdated']) assert.ok(health[key], `${lang} has no health.${key}`)
  }
})

test('closed services stay out of the catalog', () => {
  for (const id of [
    'guilded', 'omnivore', 'jetbrains-fleet', 'gravit', 'glimpse', 'yuzu', 'hastebin', 'bibliogram',
    'colorpicker', 'heic-to-jpg', 'requestbin', 'sct',
  ]) {
    assert.ok(!byId.has(id), `${id} has closed`)
  }
})

// These addresses ran out and went to gambling pages, ad pages or a domain seller.
test('no tool links to an address that somebody else has taken over', () => {
  const TAKEN = [
    'rapidocweb.com', 'mbtest.org', 'glimpse-editor.org', 'bibliogram.art', 'dosbox-x.com', 'celestia.space',
    'mnemosyne-proj.org', 'curlie.io', 'highlight.io', 'craterapp.com',
  ]
  const host = (url) => new URL(url).hostname.replace(/^www\./, '')
  assert.deepEqual(tools.filter((t) => TAKEN.includes(host(t.website))).map((t) => t.id), [])
})

// Eleven tools once had two pages each, some with different licences on them.
test('no tool is listed twice', () => {
  const bare = (url) => (url || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '')
  const repeated = (key) => {
    const groups = {}
    for (const t of tools) (groups[key(t)] ||= []).push(t.id)
    return Object.values(groups).filter((ids) => ids.length > 1)
  }
  // Dolphin is a file manager, and also an unrelated game emulator.
  assert.deepEqual(repeated((t) => t.name.toLowerCase()), [['dolphin-fm', 'dolphin']])
  // The browser extension is a product of its own, from the same site and code.
  assert.deepEqual(repeated((t) => `${bare(t.website)} ${bare(t.repo_url)}`).filter((ids) => !ids.includes('bitwarden-extension')), [])
})

test('a merged tool keeps its links and saved bookmarks', () => {
  const { redirects } = JSON.parse(read('vercel.json'))
  for (const [old, current] of Object.entries(MERGED_TOOLS)) {
    assert.ok(!byId.has(old) && byId.has(current), `${old} -> ${current}`)
    assert.equal(redirects.find((r) => r.source === `/tools/${old}`)?.destination, `/tools/${current}`)
  }
  assert.deepEqual(currentToolIds(['gimp', 'jupyter-lab', 'jupyterlab']), ['gimp', 'jupyterlab'])
  assert.deepEqual(currentToolIds(null), [])
})

// Each of these limits who may use the software or for what, yet the site
// called the tool open source.
test('tools whose licence sets limits are not called open source', () => {
  for (const id of [
    'terraform', 'akaunting', 'arangodb', 'invoice-ninja', 'typebot', 'convex', 'nocodb', 'scylladb', 'planka',
    'tldraw', 'cachet', 'open-webui', 'facefusion', 'cal-com', 'sourcegraph',
  ]) {
    assert.notEqual(toolAccess(byId.get(id)), 'open-source', id)
    assert.doesNotMatch(`${byId.get(id).tagline} ${byId.get(id).description}`.replace(/Cal\.diy.*/, ''), /open.source/i, id)
  }
})

// "View source" on 402 tools once opened the tool's own home page.
test('a source link leads to source code', () => {
  assert.deepEqual(tools.filter((t) => t.repo_url && !isCodeHost(t.repo_url)).map((t) => t.id), [])
  assert.equal(isCodeHost('https://kdenlive.org'), false)
  assert.equal(isCodeHost('https://github.com/'), false)
  assert.equal(isCodeHost('https://github.com/HandBrake/HandBrake'), true)
})

// Fourteen unrelated tools once linked their "View source" button to one repository.
test('one repository is not listed as the source of many tools', () => {
  const users = {}
  for (const t of tools) if (t.repo_url) (users[t.repo_url.replace(/\/+$/, '').toLowerCase()] ||= []).push(t.id)
  assert.deepEqual(Object.entries(users).filter(([, ids]) => ids.length > 2), [])
})

test('tools recommended to students have a free version, and the classroom kit is open source', () => {
  const student = [...new Set(STUDENT_GOALS.flatMap((g) => g.toolIds))]
  assert.deepEqual(student.filter((id) => !byId.has(id) || !hasFreeVersion(byId.get(id))), [])
  const kit = read('src/pages/Educators.jsx').match(/CLASSROOM_KIT_IDS = \[([^\]]+)\]/)[1].match(/[a-z-]+/g)
  assert.deepEqual(kit.filter((id) => toolAccess(byId.get(id)) !== 'open-source'), [])
})

test('files written by hand quote the current counts', () => {
  for (const file of ['README.md', 'docs/PLATFORM_GUIDE.md', 'public/llms.txt']) {
    const text = read(file)
    assert.ok(text.includes(catalogToolCount()), `${file} does not mention ${catalogToolCount()} tools`)
    assert.ok(text.includes(catalogFossCount()), `${file} does not mention ${catalogFossCount()} open-source tools`)
  }
})

test('pages do not promise what nobody has done', () => {
  const PROMISES = [
    /100% (open.source|free)/i, /\bno tracking\b/i, /no telemetry/i, /no data collection/i,
    /hand-(vetted|verified|curated)/i, /manually (vetted|verified|reviewed)/i,
    /reviewed (at least )?quarterly/i, /verified tools/i, /certificate of completion/i, /this certifies/i,
    /Philippines['’] (largest|biggest)/i, /not machine.translated/i, /natively translated/i, /45\+ categories/i,
  ]
  const sources = readdirSync(new URL('../../src', import.meta.url), { recursive: true })
    .map((f) => `src/${String(f).replaceAll('\\', '/')}`).filter((f) => /\.jsx?$/.test(f))
  const texts = [
    ...sources, 'index.html', 'public/llms.txt', 'README.md', 'docs/PLATFORM_GUIDE.md',
    'public/assets/data/translations/en.json',
  ]
  const found = texts.flatMap((f) => PROMISES.map((p) => read(f).match(p)?.[0]).filter(Boolean).map((m) => `${f}: ${m}`))
  assert.deepEqual(found, [])
})

test('the privacy page and the consent message name Google Analytics', () => {
  assert.match(read('src/pages/Privacy.jsx'), /Google Analytics 4/)
  for (const [lang, bundle] of Object.entries(bundles)) assert.match(bundle.consent.text, /Google Analytics/, lang)
  assert.ok(pageMeta.privacy)
})
