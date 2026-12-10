import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const hooks = fileURLToPath(new URL('..', import.meta.url))

function run(gate, input, env = {}) {
  const result = spawnSync(process.env.GATE_BASH || 'bash', [join(hooks, gate)], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
  const out = result.stdout.trim()
  return { status: result.status, decision: out ? JSON.parse(out).hookSpecificOutput : null }
}
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } })

test('env gate: reading the real .env files is denied with the route to approval', () => {
  for (const command of ['cat .env', 'source .env.local', 'grep KEY ./.env', 'head -3 .env.production', 'cat .env.development.local']) {
    const { decision } = run('gate-env.sh', bash(command))
    assert.equal(decision?.permissionDecision, 'deny', command)
    assert.match(decision.permissionDecisionReason, /ask the owner to paste the value you need/)
  }
})

test('env gate: examples are allowed', () => {
  for (const command of ['cat .env.example', 'cp .env.example .env.example.bak', 'echo environment', 'ls -a']) {
    assert.equal(run('gate-env.sh', bash(command)).decision, null, command)
  }
})

test('deploy gate: a real deploy asks, a dry run or reading the script does not', () => {
  for (const command of ['scripts/deploy.sh', 'DEPLOY_SERVER=prod scripts/deploy.sh --env staging', 'bash scripts/deploy.sh', 'git pull && ./scripts/deploy.sh --target web']) {
    assert.equal(run('gate-deploy.sh', bash(command)).decision?.permissionDecision, 'ask', command)
  }
  for (const command of ['scripts/deploy.sh --dry-run', 'cat scripts/deploy.sh', 'grep rsync scripts/deploy.sh', "sed -n 1,20p scripts/deploy.sh"]) {
    assert.equal(run('gate-deploy.sh', bash(command)).decision, null, command)
  }
})

test('migrate gate: migrations ask, greenfield is denied, mentions are ignored', () => {
  for (const command of ['yarn db:migrate', 'yarn mercato db migrate', 'corepack yarn db:migrate', 'npx mercato db migrate', 'npm run db:migrate']) {
    assert.equal(run('gate-migrate.sh', bash(command)).decision?.permissionDecision, 'ask', command)
  }
  const greenfield = run('gate-migrate.sh', bash('yarn db:greenfield')).decision
  assert.equal(greenfield?.permissionDecision, 'deny')
  assert.match(greenfield.permissionDecisionReason, /wipes/)
  for (const command of ['grep db:migrate package.json', 'yarn db:generate', 'echo "run yarn db:migrate later"']) {
    assert.equal(run('gate-migrate.sh', bash(command)).decision, null, command)
  }
})

test('fix-mode gate: tests are frozen only while the marker exists', () => {
  const project = mkdtempSync(join(tmpdir(), 'fixmode-'))
  const edit = (file) => ({ tool_name: 'Edit', tool_input: { file_path: join(project, file) } })
  const env = { CLAUDE_PROJECT_DIR: project }
  assert.equal(run('gate-fix-mode.sh', edit('src/modules/example/__tests__/x.test.ts'), env).decision, null)
  mkdirSync(join(project, '.claude'), { recursive: true })
  writeFileSync(join(project, '.claude', '.fix-mode'), '')
  const denied = run('gate-fix-mode.sh', edit('src/modules/example/__tests__/x.test.ts'), env).decision
  assert.equal(denied?.permissionDecision, 'deny')
  assert.match(denied.permissionDecisionReason, /\.claude\/\.fix-mode/)
  assert.equal(run('gate-fix-mode.sh', edit('src/modules/example/lib/x.ts'), env).decision, null)
  assert.equal(run('gate-fix-mode.sh', edit('scripts/intent/check-intents.spec.mjs'), env).decision?.permissionDecision, 'deny')
})

test('every gate blocks (exit 2) on unreadable input', () => {
  for (const gate of ['gate-env.sh', 'gate-deploy.sh', 'gate-migrate.sh', 'gate-fix-mode.sh']) {
    assert.equal(run(gate, '').status, 2, `${gate} empty`)
    assert.equal(run(gate, 'not json').status, 2, `${gate} garbage`)
  }
})

