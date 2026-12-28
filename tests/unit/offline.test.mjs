import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { computePackUrls, estimatePackSize, isExpectedFile, totalPackBytes } from '../../src/lib/offlinePacks.js'

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8')
const toolkits = JSON.parse(read('public/assets/data/learning-paths.json')).toolkits
const manifest = {
  version: 'v1',
  files: ['/assets/entry-abcd1234.js', '/assets/style-abcd1234.css'],
  sizes: {
    '/assets/entry-abcd1234.js': [1000, 300],
    '/assets/style-abcd1234.css': [500, 100],
    '/assets/data/tools.json': [2000, 400],
  },
  page: [50, 10],
}
const buildFiles = new Set(manifest.files)
const page = (...urls) => `<div id="root"></div>${urls.map((u) => `<script src="${u}"></script>`).join('')}`

// The first version of a pack held pages and data but no program files, so
// "available offline" was shown for something that could not open.
test('a pack holds everything its path needs, in the learner\'s language', () => {
  for (const toolkit of toolkits) {
    for (const [lang, base] of [['en', ''], ['tl', '/tl']]) {
      const urls = computePackUrls(toolkit, lang, manifest)
      const wanted = [
        ...manifest.files,
        `/assets/data/translations/${lang}.json`,
        '/assets/data/tools.json',
        '/assets/data/learning-paths.json',
        `${base}/learning-paths/${toolkit.id}`,
        ...toolkit.stages.flatMap((s) => s.toolIds || []).map((id) => `${base}/tools/${id}`),
      ]
      assert.deepEqual(wanted.filter((u) => !urls.includes(u)), [], `${toolkit.id} (${lang})`)
      assert.equal(new Set(urls).size, urls.length)
      assert.deepEqual(urls.filter((u) => u.endsWith('.html')), [])
    }
  }
})

test('the size shown leaves out files that are already saved', () => {
  const urls = ['/assets/entry-abcd1234.js', '/assets/data/tools.json', '/tl/tools/vlc']
  assert.deepEqual(estimatePackSize(urls, manifest), { download: 710, storage: 3050 })
  assert.deepEqual(estimatePackSize(urls, manifest, new Set(['/assets/entry-abcd1234.js'])), { download: 410, storage: 3050 })
})

test('files shared by two packs are counted once', () => {
  assert.equal(totalPackBytes({ a: { sizes: { '/x': 5, '/y': 1 } }, b: { sizes: { '/x': 5 } } }), 6)
})

test('a wrong answer with status 200 is not saved as the file', () => {
  const ok = (url, type, text) => isExpectedFile(url, type, text, buildFiles)
  assert.equal(ok('/tools/vlc', 'text/html', page('/assets/entry-abcd1234.js')), true)
  assert.equal(ok('/tools/vlc', 'text/html', '<h1>Sign in to the Wi-Fi</h1>'), false)
  assert.equal(ok('/tools/vlc', 'text/html', page('/assets/entry-newbuild1.js')), false, 'page from another build')
  assert.equal(ok('/assets/entry-abcd1234.js', 'text/html', page()), false)
  assert.equal(ok('/assets/data/tools.json', 'text/html', '<html>'), false)
  assert.equal(ok('/assets/data/tools.json', 'application/json', '{"tools":[]}'), true)
})

// The host redirects .html addresses, and a browser refuses to open a page from
// a redirected response, so the offline screen never appeared.
test('the service worker saves no .html address, and never clears downloaded packs', () => {
  const sw = read('public/sw.js')
  const quoted = [...sw.replace(/\/\/.*$/gm, '').matchAll(/'([^'\n]*)'/g)].map((m) => m[1])
  assert.deepEqual(quoted.filter((s) => s.endsWith('.html')), [])
  assert.match(sw, /const OFFLINE_PAGE = '\/offline';/)
  assert.match(sw, /name !== PACKS_CACHE/)
})
