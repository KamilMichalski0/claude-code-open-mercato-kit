import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { checkIntent } from '../check-intents.mjs'

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url))
const template = readFileSync(join(repoRoot, 'intent/TEMPLATE.md'), 'utf8')
const cli = fileURLToPath(new URL('../check-intents.mjs', import.meta.url))

test('checkIntent accepts the template', () => {
  assert.deepEqual(checkIntent(template), [])
})

test('checkIntent reports a missing Constraints heading', () => {
  const broken = template.replace('## Constraints\n', '')
  assert.deepEqual(checkIntent(broken), ['## Constraints'])
})

test('checkIntent reports a status outside draft, accepted and rejected', () => {
  const broken = template.replace('Status: draft.', 'Status: maybe.')
  assert.ok(checkIntent(broken).some((problem) => problem.includes('Status')))
})

test('checkIntent reports a missing title line', () => {
  const broken = template.replace(/^# Intent: .*\n/, '# Something else\n')
  assert.ok(checkIntent(broken).some((problem) => problem.includes('# Intent:')))
})

test('CLI exits 1 when an intent in the root is broken and names the file', () => {
  const root = mkdtempSync(join(tmpdir(), 'intents-'))
  mkdirSync(join(root, 'intent', '002-broken'), { recursive: true })
  writeFileSync(join(root, 'intent', '002-broken', 'intent.md'), template.replace('## Problem\n', ''))
  const run = spawnSync(process.execPath, [cli, '--root', root], { encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stdout + run.stderr, /002-broken/)
})

test('CLI exits 0 for the intents committed in this repository', () => {
  const run = spawnSync(process.execPath, [cli, '--root', repoRoot], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
})
