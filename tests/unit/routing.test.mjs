import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  HREFLANG, LANGS, hreflangMap, isTranslated, langPrefix, localizePath, pageUrl,
} from '../../src/lib/canonical.js'
import { loadConfig, resolveRequest } from '../../scripts/serve-dist.mjs'

// The language switcher once led to a "page not found" screen on every Tagalog,
// Ilokano and Cebuano address: vercel.json rewrote them to an .html path, which
// is never an address when cleanUrls is on. Nothing noticed, because the dev
// server answers every address with the app. These tests ask the hosting rules.
const root = fileURLToPath(new URL('../../', import.meta.url))
const read = (p) => readFileSync(join(root, p), 'utf8')
const config = loadConfig()
const tools = JSON.parse(read('public/assets/data/tools.json')).tools
const toolkits = JSON.parse(read('public/assets/data/learning-paths.json')).toolkits

const prerender = read('scripts/prerender-shells.js')
const staticPages = [...prerender.matchAll(/^ {2}\{ path: '(\/[a-z-]+)', title:/gm)].map((m) => m[1])
const appPages = [...read('src/App.jsx').matchAll(/<Route path="([a-z-]+)" /g)].map((m) => `/${m[1]}`)
const detailPages = [
  ...toolkits.map((t) => `/learning-paths/${t.id}`),
  ...tools.map((t) => `/tools/${t.id}`),
]

// What a build writes: static pages per language, details in English only.
const files = new Set(['index.html', '404.html'])
for (const lang of LANGS) {
  const base = langPrefix(lang).slice(1)
  if (base) files.add(`${base}/index.html`)
  staticPages.forEach((p) => files.add(`${base ? `${base}/` : ''}${p.slice(1)}/index.html`))
}
detailPages.forEach((p) => files.add(`${p.slice(1)}/index.html`))
const answer = (path) => resolveRequest(path, config, (f) => files.has(f))

test('every page of the app is prerendered', () => {
  assert.ok(appPages.length >= 17, 'could not read the routes from App.jsx')
  assert.deepEqual(appPages.filter((p) => !staticPages.includes(p)), [])
})

for (const lang of LANGS) {
  test(`every ${lang} address opens a page`, () => {
    const broken = ['/', ...staticPages, ...detailPages]
      .map((p) => localizePath(p, lang))
      .filter((p) => answer(p).status !== 200)
    assert.deepEqual(broken, [])
  })
}

test('explicit /en addresses show the English page', () => {
  assert.equal(answer('/en').file, 'index.html')
  assert.equal(answer('/en/about').file, 'about/index.html')
  assert.equal(answer('/en/tools/vlc').file, 'tools/vlc/index.html')
})

test('an address that does not exist is a real 404', () => {
  for (const p of ['/nope', '/tl/nope', '/tools/nope', '/bis/tools/nope', '/en/nope']) {
    assert.deepEqual(answer(p), { status: 404, file: '404.html' }, p)
  }
})

test('redirects land on a page, in the same language', () => {
  const ids = new Set(tools.map((t) => t.id))
  for (const { source, destination } of config.redirects) {
    for (const lang of source.startsWith('/:lang') ? LANGS : ['']) {
      const from = source.replace(/:lang\([^)]*\)/, lang)
      const { status, location } = answer(from)
      assert.equal(status, 308, from)
      assert.equal(answer(location).status, 200, `${from} leads to ${location}, which does not open`)
      if (lang) assert.ok(location.startsWith(`/${lang}/`), `${from} loses the language`)
    }
    // A redirect wins over the page, so a tool that is redirected must be gone.
    assert.ok(!ids.has(source.split('/').pop()), `${source} hides a listed tool (goes to ${destination})`)
  }
})

test('no rewrite or redirect points at an .html path', () => {
  const bad = [...config.rewrites, ...config.redirects].filter((r) => r.destination.endsWith('.html'))
  assert.deepEqual(bad, [])
})

test('links keep the reader\'s language', () => {
  assert.equal(localizePath('/about', 'tl'), '/tl/about')
  assert.equal(localizePath('/', 'bis'), '/bis')
  assert.equal(localizePath('/compare?ids=vlc#top', 'ilo'), '/ilo/compare?ids=vlc#top')
  assert.equal(localizePath('/about', 'en'), '/about')
  assert.equal(localizePath('/tl/about', 'bis'), '/tl/about')
  for (const untouched of ['https://example.org/a', '//example.org/a', '#top', '?q=1', 'mailto:a@example.org']) {
    assert.equal(localizePath(untouched, 'tl'), untouched)
  }
})

test('only LocalizedLink uses the router\'s Link', () => {
  const sources = readdirSync(join(root, 'src'), { recursive: true })
    .map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => /\.jsx?$/.test(f) && f !== 'components/LocalizedLink.jsx')
  assert.ok(sources.length > 50, 'could not read src/')
  const direct = sources.filter((f) =>
    [...read(`src/${f}`).matchAll(/import\s*\{([^}]*)\}\s*from\s*'react-router-dom'/g)]
      .some((m) => /\b(Link|NavLink|Navigate)\b/.test(m[1])))
  assert.deepEqual(direct, [], 'these links would drop readers back into English')
})

test('search engines are told about a translation only where there is one', () => {
  assert.equal(isTranslated('/tl/about'), true)
  assert.equal(isTranslated('/tl/guide'), false)
  assert.equal(isTranslated('/learning-paths'), true)
  assert.equal(isTranslated('/learning-paths/beginner-coding'), false)
  assert.equal(pageUrl('/tl/about', 'tl'), 'https://abakada.org/tl/about')
  assert.equal(pageUrl('/tl/tools/vlc', 'tl'), 'https://abakada.org/tools/vlc')
  assert.deepEqual(hreflangMap('/tools/vlc'), {})
  assert.deepEqual(Object.keys(hreflangMap('/about')), [...LANGS.map((l) => HREFLANG[l]), 'x-default'])
})

test('the uptime check covers every language', () => {
  const workflow = read('.github/workflows/uptime.yml')
  for (const lang of LANGS.filter((l) => l !== 'en')) {
    assert.match(workflow, new RegExp(`/${lang}\\b`), `${lang} is not checked`)
  }
})
