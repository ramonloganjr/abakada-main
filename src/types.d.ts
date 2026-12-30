// Shared data-shape types for incremental TypeScript adoption. Referenced from
// JS libraries via JSDoc, e.g. `@param {import('../types').Tool[]} tools`.

export interface Tool {
  id: string
  name: string
  category: string
  tagline?: string
  description?: string
  website?: string
  license?: string
  platforms?: string[]
  tags?: string[]
  alternatives_to?: string[]
  web_try_url?: string
  /** Where the source code can be read. Left out when there is none: never the tool's website. */
  repo_url?: string
  download_url?: string
  /** Google Play listing, for tools shipping an Android app. */
  android_url?: string
  /** App Store listing, for tools shipping an iOS app. */
  ios_url?: string
  /** Microsoft Store listing, for tools shipping a packaged Windows app. */
  windows_url?: string
  /** Newest commit on the repository's main branch, YYYY-MM-DD. Written by scripts/refresh-activity.mjs. */
  last_update?: string
  /** Date `last_update` was read, YYYY-MM-DD. */
  updateChecked?: string
  /** The owner has closed the repository to changes. */
  archived?: boolean
  /** Newest release, added to the published copy by scripts/add-releases.mjs. The three come together. */
  release_version?: string
  /** Day that release came out, YYYY-MM-DD. */
  release_date?: string
  /** Day the release was last read, YYYY-MM-DD. */
  releaseChecked?: string
  is_foss?: boolean
  /** Price of a tool that is not open source, as read on its official site. */
  cost?: 'free' | 'partly-paid' | 'paid'
  /** Date `cost` was read, YYYY-MM-DD. */
  costChecked?: string
  /** Date a person last reviewed this record, YYYY-MM-DD. Set with `reviewedBy`. */
  lastReviewed?: string
  reviewedBy?: string
  stars?: number
  maturity?: string
  license_type?: string
  /** Index-time bag of words powering catalog search. */
  searchTerms?: string
}

export interface Toolkit {
  id: string
  title: string
  tagline?: string
  description?: string
  role?: string
  track?: string
  difficulty?: string
  icon?: string
  audiences?: string[]
  curriculum?: string[]
  outcomes?: string[]
  stages: unknown[]
}

export interface Strand {
  id: string
  category: string
  label: string
  fullName?: string
  description?: string
  color?: string
}

export interface Curriculum {
  categories?: Array<{ id: string; label: string; authority?: string; description?: string }>
  strands?: Strand[]
}

export interface InstallBucket {
  id: string
  platforms: string[]
}
