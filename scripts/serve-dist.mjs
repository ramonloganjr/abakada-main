#!/usr/bin/env node
// Serves dist/ the way production does, by reading the same vercel.json:
// redirects, clean URLs, files, rewrites, then 404.html with a 404 status.
//
// `vite dev` and `vite preview` answer every unknown address with index.html, so
// a page that is a 404 in production looks perfectly healthy in both. That is
// how every /tl, /ilo and /bis tool page stayed broken with green tests. Use
// this (`npm run preview:prod`) whenever routing or offline behaviour matters.
//
// It covers the vercel.json syntax this project uses, not all of it. An
// unsupported pattern throws rather than being skipped.

import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf',
}

/** Compile a vercel.json `source` into a regex plus its parameter names. */
export function compileSource(source) {
  const keys = []
  let re = ''
  let i = 0
  while (i < source.length) {
    const rest = source.slice(i)
    const param = rest.match(/^\/:(\w+)(\(([^()]*)\))?(\*)?/)
    if (param) {
      const [whole, name, , pattern, star] = param
      if (pattern && star) throw new Error(`Unsupported vercel.json source: ${source}`)
      keys.push(name)
      re += star ? '(?:/(.+?))?' : `/(${pattern || '[^/]+?'})`
      i += whole.length
    } else if (rest.startsWith('(.*)')) {
      keys.push(String(keys.length + 1))
      re += '(.*)'
      i += 4
    } else if (/^[\w\-./]/.test(rest)) {
      re += rest[0].replace(/[.]/g, '\\$&')
      i += 1
    } else {
      throw new Error(`Unsupported vercel.json source: ${source}`)
    }
  }
  return { regex: new RegExp(`^${re}$`), keys }
}

function matchRule(rule, pathname) {
  const { regex, keys } = compileSource(rule.source)
  const m = pathname.match(regex)
  if (!m) return null
  let target = rule.destination || ''
  keys.forEach((key, idx) => {
    target = target.replace(new RegExp(`:${key}\\*?(?!\\w)`, 'g'), m[idx + 1] || '')
  })
  return target.replace(/\/{2,}/g, '/') || '/'
}

/**
 * Decide what production would answer for a path.
 * @returns {{ status: number, file?: string, location?: string }} `file` is relative to dist.
 */
export function resolveRequest(pathname, config, fileExists) {
  if (config.cleanUrls) {
    const clean = pathname.replace(/(^|\/)index(\.html)?$/, '$1').replace(/\.html$/, '')
    if (clean !== pathname) return { status: 308, location: clean || '/' }
  }
  if (config.trailingSlash === false && pathname !== '/' && pathname.endsWith('/')) {
    return { status: 308, location: pathname.replace(/\/+$/, '') || '/' }
  }
  for (const rule of config.redirects || []) {
    const location = matchRule(rule, pathname)
    if (location) return { status: rule.permanent ? 308 : 307, location }
  }

  const lookup = (path) => {
    const p = path.replace(/^\/+/, '')
    // With cleanUrls an .html path is never an address, so a rewrite that points
    // at one finds nothing. That was the original bug; keep it reproducible.
    if (config.cleanUrls && p.endsWith('.html')) return null
    const index = p ? `${p}/index.html` : 'index.html'
    const candidates = config.cleanUrls ? [p, `${p}.html`, index] : [p, index]
    return candidates.filter(Boolean).find(fileExists) || null
  }

  const direct = lookup(pathname)
  if (direct) return { status: 200, file: direct }
  for (const rule of config.rewrites || []) {
    const target = matchRule(rule, pathname)
    const file = target && lookup(target)
    if (file) return { status: 200, file }
  }
  return { status: 404, file: fileExists('404.html') ? '404.html' : undefined }
}

export function loadConfig(root = ROOT) {
  return JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'))
}

export function distFileExists(dist = resolve(ROOT, 'dist')) {
  return (rel) => {
    const full = resolve(dist, rel)
    return full.startsWith(dist + sep) && existsSync(full) && statSync(full).isFile()
  }
}

export function startServer({ port = 4173, root = ROOT } = {}) {
  const dist = resolve(root, 'dist')
  if (!existsSync(join(dist, 'index.html'))) throw new Error('dist/ is missing. Run `npm run build` first.')
  const config = loadConfig(root)
  const fileExists = distFileExists(dist)

  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://localhost')
    const pathname = decodeURIComponent(url.pathname)
    for (const rule of config.headers || []) {
      if (!compileSource(rule.source).regex.test(pathname)) continue
      for (const { key, value } of rule.headers) {
        if (key === 'Strict-Transport-Security') continue
        // Would force https:// on this plain-http server.
        res.setHeader(key, value.replace(/;?\s*upgrade-insecure-requests/, ''))
      }
    }
    const result = resolveRequest(pathname, config, fileExists)
    if (result.location) {
      res.writeHead(result.status, { Location: result.location + url.search })
      return res.end()
    }
    if (!result.file) {
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      return res.end('The page could not be found')
    }
    res.writeHead(result.status, { 'Content-Type': MIME[extname(result.file)] || 'application/octet-stream' })
    res.end(req.method === 'HEAD' ? undefined : readFileSync(join(dist, result.file)))
  })
  return new Promise((done, fail) => {
    server.once('error', fail)
    server.listen(port, () => done(server))
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 4173
  await startServer({ port })
  console.log(`[serve-dist] production-like server on http://localhost:${port}`)
}
