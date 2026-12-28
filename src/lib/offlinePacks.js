// @ts-check
// Offline Learning Packs: let a learner deliberately download an entire pathway
// so they can keep learning with no connection — the defining need of a rural /
// unreliable-2G audience.
//
// A pack is only useful if it is complete, so it holds everything the pathway
// needs to open from nothing: the pages in the learner's language, the JS/CSS
// those pages load, the translations, and the data. "Available offline" is shown
// only while every one of those files is really in the cache.
//
// The bytes live in a DEDICATED Cache Storage bucket, `abakada-packs`, which the
// service worker is taught never to purge (unlike the versioned app-shell cache
// that rotates on every deploy). The page can populate this bucket directly
// because the page and the SW share the same Cache Storage origin.

import { langPrefix } from './canonical.js'
import { setPack, removePackMeta, getPacks } from './progressStore.js'

export const PACKS_CACHE = 'abakada-packs'

// Bump when what a pack must contain changes. Packs saved under an older format
// are offered for download again instead of being reported as ready. Format 1
// had no JS, CSS or translations, so it could not open anything new offline.
export const PACK_FORMAT = 2

// Written into dist/ by scripts/version-sw.mjs: the build's file list and sizes.
export const MANIFEST_URL = '/assets/data/offline-manifest.json'

// Tells the service worker to stay out of the way, so every file is judged on
// what the server actually sent.
const PACK_HEADERS = { 'X-Abakada-Pack': '1' }

const PARALLEL_DOWNLOADS = 4

const SHARED_DATA = [
  '/assets/data/learning-paths.json',
  '/assets/data/curriculum.json',
  '/assets/data/tools.json',
]

/**
 * @typedef {[raw: number, compressed: number]} FileSize
 * @typedef {{ version: string, files: string[], sizes: Record<string, FileSize>, page: FileSize }} OfflineManifest
 */

export function offlineSupported() {
  return typeof window !== 'undefined' && typeof caches !== 'undefined' && 'serviceWorker' in navigator
}

/** Build files carry a content hash, so a saved copy never goes out of date. */
const isBuildFile = (/** @type {string} */ url) => /^\/assets\/[^/]+-[\w-]{8,}\.(js|css)$/.test(url)

const isPage = (/** @type {string} */ url) => !url.startsWith('/assets/')

/** @returns {Promise<OfflineManifest>} */
export async function loadOfflineManifest() {
  const res = await fetch(MANIFEST_URL, { cache: 'no-cache', headers: PACK_HEADERS })
  if (!res.ok) throw new Error(`offline manifest: HTTP ${res.status}`)
  const manifest = await res.json()
  if (!Array.isArray(manifest?.files) || !manifest.files.length) throw new Error('offline manifest: no files')
  return manifest
}

/**
 * Same-origin URLs that make a toolkit fully usable offline.
 * @param {any} toolkit a learning-paths.json toolkit
 * @param {string} lang
 * @param {Pick<OfflineManifest, 'files'>} manifest
 * @returns {string[]}
 */
export function computePackUrls(toolkit, lang, manifest) {
  if (!toolkit) return []
  const base = langPrefix(lang) // '' for en, '/tl' etc.
  const urls = new Set(SHARED_DATA)

  urls.add(`/assets/data/translations/${lang}.json`)
  manifest.files.forEach((u) => urls.add(u))

  // The way in: the list of paths and the learner's own progress page. The
  // English homepage is part of the app shell; the localized ones are not.
  if (base) urls.add(base)
  urls.add(`${base}/learning-paths`)
  urls.add(`${base}/progress`)

  // The path itself, and the page of every tool it recommends.
  urls.add(`${base}/learning-paths/${toolkit.id}`)
  const toolIds = (toolkit.stages || []).flatMap((/** @type {any} */ s) => s.toolIds || [])
  toolIds.forEach((/** @type {string} */ id) => urls.add(`${base}/tools/${id}`))

  return [...urls]
}

/**
 * What the download will cost, from the sizes measured at build time.
 * `download` is data used (compressed, minus what is already saved);
 * `storage` is the space the pack takes on the device.
 * @param {string[]} urls
 * @param {OfflineManifest} manifest
 * @param {Set<string>} [saved] URLs already in the packs bucket
 */
