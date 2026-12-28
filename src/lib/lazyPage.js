import { lazy } from 'react'

const KEY = 'abakada-chunk-reload'
const RETRY_WINDOW_MS = 30_000

// Reload the current address, at most once in a while per address, so a page
// that can never load ends at the error screen instead of looping.
function reloadOnce() {
  try {
    const last = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    if (last?.url === location.href && Date.now() - last.at < RETRY_WINDOW_MS) return false
    sessionStorage.setItem(KEY, JSON.stringify({ url: location.href, at: Date.now() }))
  } catch {
    return false
  }
  location.reload()
  return true
}

/**
 * React.lazy for route components, for when a page's program file is gone.
 *
 * That happens when a new version was deployed after this tab opened (the old
 * files no longer exist), and offline, when the page was never saved. Either
 * way a full page load gives the right answer — the new version, the copy in a
 * downloaded pack, or the offline page — where throwing gave "Something went
 * wrong".
 */
export function lazyPage(load) {
  return lazy(() =>
    load().catch((err) => {
      if (reloadOnce()) return new Promise(() => {}) // the loader stays up until the reload
      throw err
    }),
  )
}