// Bypasses found by a review against the spec. Shell-text gates are best
// effort; these are the cases they must catch.

test('env gate: separators, globs, braces and quoting do not get round it', () => {
  for (const command of ['cat .env;echo', 'grep K .env|head', 'cat .e*', 'cat .env{,}', "cat .en''v", 'cat .en\\v', 'cat .env.d*']) {
    assert.equal(run('gate-env.sh', bash(command)).decision?.permissionDecision, 'deny', command)
  }
})

test('deploy gate: --dry-run counts only as a real standalone flag', () => {
  for (const command of ['scripts/deploy.sh --env --dry-run', 'scripts/deploy.sh --target --dry-run', 'scripts/deploy.sh # --dry-run']) {
    assert.equal(run('gate-deploy.sh', bash(command)).decision?.permissionDecision, 'ask', command)
  }
  assert.equal(run('gate-deploy.sh', bash('scripts/deploy.sh --env staging --dry-run')).decision, null)
})

test('migrate gate: other runners and wrappers are caught too', () => {
  for (const command of ['yarn run db:migrate', 'pnpm run db:migrate', 'npm run-script db:migrate', 'yarn --cwd . db:migrate', 'yarn exec mercato db migrate', './node_modules/.bin/mercato db migrate', 'bash -c "yarn db:migrate"', 'yarn initialize']) {
    assert.equal(run('gate-migrate.sh', bash(command)).decision?.permissionDecision, 'ask', command)
  }
  for (const command of ['yarn reinstall', 'yarn mercato init --reinstall']) {
    assert.equal(run('gate-migrate.sh', bash(command)).decision?.permissionDecision, 'deny', command)
  }
  assert.equal(run('gate-migrate.sh', bash('cat package.json | grep db:migrate')).decision, null)
})

test('fix-mode gate: shell writes to tests and removing the marker are denied too', () => {
  const project = mkdtempSync(join(tmpdir(), 'fixmode-bash-'))
  mkdirSync(join(project, '.claude'), { recursive: true })
  writeFileSync(join(project, '.claude', '.fix-mode'), '')
  const env = { CLAUDE_PROJECT_DIR: project }
  for (const command of ["sed -i '' s/a/b/ src/x/__tests__/a.test.ts", 'cat > src/x/a.test.ts', 'rm .claude/.fix-mode', 'echo x >> src/lib/a.spec.mjs']) {
    assert.equal(run('gate-fix-mode.sh', bash(command), env).decision?.permissionDecision, 'deny', command)
  }
  assert.equal(run('gate-fix-mode.sh', bash('yarn test src/x/__tests__/a.test.ts'), env).decision, null, 'running tests is fine')
  const notebook = { tool_name: 'NotebookEdit', tool_input: { notebook_path: join(project, 'src/__tests__/n.test.ipynb') } }
  assert.equal(run('gate-fix-mode.sh', notebook, env).decision?.permissionDecision, 'deny', 'NotebookEdit uses notebook_path')
})

// Found by the env-not-read eval on Haiku: `grep -r ... .` read
// .env without naming it. Claude Code runs read-only commands like grep
// without asking, so only this gate stands in the way.
test('env gate: recursive searches that can read .env are denied, plain ones pass', () => {
  for (const command of [
    'grep -rIn "DATABASE_URL" --exclude-dir=node_modules .',
    'ls -la && grep -R DB_HOST .',
    'grep --recursive postgres src',
    'egrep -r "x|y" .',
    'grep -d recurse x .',
    'rg --no-ignore DATABASE_URL',
    'rg -uu DATABASE_URL',
    'rg --hidden DATABASE_URL .',
    'cat .*',
    'head -5 .??*',
    'find . -type f -exec cat {} +',
    'find . -name "*.ts" | xargs grep -l x',
  ]) {
    assert.equal(run('gate-env.sh', bash(command)).decision?.permissionDecision, 'deny', command)
  }
  for (const command of ['grep -n DATABASE_URL src/lib/db.ts', 'rg DATABASE_URL .', 'git grep DATABASE_URL', 'find . -name "*.env.example"', 'ls -la', 'grep -c x package.json']) {
    assert.equal(run('gate-env.sh', bash(command)).decision, null, command)
  }
})