export function estimatePackSize(urls, manifest, saved = new Set()) {
  let download = 0
  let storage = 0
  for (const url of urls) {
    const [raw, compressed] = manifest.sizes[url] || manifest.page
    storage += raw
    if (!saved.has(url)) download += compressed
  }
  return { download, storage }
}

/** URLs currently in the packs bucket. @returns {Promise<Set<string>>} */
export async function savedPackUrls() {
  const cache = await caches.open(PACKS_CACHE)
  return new Set((await cache.keys()).map((req) => new URL(req.url).pathname))
}

/** Human-friendly byte size. @param {number} bytes */
export function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Space all packs take together. Packs share files, so adding up each pack's own
 * total would count the catalog once per pack.
 * @param {Record<string, any>} packs
 */
export function totalPackBytes(packs) {
  /** @type {Record<string, number>} */
  const sizes = {}
  for (const meta of Object.values(packs)) Object.assign(sizes, meta.sizes || {})
  return Object.values(sizes).reduce((n, b) => n + b, 0)
}

/**
 * Is this response really the file we asked for? A captive portal, an error page
 * or a deploy that landed mid-download can all answer 200 with the wrong thing.
 * @param {string} url
 * @param {string} type Content-Type
 * @param {string} text body
 * @param {Set<string>} buildFiles
 */
export function isExpectedFile(url, type, text, buildFiles) {
  if (url.endsWith('.json')) {
    try { return typeof JSON.parse(text) === 'object' } catch { return false }
  }
  if (url.endsWith('.js')) return type.includes('javascript')
  if (url.endsWith('.css')) return type.includes('css')
  if (url.endsWith('.svg')) return type.includes('svg')
  if (!isPage(url)) return true
  if (!type.includes('html') || !text.includes('id="root"')) return false
  // Every program file this page loads must be one we are saving with it.
  const wanted = [...text.matchAll(/(?:src|href)="(\/assets\/[^"/]+\.(?:js|css))"/g)].map((m) => m[1])
  return wanted.length > 0 && wanted.every((u) => buildFiles.has(u))
}

/** @param {string} url @param {Set<string>} buildFiles @param {AbortSignal} [signal] */
async function fetchPackFile(url, buildFiles, signal) {
  const res = await fetch(url, {
    // Reuse the browser's copy of build files; ask the server whether anything
    // else has changed (a cheap 304 when it has not).
    cache: isBuildFile(url) ? 'default' : 'no-cache',
    headers: PACK_HEADERS,
    signal,
  })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  const type = res.headers.get('Content-Type') || ''
  const body = await res.arrayBuffer()
  if (!isExpectedFile(url, type, new TextDecoder().decode(body), buildFiles)) {
    throw new Error(`${url}: unexpected content`)
  }
  // A fresh Response, because one that was redirected cannot open a page offline.
  return { bytes: body.byteLength, response: new Response(body, { headers: { 'Content-Type': type } }) }
}

/** The service worker is what opens saved pages; without it a pack is just bytes. */
async function serviceWorkerReady() {
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('service worker not ready')), 10_000))
  await Promise.race([navigator.serviceWorker.ready, timeout])
}

/**
 * Download a pack into the durable cache. One failed file does not stop the
 * others, and a retry picks up where this left off, but the pack counts as
 * ready only when every file has been read back out of the cache.
 *
 * @param {any} toolkit
 * @param {{ lang?: string, onProgress?: (done:number,total:number)=>void, signal?: AbortSignal }} [opts]
 * @returns {Promise<{ ok: boolean, missing: string[], total: number, bytes: number }>}
 */
