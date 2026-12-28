#!/usr/bin/env node
// Postbuild step that makes offline use match the build it ships with.
//
//  1. dist/sw.js: names the cache after the content of the build, so a deploy
//     can never serve a stale app shell because someone forgot to bump a
//     version, and lists the JS/CSS the homepage needs to start offline.
//  2. dist/assets/data/offline-manifest.json: the files and sizes behind
//     "Download for offline" (src/lib/offlinePacks.js).
//
// Every problem here is fatal. A build that skipped this step would still look
// fine online and be broken offline, which is how it went unnoticed before.
import { readFileSync, writeFileSync, readdirSync, existsSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const swPath = resolve(DIST, 'sw.js')
const viteDir = resolve(DIST, '.vite')

const fail = (msg) => { console.error(`[version-sw] FAIL — ${msg}`); process.exit(1) }
if (!existsSync(swPath)) fail('dist/sw.js not found')
if (!existsSync(resolve(viteDir, 'manifest.json'))) fail('dist/.vite/manifest.json not found; run a full build')

const chunks = JSON.parse(readFileSync(resolve(viteDir, 'manifest.json'), 'utf8'))

/** Every file a set of entry points needs, following static imports only. */
function filesFor(keys) {
  const files = new Set()
  const seen = new Set()
  const visit = (key) => {
    if (seen.has(key)) return
    seen.add(key)
    const chunk = chunks[key]
    if (!chunk) fail(`${key} is not in the build manifest. Was the page renamed?`)
    files.add(`/${chunk.file}`)
    for (const css of chunk.css || []) files.add(`/${css}`)
    for (const dep of chunk.imports || []) visit(dep)
  }
  keys.forEach(visit)
  return [...files].sort()
}

const page = (name) => `src/pages/${name}.jsx`
// What someone can open from a downloaded learning path.
const PACK_PAGES = ['Home', 'LearningPaths', 'LearningPathDetail', 'ToolDetail', 'Progress'].map(page)
const LOGOS = ['light-background', 'dark-background'].map((v) => `/assets/logo/logo-${v}.svg`)

const homeFiles = filesFor(['index.html', page('Home')])
const packFiles = [...filesFor(['index.html', ...PACK_PAGES]), ...LOGOS, '/assets/logo/philippine.svg']

// Deterministic version: the content-hashed asset names, plus the two precached
// pages, whose content can change without any asset changing.
const hash = createHash('sha256').update(readdirSync(resolve(DIST, 'assets')).sort().join('|'))
for (const f of ['index.html', 'offline.html']) hash.update(readFileSync(resolve(DIST, f)))
const version = `abakada-${hash.digest('hex').slice(0, 12)}`

let sw = readFileSync(swPath, 'utf8')
for (const [re, value] of [
  [/const CACHE_NAME = '[^']*'/, `const CACHE_NAME = '${version}'`],
  [/const BUILD_ASSETS = \[\]/, `const BUILD_ASSETS = ${JSON.stringify(homeFiles)}`],
]) {
  if (!re.test(sw)) fail(`${re} not found in dist/sw.js`)
  sw = sw.replace(re, () => value)
}
writeFileSync(swPath, sw, 'utf8')

// [bytes stored, bytes downloaded]. Vercel compresses text at least this well.
const measure = (rel) => {
  const buf = readFileSync(resolve(DIST, rel.replace(/^\//, '')))
  return [buf.length, gzipSync(buf).length]
}
const dataFiles = [
  ...['tools', 'learning-paths', 'curriculum'].map((f) => `/assets/data/${f}.json`),
  ...readdirSync(resolve(DIST, 'assets/data/translations')).map((f) => `/assets/data/translations/${f}`),
]
const manifest = {
  version,
  files: packFiles,
  sizes: Object.fromEntries([...packFiles, ...dataFiles].map((f) => [f, measure(f)])),
  // Every page is the same shell with a different <head>.
  page: measure('/index.html'),
}
writeFileSync(resolve(DIST, 'assets/data/offline-manifest.json'), JSON.stringify(manifest), 'utf8')
rmSync(viteDir, { recursive: true })

console.log(`[version-sw] ${version}: homepage starts offline from ${homeFiles.length} files; packs hold ${packFiles.length} app files`)
