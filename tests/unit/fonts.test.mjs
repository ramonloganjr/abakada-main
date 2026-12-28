import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { brotliDecompressSync } from 'node:zlib'

// The medium and semi-bold files once held each other's font, so semi-bold text
// came out lighter than medium text. Nothing but the eye could tell.
const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url))

/** The weight a WOFF2 file declares for itself (usWeightClass in its OS/2 table). */
function weightOf(file) {
  const OS2 = 6, GLYF = 10, LOCA = 11 // positions in the WOFF2 list of known tables
  const tables = file.readUInt16BE(12)
  let at = 48
  const number = () => {
    let value = 0, byte
    do { byte = file[at++]; value = value * 128 + (byte & 127) } while (byte & 128)
    return value
  }
  let offset = 0, os2 = -1
  for (let i = 0; i < tables; i++) {
    const flags = file[at++]
    const tag = flags & 63, transform = flags >> 6
    if (tag === 63) at += 4
    const length = number()
    const transformed = tag === GLYF || tag === LOCA ? transform !== 3 : transform !== 0
    if (tag === OS2) os2 = offset
    offset += transformed ? number() : length
  }
  return brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20))).readUInt16BE(os2 + 4)
}

test('each font file holds the weight the stylesheet asks it for', () => {
  const css = read('src/styles/inter.css').toString()
  const faces = [...css.matchAll(/font-weight: (\d+);[\s\S]*?url\('([^']+)'\)/g)]
  assert.equal(faces.length, 4)
  for (const [, weight, url] of faces) assert.equal(weightOf(read(`public${url}`)), Number(weight), url)
})

test('every font that is preloaded or saved for offline use exists', () => {
  for (const file of ['index.html', 'public/sw.js']) {
    const urls = [...read(file).toString().matchAll(/\/assets\/fonts\/[\w-]+\.woff2/g)].map((m) => m[0])
    assert.ok(urls.length >= 4, file)
    for (const url of urls) assert.ok(read(`public${url}`).length > 0, url)
  }
})
