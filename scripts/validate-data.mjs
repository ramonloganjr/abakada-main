#!/usr/bin/env node
// JSON Schema validation for the hand-maintained data files. Run in CI and as a
// prebuild-adjacent gate (`npm run validate:data`) so a malformed tool / toolkit /
// curriculum record fails fast instead of shipping a broken page.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import Ajv from 'ajv'
import { isCodeHost } from './refresh-activity.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'))
const ajv = new Ajv({ allErrors: true, allowUnionTypes: true })

const toolsSchema = {
  type: 'object',
  required: ['tools'],
  properties: {
    tools: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['id', 'name', 'category'],
        properties: {
          id: { type: 'string', minLength: 1 },
          name: { type: 'string', minLength: 1 },
          category: { type: 'string', minLength: 1 },
          tagline: { type: 'string' },
          description: { type: 'string' },
          website: { type: 'string' },
          license: { type: 'string' },
          platforms: { type: 'array', items: { type: 'string' } },
          tags: { type: 'array', items: { type: 'string' } },
          alternatives_to: { type: 'array', items: { type: 'string' } },
          is_foss: { type: 'boolean' },
          cost: { enum: ['free', 'partly-paid', 'paid'] },
          costChecked: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          lastReviewed: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          reviewedBy: { type: 'string', minLength: 1 },
          last_update: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          updateChecked: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          archived: { const: true },
        },
        // A review needs a name. A price and a last update need the date they were read.
        dependencies: {
          lastReviewed: ['reviewedBy'],
          reviewedBy: ['lastReviewed'],
          cost: ['costChecked'],
          costChecked: ['cost'],
          last_update: ['updateChecked'],
          updateChecked: ['last_update'],
          archived: ['updateChecked'],
        },
        additionalProperties: true,
      },
    },
  },
  additionalProperties: true,
}

const learningSchema = {
  type: 'object',
  required: ['toolkits'],
  properties: {
    toolkits: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['id', 'title', 'stages'],
        properties: {
          id: { type: 'string', minLength: 1 },
          title: { type: 'string', minLength: 1 },
          stages: { type: 'array', minItems: 1 },
          curriculum: { type: 'array', items: { type: 'string' } },
          audiences: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: true,
      },
    },
  },
  additionalProperties: true,
}

const curriculumSchema = {
  type: 'object',
  required: ['strands'],
  properties: {
    strands: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['id', 'category', 'label'],
        properties: {
          id: { type: 'string', minLength: 1 },
          category: { type: 'string', minLength: 1 },
          label: { type: 'string', minLength: 1 },
        },
        additionalProperties: true,
      },
    },
  },
  additionalProperties: true,
}

let failed = false
function check(name, schema, data) {
  if (ajv.validate(schema, data)) {
    console.log(`✔ ${name} valid`)
    return true
  }
  failed = true
  console.error(`✖ ${name} failed schema validation:`)
  for (const e of (ajv.errors || []).slice(0, 20)) console.error(`    ${e.instancePath || '(root)'} ${e.message}`)
  return false
}

const tools = read('public/assets/data/tools.json')
const learning = read('public/assets/data/learning-paths.json')
const curriculum = read('public/assets/data/curriculum.json')

check('tools.json', toolsSchema, tools)
check('learning-paths.json', learningSchema, learning)
check('curriculum.json', curriculumSchema, curriculum)

// Integrity: unique tool IDs
const ids = tools.tools.map((t) => t.id)
const dupes = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]
if (dupes.length) { failed = true; console.error(`✖ duplicate tool IDs: ${dupes.join(', ')}`) }
else console.log(`✔ ${ids.length} unique tool IDs`)

// Claims a visitor reads as fact: no dates in the future, and no "Open Source"
// label on a licence that limits who may use the software or for what.
const today = new Date().toISOString().slice(0, 10)
const NOT_OPEN_SOURCE = /^(SSPL|BSL|BUSL|ELv2|FSL|Fair-code|PolyForm|CreativeML|Proprietary|Freeware|Custom|OpenRAIL|Open WebUI|ScyllaDB|PLANKA|tldraw|Cachet)|Sustainable Use|Source.Available|EULA/i
for (const t of tools.tools) {
  for (const field of ['lastReviewed', 'costChecked']) {
    if (t[field] > today) { failed = true; console.error(`✖ ${t.id}: ${field} ${t[field]} is in the future`) }
  }
  if (t.is_foss && NOT_OPEN_SOURCE.test(t.license || '')) { failed = true; console.error(`✖ ${t.id}: "${t.license}" is not an open-source licence, so is_foss must be false`) }
  if (t.repo_url && !isCodeHost(t.repo_url)) { failed = true; console.error(`✖ ${t.id}: repo_url ${t.repo_url} is not on a known code host. Link the source code, or leave repo_url out. A new code host goes in scripts/refresh-activity.mjs`) }
  if (t.is_foss && t.cost) { failed = true; console.error(`✖ ${t.id}: cost is only for tools that are not open source`) }
}

// Every tool a learning path recommends must exist
const toolIds = new Set(ids)
for (const tk of learning.toolkits) {
  for (const id of tk.stages.flatMap((s) => s.toolIds || [])) {
    if (!toolIds.has(id)) { failed = true; console.error(`✖ toolkit "${tk.id}" recommends unknown tool "${id}"`) }
  }
}

// Referential integrity: every toolkit curriculum strand must exist
const strandIds = new Set(curriculum.strands.map((s) => s.id))
for (const tk of learning.toolkits) {
  for (const c of tk.curriculum || []) {
    if (!strandIds.has(c)) { failed = true; console.error(`✖ toolkit "${tk.id}" references unknown strand "${c}"`) }
  }
}
if (!failed) console.log('✔ curriculum references resolve')

if (failed) { console.error('\nData validation FAILED'); process.exit(1) }
console.log('\nAll data valid.')
