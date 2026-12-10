import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { checkSkill } from '../check-skills.mjs'

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url))
const cli = fileURLToPath(new URL('../check-skills.mjs', import.meta.url))
const valid = '---\nname: sales-rules\ndescription: Use when working on deals.\n---\n\n# Sales rules\n'

test('checkSkill accepts a valid skill whose name matches its folder', () => {
  assert.deepEqual(checkSkill(valid, 'sales-rules'), [])
})

test('checkSkill reports a missing description', () => {
  assert.deepEqual(checkSkill('---\nname: sales-rules\n---\n\n# x\n', 'sales-rules'), ['description'])
})

test('checkSkill reports a name that is not kebab-case', () => {
  const problems = checkSkill(valid.replace('name: sales-rules', 'name: Sales Rules'), 'sales-rules')
  assert.ok(problems.some((p) => p.includes('kebab-case')))
})

test('checkSkill reports a name that differs from the folder', () => {
  const problems = checkSkill(valid, 'other-folder')
  assert.ok(problems.some((p) => p.includes('other-folder')))
})

test('checkSkill reports a description longer than 1024 characters', () => {
  const long = valid.replace('Use when working on deals.', 'x'.repeat(1025))
  assert.ok(checkSkill(long, 'sales-rules').some((p) => p.includes('1024')))
})

test('CLI checks own skills, skips symlinked installed skills, exits 1 on a broken one', () => {
  const root = mkdtempSync(join(tmpdir(), 'skills-'))
  const skills = join(root, '.claude', 'skills')
  mkdirSync(join(skills, 'broken-skill'), { recursive: true })
  writeFileSync(join(skills, 'broken-skill', 'SKILL.md'), '---\nname: broken-skill\n---\n')
  mkdirSync(join(root, 'elsewhere', 'om-installed'), { recursive: true })
  writeFileSync(join(root, 'elsewhere', 'om-installed', 'SKILL.md'), 'no front matter at all')
  symlinkSync(join(root, 'elsewhere', 'om-installed'), join(skills, 'om-installed'))
  const run = spawnSync(process.execPath, [cli, '--root', root], { encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stdout + run.stderr, /broken-skill/)
  assert.doesNotMatch(run.stdout + run.stderr, /om-installed/)
})

test('CLI exits 0 for the skills committed in this repository', () => {
  const run = spawnSync(process.execPath, [cli, '--root', repoRoot], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
})
