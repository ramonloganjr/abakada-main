// Canonical URL helpers for SEO + sitemap consumers.
// Single source of truth for the production origin and supported languages.

export const SITE_ORIGIN = 'https://abakada.org'
export const LANGS = ['en', 'tl', 'ilo', 'bis']
export const DEFAULT_LANG = 'en'

// Map internal lang codes to BCP-47 hreflang values.
// `bis` (Cebuano) uses ISO 639-1 `ceb` for hreflang correctness.
export const HREFLANG = { en: 'en', tl: 'tl', ilo: 'ilo', bis: 'ceb' }

const trim = (p) => (p === '/' ? '' : p.replace(/\/+$/, ''))

export function canonicalUrl(pathname = '/', lang = null) {
  const base = trim(pathname || '/')
  if (!lang || lang === DEFAULT_LANG) {
    return `${SITE_ORIGIN}${base || '/'}`
  }
  return `${SITE_ORIGIN}/${lang}${base}`
}

// Pages whose body copy exists in English only. Their menus and buttons are
// translated, but the content itself is not, so they are shown under every
// language prefix with a notice (see EnglishOnlyNotice) and are never advertised
// to search engines as translations. Remove an entry once its content is
// translated in all four languages.
const ENGLISH_ONLY_PAGES = ['/guide', '/privacy', '/terms', '/glossary', '/official-partners', '/partnership-deck']
const ENGLISH_ONLY_PREFIXES = ['/tools/', '/learning-paths/']

/**
 * Does this page have content in every supported language?
 * Accepts a path with or without a language prefix.
 */
export function isTranslated(pathname = '/') {
  const path = trim(stripLangPrefix(pathname)) || '/'
  return !ENGLISH_ONLY_PAGES.includes(path) && !ENGLISH_ONLY_PREFIXES.some((p) => path.startsWith(p))
}

/**
 * The one address search engines should index for a page in a given language:
 * its own language address when it is translated, the English one when it is not.
 */
export function pageUrl(pathname = '/', lang = DEFAULT_LANG) {
  const path = stripLangPrefix(pathname)
  return canonicalUrl(path, isTranslated(path) ? lang : DEFAULT_LANG)
}

/**
 * hreflang alternates for a page. Empty for English-only pages: declaring a
 * Tagalog alternate that serves English text (or, as happened, a 404) is worse
 * than declaring none.
 */
export function hreflangMap(pathname = '/') {
  const path = stripLangPrefix(pathname || '/')
  if (!isTranslated(path)) return {}
  const map = {}
  for (const lang of LANGS) map[HREFLANG[lang]] = canonicalUrl(path, lang)
  map['x-default'] = canonicalUrl(path)
  return map
}

// Router path prefix for the active language ('' for the default language).
// Use when building in-app navigation targets so the language context is kept.
export function langPrefix(lang) {
  return !lang || lang === DEFAULT_LANG ? '' : `/${lang}`
}

// Strip a leading `/<lang>` segment from a router pathname so we can compare
// routes regardless of the active language prefix.
export function stripLangPrefix(pathname = '/') {
  const m = pathname.match(/^\/(en|tl|ilo|bis)(\/.*)?$/)
  if (!m) return pathname
  return m[2] || '/'
}

/**
 * Put an in-app path under the active language, so following a link never drops
 * a reader back into English. External URLs, bare #hash / ?query targets and
 * paths that already carry a language are returned untouched.
 */
export function localizePath(to, lang) {
  if (typeof to !== 'string' || !to.startsWith('/') || to.startsWith('//')) return to
  const base = langPrefix(lang)
  if (!base) return to
  const [pathname] = to.split(/[?#]/)
  if (stripLangPrefix(pathname) !== pathname) return to
  return to === '/' ? base : `${base}${to}`
}
