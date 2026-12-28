#!/usr/bin/env node
// Generates per-route HTML shells in dist/<route>/index.html.
//
// Each shell is a clone of dist/index.html with route-specific <title>,
// <meta name="description">, <link rel="canonical">, and OG/Twitter overrides.
// React hydrates on top and react-helmet-async then manages updates client-side.
//
// This is a pragmatic alternative to full SSG/SSR: crawlers receive the correct
// per-page metadata in the HTML they fetch, while the SPA continues to work.
//
// Run after `vite build` (a `postbuild` npm hook).

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { hreflangMap, langPrefix, pageUrl } from '../src/lib/canonical.js'
import { toolDefinition } from '../src/lib/toolFacts.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const DIST = resolve(ROOT, 'dist')
const SHELL_PATH = resolve(DIST, 'index.html')

if (!existsSync(SHELL_PATH)) {
  console.error(`[prerender] dist/index.html not found at ${SHELL_PATH}. Did you run vite build?`)
  process.exit(1)
}

const SHELL = readFileSync(SHELL_PATH, 'utf8')

const tools = JSON.parse(readFileSync(resolve(ROOT, 'public/assets/data/tools.json'), 'utf8'))
const learning = JSON.parse(readFileSync(resolve(ROOT, 'public/assets/data/learning-paths.json'), 'utf8'))

// Locales that get their own prerendered shells.
//
// sitemap.xml advertises hreflang alternates for /tl, /ilo and /bis, but until
// these shells existed those URLs fell through the SPA rewrite to the English
// index.html — so every alternate we declared served English <title>,
// description and og: tags to crawlers before any JS ran. The titles and
// descriptions come from the translation bundles (`seo.*`), which keeps them in
// the same place as the rest of the site copy.
const LOCALES = ['en', 'tl', 'ilo', 'bis']
// `bis` is Cebuano; ISO 639 wants `ceb` in markup.
const HTML_LANG = { en: 'en', tl: 'tl', ilo: 'ilo', bis: 'ceb' }
const OG_LOCALE = { en: 'en_PH', tl: 'tl_PH', ilo: 'ilo_PH', bis: 'ceb_PH' }

const translations = Object.fromEntries(
  LOCALES.map((l) => [
    l,
    JSON.parse(readFileSync(resolve(ROOT, `public/assets/data/translations/${l}.json`), 'utf8')),
  ]),
)

// Every sentence with {count} says "{count} open-source tools".
const FOSS_COUNT = (tools.tools || []).filter((tool) => tool.is_foss === true).length
const CATEGORY_COUNT = (tools.categories || []).length

const fillVars = (s) =>
  String(s)
    .replace(/\{count\}/g, FOSS_COUNT.toLocaleString('en-US'))
    .replace(/\{total\}/g, (tools.tools || []).length.toLocaleString('en-US'))
    .replace(/\{categories\}/g, String(CATEGORY_COUNT))

/** Look up localized SEO copy, falling back to the English page definition. */
function seoFor(lang, key, fallback) {
  const entry = translations[lang]?.seo?.[key]
  if (!entry?.title || !entry?.description) return fallback
  return { title: fillVars(entry.title), description: fillVars(entry.description) }
}

/**
 * FAQPage structured data for the /faq shells, in the shell's own language.
 *
 * This used to live as a static block in index.html, which meant every shell
 * inherited it: dist/about/ and dist/terms/ each declared FAQPage, and the FAQ
 * page ended up with two copies. It also carried three hand-written questions
 * and a "1,000+" tool count that had gone stale. Building it here from the same
 * `pages.faq.items.*` keys the FAQ page renders keeps the markup scoped to the
 * route it describes and in sync with what users actually read.
 */
function faqJsonLd(lang) {
  const items = translations[lang]?.pages?.faq?.items
  if (!items) return null

  const mainEntity = []
  for (let i = 1; ; i++) {
    const q = items[`q${i}`]
    const a = items[`a${i}`]
    if (!q || !a) break
    mainEntity.push({
      '@type': 'Question',
      name: fillVars(q),
      acceptedAnswer: { '@type': 'Answer', text: fillVars(a) },
    })
  }
  if (!mainEntity.length) return null

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: HTML_LANG[lang] || 'en',
    mainEntity,
  }
}

