#!/usr/bin/env node
// Postbuild step that adds each tool's newest release to dist/assets/data/tools.json.
//
// The versions come from github.com/ramonloganjr/foss-pulse, which reads the
// releases of a list of projects once a day. Adding them here means every deploy
// ships what was known that day, and the hand-maintained tools.json in public/
// is never touched.
//
//   release_version   the version number, without the "v"
//   release_date      the day it came out
//   releaseChecked    the last day foss-pulse read that project
//
// A tool gets all three or none. If the tracker cannot be reached the build goes
// on without versions: the page then says nothing, rather than something old.
import { readFileSync, writeFileSync } from 'node:fs'
import { repository } from './refresh-activity.mjs'

const FILE = new URL('../dist/assets/data/tools.json', import.meta.url)
const TRACKER = 'https://raw.githubusercontent.com/ramonloganjr/foss-pulse/main'
const DATE = /^\d{4}-\d{2}-\d{2}$/

const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/**
 * The version number in a release tag, or null when the tag does not plainly
 * hold the tool's own version. "v3.7.27", "Audacity-4.0.2" and "4.8-stable" do.
 * "web-v2026.11.6" is one part of Bitwarden, and QGIS puts "final-" on a
 * long-term release while a newer one is out, so other words are not accepted.
 * @param {string | null | undefined} tag
 * @param {string} name the tool's name
 */
export function versionFromTag(tag, name) {
  const parts = /^(.*?)(\d+(?:[._]\d+)+)(?:-stable)?$/.exec(tag || '')
  if (!parts) return null
  const [, before, number] = parts
  if (!['', 'v', plain(name), `${plain(name)}v`].includes(plain(before))) return null
  return number.replaceAll('_', '.')
}

/** The last day each project was read, from the tracker's history files. @param {string} csv */
export function lastChecked(csv) {
  const days = new Map()
  for (const line of csv.split('\n')) {
    const [day, repo] = line.split(',')
    if (!repo || !DATE.test(day)) continue
    const key = repo.toLowerCase()
    if (!(days.get(key) >= day)) days.set(key, day)
  }
  return days
}

/** Adds the release fields to matching tools, and returns how many got them. */
export function addReleases(tools, tracked, checked) {
  const releases = new Map(tracked.map((r) => [String(r.repo).toLowerCase(), r]))
  let added = 0
  for (const tool of tools) {
    const repo = repository(tool.repo_url)
    const key = repo?.kind === 'github' ? repo.path.toLowerCase() : ''
    const release = releases.get(key)
    const version = versionFromTag(release?.version, tool.name)
    if (!version || !DATE.test(release.released || '') || !checked.has(key)) continue
    tool.release_version = version
    tool.release_date = release.released
    tool.releaseChecked = checked.get(key)
    added += 1
  }
  return added
}

async function read(path) {
  const res = await fetch(`${TRACKER}/${path}`, { signal: AbortSignal.timeout(15_000) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`${path} answered ${res.status}`)
  return res.text()
}

export async function main(now = new Date()) {
  // Last month's file too: early on the 1st, this month's does not exist yet.
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  const months = [lastMonth, now].map((d) => `history/${d.toISOString().slice(0, 7)}.csv`)
  try {
    const [tracked, ...history] = await Promise.all(['data/tools.json', ...months].map(read))
    if (!tracked) throw new Error('data/tools.json is missing')
    const data = JSON.parse(readFileSync(FILE, 'utf8'))
    const added = addReleases(data.tools, JSON.parse(tracked), lastChecked(history.filter(Boolean).join('\n')))
    writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n')
    console.log(`[releases] ${added} tools show their latest release`)
  } catch (error) {
    console.warn(`[releases] no versions in this build: ${error.message}`)
  }
}

if (process.argv[1]?.endsWith('add-releases.mjs')) await main()
