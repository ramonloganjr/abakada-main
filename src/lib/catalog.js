// @ts-check
// Pure helpers for reading a tools.json record. Kept free of React, i18n, and the
// DOM so they are trivially unit-testable; components layer translation and
// presentation on top (same split as `install.js`).

// Headline catalog figures quoted in prose and SEO copy: the homepage title and
// meta description, the FAQ, the platform guide. tools.json is fetched at runtime,
// long after those strings are constructed, so the numbers cannot be derived where
// they are used and have to be stated. Stating them once here keeps the copy in
// one place, and tests/unit/catalog.test.mjs asserts both against tools.json, so
// adding a tool without updating them fails CI instead of silently drifting.
export const CATALOG_TOOL_COUNT = 1275
export const CATALOG_FOSS_COUNT = 1178
export const CATALOG_CATEGORY_COUNT = 45

// "1,275" — fixed to en-US so the figure is identical in prerendered HTML and in
// the browser, whatever locale the visitor's runtime defaults to.
export const catalogToolCount = () => CATALOG_TOOL_COUNT.toLocaleString('en-US')

// Use this one wherever the sentence says "open-source tools": the catalog also
// lists tools that are not open source, so the full count would overstate it.
export const catalogFossCount = () => CATALOG_FOSS_COUNT.toLocaleString('en-US')

// Rounded down, so it never claims more than the catalog holds.
export const CATALOG_FOSS_PERCENT = Math.floor((CATALOG_FOSS_COUNT / CATALOG_TOOL_COUNT) * 100)

// License identifiers that mark a record as free/open-source when the explicit
// `is_foss` flag is absent. Matched case-insensitively against `license`.
const FOSS_LICENSE_HINTS = ['MIT', 'GPL', 'LGPL', 'Apache', 'BSD', 'MPL', 'AGPL', 'CC0', 'Unlicense']

// Is this a free/open-source record? `is_foss` wins when present; otherwise fall
// back to sniffing the license string, so older records without the flag still
// get the right badge.
/** @param {import('../types').Tool | null | undefined} tool @returns {boolean} */
export function isFossTool(tool) {
  if (!tool) return false
  if (tool.is_foss != null) return tool.is_foss === true
  const license = (tool.license || '').toUpperCase()
  return FOSS_LICENSE_HINTS.some((l) => license.includes(l.toUpperCase()))
}

/**
 * What a visitor may expect to pay, and under which terms.
 *
 * - `open-source`      recognized open-source licence
 * - `source-available` public code, but the licence limits some uses
 * - `free`             closed source, no paid version found on the official site
 * - `partly-paid`      a free version exists; some features or uses cost money
 * - `paid`             has to be paid for, with a free trial at most
 * - `unchecked`        not open source, and nobody has checked the price yet
 *
 * `cost` is only ever set from the official site, together with the date it was
 * read (`costChecked`). Without it the answer is "not checked", never a guess.
 * @typedef {'open-source' | 'source-available' | 'free' | 'partly-paid' | 'paid' | 'unchecked'} ToolAccess
 */

/** @param {import('../types').Tool | null | undefined} tool @returns {ToolAccess} */
export function toolAccess(tool) {
  if (isFossTool(tool)) return 'open-source'
  if (tool?.cost === 'paid' || tool?.cost === 'partly-paid') return tool.cost
  if (tool?.license_type === 'Source-available') return 'source-available'
  if (tool?.cost === 'free') return 'free'
  return 'unchecked'
}

/** Translation key and English label for each kind of access. */
export const ACCESS_LABELS = {
  'open-source': { key: 'license.openSource', label: 'Open Source' },
  'source-available': { key: 'license.sourceAvailable', label: 'Source Available' },
  free: { key: 'license.free', label: 'Free' },
  'partly-paid': { key: 'license.partlyPaid', label: 'Partly Paid' },
  paid: { key: 'license.paid', label: 'Paid' },
  unchecked: { key: 'license.notOpenSource', label: 'Not Open Source' },
}