const STATIC_PAGES = [
  { path: '/about', title: 'About Abakada: Mission, Team & Editorial Standards', description: 'Learn about Abakada, a volunteer-driven directory of free open-source tools for Filipinos. Founded by Ramon Logan Jr. in service of digital equity.' },
  { path: '/faq', title: 'Frequently Asked Questions | Abakada', description: 'Answers to common questions about Abakada: how we select tools, licensing, offline use, AI policy, partnerships, and how to contribute.' },
  { path: '/privacy', title: 'Privacy Policy | Abakada', description: 'How Abakada collects, uses, and protects your data. We use minimal analytics, store no personal data on our servers, and never sell your information.' },
  { path: '/contact', title: 'Contact Abakada: Editorial, Partnerships, Support', description: 'Reach the Abakada team for editorial corrections, partnership inquiries, or general support. Email hello@abakada.org or use our contact form.' },
  { path: '/partnerships', title: 'Partnership Opportunities | Abakada', description: 'Partner with Abakada to bring free open-source tools to Filipino schools, communities, and organizations. Volunteer, donate, or co-publish content.' },
  { path: '/official-partners', title: 'Official Partners of Abakada', description: 'Schools, organizations, and FOSS projects officially partnered with Abakada to expand access to free open-source productivity tools in the Philippines.' },
  { path: '/learning-paths', title: 'Learning Paths: Curated FOSS Toolkits | Abakada', description: 'Structured learning paths combining free open-source tools: Digital Foundations, Research Starter, Beginner Coding, Designer Toolkit, and more.' },
  { path: '/educators', title: 'For Educators: Free Curriculum-Aligned Classroom Tools | Abakada', description: 'Free, open-source tools for Filipino teachers, mapped to DepEd Senior High School strands. No licenses, no student accounts, plus a classroom starter kit.' },
  { path: '/students', title: 'For Students: Free Tools for Schoolwork & Study | Abakada', description: 'Free, open-source tools for Filipino students, for writing, presentations, photos, video, coding, and study. No account needed, and many work offline.' },
  { path: '/compare', title: 'Compare Open-Source Tools | Abakada', description: 'Side-by-side comparison of free open-source tools: features, platforms, licenses, and use cases. Pick the right tool for your workflow.' },
  { path: '/sitemap', title: 'HTML Sitemap | Abakada', description: 'Browse all Abakada pages: tools, learning paths, FAQ, about, partnerships, and more.' },
  { path: '/glossary', title: 'Glossary: Open-Source, Licensing & Productivity Terms | Abakada', description: 'Definitions of common terms used on Abakada: FOSS, GPL, MIT, AGPL, PWA, OER, Creative Commons, AEO, GEO, and more.' },
  { path: '/guide', title: 'Platform Guide: How to Use Abakada', description: 'The complete user guide to Abakada: getting started, learning paths, the Toolkit, offline use, roles, workflows, troubleshooting, and support. Plain language.' },
  // App pages with nothing to index. They still need a shell in every language:
  // without one, opening or refreshing them directly returned a 404.
  { path: '/bookmarks', title: 'My Bookmarks | Abakada', description: 'Your saved tools on Abakada, kept on this device, no account required.', noindex: true },
  { path: '/progress', title: 'My Learning Progress | Abakada', description: 'Your learning paths, tasks and offline downloads on Abakada, kept on this device.', noindex: true },
  { path: '/partnership-deck', title: 'Partnership Deck | Abakada', description: 'Abakada partnership pitch deck: overview, mission, traction, and partnership tiers.', noindex: true },
  { path: '/terms', title: 'Terms of Use | Abakada.org', description: 'Terms of Use governing access to Abakada.org: intellectual property, acceptable use, brand protection, liability limitations, and dispute resolution under Philippine law.' },
]

const toolkitPages = (learning.toolkits || []).map((tk) => ({
  path: `/learning-paths/${tk.id}`,
  title: `${tk.title} | Abakada Learning Path`,
  description: (tk.description || `${tk.title} learning path on Abakada.`).slice(0, 158),
}))

const toolPages = (tools.tools || []).map((tool) => {
  return {
    path: `/tools/${tool.id}`,
    title: `${tool.name}${tool.tagline ? `: ${tool.tagline}` : ''} | Abakada`,
    description: (tool.description || `${tool.name} ${toolDefinition(tool)}`).slice(0, 158),
  }
})

const xmlEscape = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

