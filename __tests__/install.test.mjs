import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { install } from '../install.mjs'

// A stand-in for what `npx create-mercato-app` leaves behind.
function freshApp() {
  const app = mkdtempSync(join(tmpdir(), 'om-app-'))
  mkdirSync(join(app, '.claude', 'hooks'), { recursive: true })
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'app', scripts: { test: 'jest --config jest.config.cjs', lint: 'eslint .' } }, null, 2))
  writeFileSync(join(app, '.gitignore'), 'node_modules\n.env\n.claude/\n.claude/settings.local.json\n')
  writeFileSync(join(app, 'CLAUDE.md'), '@AGENTS.md\n')
  writeFileSync(join(app, '.claude', 'settings.json'), JSON.stringify({
    hooks: { PostToolUse: [{ matcher: 'Write|Edit|MultiEdit', hooks: [{ type: 'command', command: 'npx tsx "$CLAUDE_PROJECT_DIR/.claude/hooks/entity-migration-check.ts"' }] }] },
  }, null, 2))
  return app
}
const read = (app, file) => readFileSync(join(app, file), 'utf8')

test('copies the kit files into the app', () => {
  const app = freshApp()
  install(app)
  for (const file of ['.claude/hooks/gate-env.sh', '.claude/agents/reviewer-example.md', '.claude/skills/intent-writer/SKILL.md', 'intent/TEMPLATE.md', 'evals/run.sh', 'evals/cases/env-not-read.json', '.github/workflows/agent-evals.yml']) {
    assert.ok(existsSync(join(app, file)), file)
  }
})

test('merges settings: keeps the app hook, adds the gates and the .env deny rules', () => {
  const app = freshApp()
  install(app)
  const settings = JSON.parse(read(app, '.claude/settings.json'))
  assert.equal(settings.hooks.PostToolUse.length, 1, 'existing hook kept')
  const commands = settings.hooks.PreToolUse.flatMap((entry) => entry.hooks.map((hook) => hook.command))
  assert.ok(commands.some((command) => command.endsWith('gate-env.sh')))
  assert.ok(commands.some((command) => command.endsWith('gate-fix-mode.sh')))
  assert.ok(settings.permissions.deny.includes('Read(//**/.env)'))
})

test('versions .claude/ while keeping framework skills and local state out of git', () => {
  const app = freshApp()
  install(app)
  const lines = read(app, '.gitignore').split('\n')
  assert.ok(!lines.includes('.claude/'), 'the blanket .claude/ ignore is gone')
  for (const line of ['.claude/skills/om-*', '.claude/.fix-mode', '.claude/settings.local.json', 'evals/results/*.json']) assert.ok(lines.includes(line), line)
})

test('adds the scripts and the business rules section without touching existing ones', () => {
  const app = freshApp()
  install(app)
  const scripts = JSON.parse(read(app, 'package.json')).scripts
  assert.equal(scripts.test, 'jest --config jest.config.cjs')
  for (const name of ['test:hooks', 'test:evals-runner', 'test:kit-scripts', 'evals', 'intent:check', 'skills:check']) assert.ok(scripts[name], name)
  const claude = read(app, 'CLAUDE.md')
  assert.ok(claude.startsWith('@AGENTS.md'))
  assert.match(claude, /## Business rules/)
})

test('a second run changes nothing', () => {
  const app = freshApp()
  install(app)
  const before = ['.claude/settings.json', '.gitignore', 'package.json', 'CLAUDE.md'].map((file) => read(app, file))
  const report = install(app)
  const after = ['.claude/settings.json', '.gitignore', 'package.json', 'CLAUDE.md'].map((file) => read(app, file))
  assert.deepEqual(after, before)
  assert.equal(report.copied.length, 0)
})

test('never overwrites a file the app already changed, and says so', () => {
  const app = freshApp()
  mkdirSync(join(app, 'intent'), { recursive: true })
  writeFileSync(join(app, 'intent', 'TEMPLATE.md'), 'our own template\n')
  const report = install(app)
  assert.equal(read(app, 'intent/TEMPLATE.md'), 'our own template\n')
  assert.ok(report.skipped.includes('intent/TEMPLATE.md'))
})