/**
 * The recorded review of a tool, or null when nobody has recorded one. Never
 * falls back to a date of our own making.
 * @param {import('../types').Tool | null | undefined} tool
 * @returns {{ date: string, by: string } | null}
 */
export function toolReview(tool) {
  return tool?.lastReviewed && tool?.reviewedBy ? { date: tool.lastReviewed, by: tool.reviewedBy } : null
}

const DAY = 24 * 60 * 60 * 1000

// `npm run activity` reads the dates from the repositories. After this long the
// reading is too old to tell a visitor anything, so the badge goes away. Dates
// that were typed in once and never read again had the site calling Kdenlive and
// 556 other tools stale.
export const ACTIVITY_VALID_DAYS = 120

/**
 * How recently a tool's code changed, as of the day its repository was last read.
 *
 * - `active`    within three months
 * - `stable`    within a year
 * - `stale`     longer ago
 * - `archived`  its owner has closed the repository to changes
 *
 * Null when nobody has read the repository, or not recently enough.
 * @param {import('../types').Tool | null | undefined} tool
 * @param {number} [now]
 * @returns {'active' | 'stable' | 'stale' | 'archived' | null}
 */
export function projectActivity(tool, now = Date.now()) {
  if (!tool?.last_update || !tool.updateChecked) return null
  const checked = Date.parse(tool.updateChecked)
  if (now - checked > ACTIVITY_VALID_DAYS * DAY) return null
  if (tool.archived) return 'archived'
  const months = (checked - Date.parse(tool.last_update)) / DAY / 30
  if (months < 3) return 'active'
  return months < 12 ? 'stable' : 'stale'
}

// Versions are added when the site is built, so they are as old as the last
// deploy. After this long "latest" is a guess, and the page stops saying it.
export const RELEASE_VALID_DAYS = 30

/**
 * A tool's newest release and the day somebody last looked, or null when it is
 * not known or was read too long ago.
 * @param {import('../types').Tool | null | undefined} tool
 * @param {number} [now]
 * @returns {{ version: string, date: string, checked: string } | null}
 */
export function latestRelease(tool, now = Date.now()) {
  if (!tool?.release_version || !tool.release_date || !tool.releaseChecked) return null
  if (now - Date.parse(tool.releaseChecked) > RELEASE_VALID_DAYS * DAY) return null
  return { version: tool.release_version, date: tool.release_date, checked: tool.releaseChecked }
}

// App-store destinations a record can carry: the two mobile stores first, then
// the desktop one, matching the `platforms` vocabulary ordering used elsewhere
// in the catalog. `icon` reuses the existing platform glyph set, so store links
// inherit the same iconography as the platform badges rather than introducing
// new artwork.
/** @type {Array<{ id: string, icon: string, labelKey: string, label: string, read: (t: import('../types').Tool) => string | undefined }>} */
const APP_STORES = [
  { id: 'android', icon: 'android', labelKey: 'tools.googlePlay', label: 'Google Play', read: (t) => t.android_url },
  { id: 'ios', icon: 'ios', labelKey: 'tools.appStore', label: 'App Store', read: (t) => t.ios_url },
  { id: 'windows', icon: 'windows', labelKey: 'tools.microsoftStore', label: 'Microsoft Store', read: (t) => t.windows_url },
]

/**
 * App-store links a record actually has, in a render-ready shape.
 * URL safety is left to the caller's `isSafeUrl` check at the href, matching how
 * every other external link in the catalog is rendered.
 * @param {import('../types').Tool | null | undefined} tool
 * @returns {Array<{ id: string, url: string, icon: string, labelKey: string, label: string }>}
 */
export function getAppStoreLinks(tool) {
  if (!tool) return []
  const links = []
  for (const store of APP_STORES) {
    const url = store.read(tool)
    if (url) links.push({ id: store.id, url, icon: store.icon, labelKey: store.labelKey, label: store.label })
  }
  return links
}