function rewriteShell(page) {
  const lang = page.lang || 'en'
  const url = pageUrl(page.path, lang)
  let html = SHELL

  // The template carries the homepage's hreflang links. Left alone, every shell
  // told search engines that its translations were the homepages.
  html = html.replace(/[ \t]*<link\s+rel="alternate"\s+hreflang="[^"]*"\s+href="[^"]*"\s*\/>\r?\n/g, '')
  if (page.noindex) {
    html = html.replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/>/, '<meta name="robots" content="noindex,follow" />')
  } else {
    const alternates = Object.entries(hreflangMap(page.path))
      .map(([code, href]) => `  <link rel="alternate" hreflang="${code}" href="${href}" />\n`)
      .join('')
    html = html.replace('</head>', () => `${alternates}</head>`)
  }

  // Document language — screen readers and search engines both key off this,
  // and it was previously "en" on every shell including the localized ones.
  html = html.replace(/<html lang="[^"]*"/, `<html lang="${HTML_LANG[lang] || 'en'}"`)

  // og:locale must match the document, otherwise the alternates contradict it.
  html = html.replace(
    /<meta\s+property="og:locale"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:locale" content="${OG_LOCALE[lang] || 'en_PH'}" />`,
  )

  // Title
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${xmlEscape(page.title)}</title>`)

  // Meta description
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${xmlEscape(page.description)}" />`,
  )

  // Canonical
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${url}" />`,
  )

  // OG title/description/url
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${xmlEscape(page.title)}" />`,
  )
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${xmlEscape(page.description)}" />`,
  )
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${url}" />`,
  )

  // Twitter title/description
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="${xmlEscape(page.title)}" />`,
  )
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:description" content="${xmlEscape(page.description)}" />`,
  )

  // Route-specific structured data, injected just before </head> so it sits
  // with the other JSON-LD blocks the shell already carries.
  if (page.jsonLd) {
    const block = `  <script type="application/ld+json">\n${JSON.stringify(page.jsonLd, null, 2)}\n  </script>\n`
    html = html.replace('</head>', () => `${block}</head>`)
  }

  return html
}

function writeShell(page) {
  const dir = resolve(DIST, page.path.replace(/^\//, ''))
  mkdirSync(dir, { recursive: true })
  writeFileSync(resolve(dir, 'index.html'), rewriteShell(page), 'utf8')
}

// Localized variants of the static pages.
//
// English keeps its existing paths (/about, /faq, ...) so nothing already
// indexed moves. Each other locale gets /<lang>/<path>, plus a /<lang> root
// carrying the home copy — those are exactly the URLs sitemap.xml already
// points hreflang alternates at.
//
// Tool and toolkit pages are deliberately not localized here: their titles come
// from tools.json, which is English-only, so emitting 1,294 x 3 shells would
// triple the build output to serve identical English copy under localized URLs.
// vercel.json rewrites /<lang>/tools/<id> and /<lang>/learning-paths/<id> to the
// English shell instead; the app then renders the reader's language around it.
const localizedStatic = []
for (const lang of LOCALES) {
  if (lang !== 'en') {
    const home = seoFor(lang, 'home', null)
    if (home) localizedStatic.push({ path: `/${lang}`, lang, ...home })
  }

  for (const page of STATIC_PAGES) {
    const key = page.path.replace(/^\//, '')
    const copy = seoFor(lang, key, { title: page.title, description: page.description })
    localizedStatic.push({
      path: `${langPrefix(lang)}${page.path}`,
      lang,
      noindex: page.noindex,
      ...copy,
      ...(key === 'faq' ? { jsonLd: faqJsonLd(lang) } : {}),
    })
  }
}

const all = [...localizedStatic, ...toolkitPages, ...toolPages]
let written = 0

// dist/404.html is what Vercel serves, with a 404 status, for any address that
// matches no file and no rewrite. Shipping the app here gives visitors the
// site's own "page not found" screen while search engines still get a real 404.
writeFileSync(
  resolve(DIST, '404.html'),
  rewriteShell({
    path: '/404',
    title: 'Page Not Found | Abakada',
    description: 'The page you requested does not exist on Abakada. Browse our tools, learning paths, or FAQ.',
    noindex: true,
  }).replace(/[ \t]*<link\s+rel="canonical"\s+href="[^"]*"\s*\/>\r?\n/, ''),
  'utf8',
)

for (const page of all) {
  try {
    writeShell(page)
    written++
  } catch (err) {
    console.warn(`[prerender] skip ${page.path}: ${err.message}`)
  }
}

console.log(
  `[prerender] wrote ${written} HTML shells (${localizedStatic.length} static across ${LOCALES.length} locales + ${toolkitPages.length} toolkits + ${toolPages.length} tools)`,
)

// Keep visitors.json in dist so the Total Visitors counter is present after
// EVERY deploy — CI or manual zip upload. (Previously this file was stripped,
// which made the counter 404 and the badge vanish on every full deploy until
// the next hourly fetch-visitors run.) The committed value is refreshed hourly
// with [skip ci] by the fetch-visitors workflow — which also live-updates the
// production file — so what ships here is at most ~1h stale and self-corrects.
const visitorsFile = resolve(DIST, 'assets/data/visitors.json')
if (existsSync(visitorsFile)) {
  console.log('[prerender] kept dist/assets/data/visitors.json (ships with build)')
} else {
  // Defensive: if Vite did not copy it, emit a valid placeholder so the path
  // never 404s. The workflow overwrites it with the live GA4 total on prod.
  writeFileSync(visitorsFile, JSON.stringify({ totalUsers: 0, updatedAt: new Date().toISOString() }, null, 2))
  console.log('[prerender] wrote placeholder dist/assets/data/visitors.json (was missing)')
}