export async function downloadPack(toolkit, { lang = 'en', onProgress, signal } = {}) {
  if (!offlineSupported()) throw new Error('offline-unsupported')
  await serviceWorkerReady()

  // Ask the browser not to clear this when the device runs low on space.
  navigator.storage?.persist?.().catch(() => {})

  const manifest = await loadOfflineManifest()
  const buildFiles = new Set(manifest.files)
  const urls = computePackUrls(toolkit, lang, manifest)
  const cache = await caches.open(PACKS_CACHE)

  /** @type {Record<string, number>} */
  const sizes = {}
  let done = 0
  onProgress?.(0, urls.length)

  const queue = [...urls]
  const worker = async () => {
    for (let url = queue.shift(); url && !signal?.aborted; url = queue.shift()) {
      try {
        const existing = isBuildFile(url) ? await cache.match(url) : undefined
        if (existing) {
          sizes[url] = (await existing.arrayBuffer()).byteLength
        } else {
          const { response, bytes } = await fetchPackFile(url, buildFiles, signal)
          await cache.put(url, response)
          sizes[url] = bytes
        }
      } catch (err) {
        console.warn('[offline] could not save', url, err instanceof Error ? err.message : err)
      }
      onProgress?.(++done, urls.length)
    }
  }
  await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, worker))

  const saved = await savedPackUrls()
  const missing = urls.filter((u) => !(u in sizes) || !saved.has(u))
  const complete = missing.length === 0

  // Pages shared with other packs (the path list, common tools) have just been
  // replaced by this build's copy, so those packs now depend on its files too.
  const packs = getPacks()
  for (const [id, other] of Object.entries(packs)) {
    if (id === toolkit.id || other.version === manifest.version) continue
    if (!(other.urls || []).some((u) => isPage(u) && u in sizes)) continue
    const added = manifest.files.filter((u) => !other.urls.includes(u) && saved.has(u))
    setPack(id, {
      ...other,
      urls: [...other.urls, ...added],
      sizes: { ...other.sizes, ...Object.fromEntries(added.map((u) => [u, sizes[u] || 0])) },
    })
  }

  // Downloading the same path in a second language adds to it.
  const previous = packs[toolkit.id]
  const keepPrevious = previous?.format === PACK_FORMAT && previous.complete && !(previous.langs || []).includes(lang)
  const allSizes = keepPrevious ? { ...previous.sizes, ...sizes } : sizes
  const bytes = Object.values(allSizes).reduce((n, b) => n + b, 0)
  // A failed second language must not spoil the one that already works.
  if (keepPrevious && !complete) return { ok: false, missing, total: urls.length, bytes }
  setPack(toolkit.id, {
    format: PACK_FORMAT,
    version: manifest.version,
    title: toolkit.title,
    langs: keepPrevious ? [...(previous.langs || []), lang] : [lang],
    complete,
    urls: keepPrevious ? [...new Set([...previous.urls, ...urls])] : urls,
    sizes: allSizes,
    bytes,
    count: Object.keys(allSizes).length,
    downloadedAt: new Date().toISOString(),
  })
  if (complete) await dropUnusedFiles()

  return { ok: complete, missing, total: urls.length, bytes }
}

/**
 * Is a downloaded pack usable right now? Looks in the cache itself: browsers
 * clear stored files when a device runs out of space, and the registry in
 * localStorage would never know.
 * @param {string} toolkitId
 * @param {string} [lang] also require this language; omit to accept any
 * @returns {Promise<'none' | 'incomplete' | 'ready'>}
 */
export async function packStatus(toolkitId, lang) {
  const meta = getPacks()[toolkitId]
  if (!meta || !offlineSupported()) return 'none'
  if (meta.format !== PACK_FORMAT || !meta.complete) return 'incomplete'
  if (lang && !(meta.langs || []).includes(lang)) return 'none'
  const saved = await savedPackUrls()
  return meta.urls.every((u) => saved.has(u)) ? 'ready' : 'incomplete'
}

/** Delete saved files that no downloaded pack refers to any more. */
async function dropUnusedFiles() {
  const needed = new Set(Object.values(getPacks()).flatMap((m) => m.urls || []))
  const cache = await caches.open(PACKS_CACHE)
  const saved = await savedPackUrls()
  await Promise.all([...saved].filter((u) => !needed.has(u)).map((u) => cache.delete(u)))
}

/**
 * Delete a pack. Files other packs still need are kept, so removing one path
 * never breaks another.
 * @param {string} toolkitId
 */
export async function removePack(toolkitId) {
  removePackMeta(toolkitId)
  if (offlineSupported()) await dropUnusedFiles()
}
