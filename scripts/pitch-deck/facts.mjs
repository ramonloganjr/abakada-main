// Every number the pitch deck quotes, read from the data the site itself shows.
import { readFileSync } from 'node:fs'
import { toolAccess } from '../../src/lib/catalog.js'
import { LANGS } from '../../src/lib/canonical.js'
import { PRESS } from '../../src/lib/press.js'

const readJson = (name) => JSON.parse(readFileSync(new URL(`../../public/assets/data/${name}`, import.meta.url), 'utf8'))

/** @param {Date} [today] the date printed next to the figures */
export function gatherFacts(today = new Date()) {
  const { tools, categories } = readJson('tools.json')
  const { toolkits, tracks, audiences } = readJson('learning-paths.json')
  const visitors = readJson('visitors.json')
  const stages = toolkits.flatMap((path) => path.stages)
  const access = { 'open-source': 0, 'source-available': 0, free: 0, 'partly-paid': 0, paid: 0, unchecked: 0 }
  for (const tool of tools) access[toolAccess(tool)] += 1

  return {
    asOf: today.toISOString().slice(0, 10),
    tools: tools.length,
    access,
    // Repositories we could open. A `repo_url` alone may just be a home page.
    withSource: tools.filter((t) => t.updateChecked).length,
    categories: categories.length,
    paths: toolkits.length,
    tracks: tracks.length,
    roles: audiences.length,
    stages: stages.length,
    // Different tools: many appear in more than one path.
    pathTools: new Set(stages.flatMap((s) => s.toolIds)).size,
    languages: LANGS.length,
    press: PRESS.length,
    visitors: visitors.totalUsers,
    visitorsAsOf: visitors.updatedAt.slice(0, 10),
  }
}
