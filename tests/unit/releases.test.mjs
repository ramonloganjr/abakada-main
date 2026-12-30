import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addReleases, lastChecked, versionFromTag } from '../../scripts/add-releases.mjs'
import { RELEASE_VALID_DAYS, latestRelease } from '../../src/lib/catalog.js'

test('a version is read only from a tag that plainly holds the tool\'s own', () => {
  assert.equal(versionFromTag('v3.7.27', 'Joplin'), '3.7.27')
  assert.equal(versionFromTag('2.0.4', 'Logseq'), '2.0.4')
  assert.equal(versionFromTag('Audacity-4.0.2', 'Audacity'), '4.0.2')
  assert.equal(versionFromTag('4.8-stable', 'Godot'), '4.8')
  // The web app only, a long-term release, a beta, and nothing at all.
  for (const [tag, name] of [
    ['web-v2026.11.6', 'Bitwarden'], ['final-3_44_17', 'QGIS'], ['26.12b1', 'Anki'], ['nightly', 'X'], [null, 'X'],
  ]) assert.equal(versionFromTag(tag, name), null, tag)
})

test('the day a project was checked is its newest line in the history', () => {
  const days = lastChecked('date,repo,stars,open_issues\n2026-12-30,a/B,1,1\n2026-12-29,a/B,1,1\n2026-12-28,c/d,1,1\n')
  assert.deepEqual([...days], [['a/b', '2026-12-30'], ['c/d', '2026-12-28']])
})

test('only a tool with the same repository gets a release, and it gets all of it', () => {
  const tools = [
    { id: 'match', name: 'Match', repo_url: 'https://github.com/a/b' },
    { id: 'other-repo', name: 'Match', repo_url: 'https://github.com/a/other' },
    { id: 'gitlab', name: 'Match', repo_url: 'https://gitlab.com/a/b' },
    { id: 'unchecked', name: 'Unchecked', repo_url: 'https://github.com/c/d' },
    { id: 'no-repo', name: 'None' },
  ]
  const tracked = [{ repo: 'A/B', version: 'v1.2', released: '2026-12-01' }, { repo: 'c/d', version: 'v9.9', released: '2026-12-01' }]
  assert.equal(addReleases(tools, tracked, new Map([['a/b', '2026-12-30']])), 1)
  const { release_version, release_date, releaseChecked } = tools[0]
  assert.deepEqual([release_version, release_date, releaseChecked], ['1.2', '2026-12-01', '2026-12-30'])
  assert.deepEqual(tools.slice(1).filter((t) => 'release_version' in t), [])
})

test('a release stops being called the latest once the check is old', () => {
  const tool = { id: 'x', name: 'X', category: 'media', release_version: '1.2', release_date: '2025-01-01', releaseChecked: '2026-12-01' }
  const day = (n) => Date.parse('2026-12-01') + n * 864e5
  assert.deepEqual(latestRelease(tool, day(RELEASE_VALID_DAYS)), { version: '1.2', date: '2025-01-01', checked: '2026-12-01' })
  assert.equal(latestRelease(tool, day(RELEASE_VALID_DAYS + 1)), null)
  assert.equal(latestRelease({ ...tool, releaseChecked: undefined }, day(1)), null)
  assert.equal(latestRelease(null), null)
})
