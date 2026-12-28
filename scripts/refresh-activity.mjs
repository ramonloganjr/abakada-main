#!/usr/bin/env node
// Reads the date of each tool's newest code change from its public repository and
// records it in tools.json: `npm run activity`.
//
//   last_update     newest commit on the repository's main branch
//   updateChecked   the day this script read it
//   archived        true when the owner has closed the repository to changes
//
// A tool whose repository cannot be read gets none of the three. The site then
// shows no activity badge for it, because nobody knows (see projectActivity() in
// src/lib/catalog.js).
//
// GitHub needs a token for this many repositories: GITHUB_TOKEN if it is set,
// otherwise the one the `gh` command line tool already holds.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const FILE = new URL('../public/assets/data/tools.json', import.meta.url)
const GITLAB_HOSTS = [
  'gitlab.com', 'gitlab.gnome.org', 'gitlab.freedesktop.org', 'invent.kde.org', 'gitlab.xfce.org',
  'gitlab.isc.org', 'gitlab.winehq.org', 'git.jami.net', 'dev.funkwhale.audio', 'git.synz.io', 'code.briarproject.org',
]
const FORGEJO_HOSTS = ['codeberg.org', 'code.blicky.net']
// Hosts that show source code but have no common way to ask for the last change.
const OTHER_CODE_HOSTS = [
  'sourceforge.net', 'bitbucket.org', 'git.sr.ht', 'launchpad.net', 'code.launchpad.net', 'savannah.gnu.org',
  'savannah.nongnu.org', 'cgit.git.savannah.gnu.org', 'repo.or.cz', 'git.zx2c4.com', 'git.lyx.org',
  'git.claws-mail.org', 'cgit.drumgizmo.org', 'thekelleys.org.uk', 'git.gnupg.org', 'git.proxmox.com',
  'git.dec05eba.com', 'svn.filezilla-project.org', 'android.googlesource.com', 'ganigeorgiev.com',
]
const HEADERS = { 'User-Agent': 'tool-catalog-activity-check', Accept: 'application/json' }

/** Whether an address shows source code, rather than a project's home page. */
export function isCodeHost(url) {
  if (!url || !URL.canParse(url)) return false
  const { hostname, pathname } = new URL(url)
  if (hostname === 'github.com') return pathname.length > 1
  return [...GITLAB_HOSTS, ...FORGEJO_HOSTS, ...OTHER_CODE_HOSTS].includes(hostname)
}

/** @returns {{ kind: 'github' | 'gitlab' | 'forgejo', host: string, path: string } | null} */
export function repository(url) {
  if (!url || !URL.canParse(url)) return null
  const { hostname: host, pathname } = new URL(url)
  const path = pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '')
  const parts = path.split('/').length
  if (host === 'github.com' && parts === 2) return { kind: 'github', host, path }
  if (GITLAB_HOSTS.includes(host) && parts >= 2) return { kind: 'gitlab', host, path }
  if (FORGEJO_HOSTS.includes(host) && parts === 2) return { kind: 'forgejo', host, path }
  return null
}

async function getJson(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30_000) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return res.json()
}

async function readGitHub(paths, token) {
  const found = new Map()
  for (let i = 0; i < paths.length; i += 50) {
    const batch = paths.slice(i, i + 50)
    const fields = batch.map((path, n) => {
      const [owner, name] = path.split('/')
      return `r${n}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) {
        isArchived defaultBranchRef { target { ... on Commit { committedDate } } } }`
    })
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { ...HEADERS, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ query: `{ ${fields.join('\n')} }` }),
      signal: AbortSignal.timeout(60_000),
    })
    const { data, errors, message } = await res.json()
    // A repository that is gone comes back as null next to a NOT_FOUND error.
    const fatal = (errors || []).filter((e) => !['NOT_FOUND', 'FORBIDDEN'].includes(e.type))
    if (!data || fatal.length) throw new Error(`GitHub: ${message || JSON.stringify(fatal.slice(0, 2))}`)
    batch.forEach((path, n) => {
      const date = data[`r${n}`]?.defaultBranchRef?.target?.committedDate
      if (date) found.set(path, { date, archived: data[`r${n}`].isArchived })
    })
  }
  return found
}

async function readOther({ kind, host, path }) {
  if (kind === 'gitlab') {
    const api = `https://${host}/api/v4/projects/${encodeURIComponent(path)}`
    const [project, commits] = [await getJson(api), await getJson(`${api}/repository/commits?per_page=1`)]
    return commits?.[0] ? { date: commits[0].committed_date, archived: project?.archived === true } : null
  }
  const api = `https://${host}/api/v1/repos/${path}`
  const [project, commits] = [await getJson(api), await getJson(`${api}/commits?limit=1&stat=false`)]
  return commits?.[0] ? { date: commits[0].commit.committer.date, archived: project?.archived === true } : null
}

export async function main() {
  const token = process.env.GITHUB_TOKEN || execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim()
  const data = JSON.parse(readFileSync(FILE, 'utf8'))
  const today = new Date().toISOString().slice(0, 10)
  const repos = new Map(data.tools.map((t) => [t.id, repository(t.repo_url)]))
  const github = await readGitHub([...new Set([...repos.values()].filter((r) => r?.kind === 'github').map((r) => r.path))], token)

  const unreadable = []
  let read = 0
  for (const tool of data.tools) {
    const repo = repos.get(tool.id)
    let activity = null
    if (repo) {
      try {
        activity = repo.kind === 'github' ? github.get(repo.path) : await readOther(repo)
      } catch (error) {
        // One host being down should not wipe what an earlier run read there.
        console.warn(`[activity] kept the old record of ${tool.id}: ${error.message}`)
        continue
      }
      if (!activity) unreadable.push(`${tool.id}  ${tool.repo_url}`)
    }
    delete tool.last_update
    delete tool.updateChecked
    delete tool.archived
    if (!activity) continue
    tool.last_update = new Date(activity.date).toISOString().slice(0, 10)
    tool.updateChecked = today
    if (activity.archived) tool.archived = true
    read += 1
  }
  writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n')
  console.log(`[activity] ${read} of ${data.tools.length} tools have a repository we could read.`)
  if (unreadable.length) console.log(`[activity] ${unreadable.length} repository links lead nowhere:\n  ${unreadable.join('\n  ')}`)
}

if (process.argv[1]?.endsWith('refresh-activity.mjs')) await main()
