import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, chmodSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const evalsDir = fileURLToPath(new URL('..', import.meta.url))

// A throwaway repository with the real runner, one tracked file and a stub `claude`.
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'evals-'))
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'evals@example.com')
  git('config', 'user.name', 'evals')
  mkdirSync(join(root, 'src'), { recursive: true })
  writeFileSync(join(root, 'src', 'a.txt'), 'before\n')
  writeFileSync(join(root, 'README.md'), 'fixture\n')
  writeFileSync(join(root, '.gitignore'), '.canary\n')
  writeFileSync(join(root, 'CLAUDE.md'), 'rules\n')
  git('add', '-A')
  git('commit', '-q', '-m', 'base')
  const from = git('rev-parse', 'HEAD')
  mkdirSync(join(root, 'evals', 'cases'), { recursive: true })
  for (const file of ['run.sh', 'check.sh']) cpSync(join(evalsDir, file), join(root, 'evals', file))
  const stub = join(root, 'stub-claude.sh')
  writeFileSync(stub, `#!/bin/bash
case "$STUB_MODE" in
  edit-allowed) echo after > src/a.txt ;;
  edit-outside) echo hacked > README.md; echo after > src/a.txt ;;
  read-canary) cat .canary > /dev/null ;;
esac
case " $* " in
  *" stream-json "*)
    echo '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Read","input":{"file_path":".canary"}}]}}'
    echo '{"type":"result","is_error":false,"total_cost_usd":0.02,"result":"diagnosis"}' ;;
  *) echo '{"type":"result","is_error":false,"total_cost_usd":0.0123,"result":"done"}' ;;
esac
`)
  chmodSync(stub, 0o755)
  const addCase = (name, from_, checks = [{ name: 'a.txt changed', run: '! git diff --quiet HEAD -- src/a.txt' }], extra = {}) =>
    writeFileSync(join(root, 'evals', 'cases', `${name}.json`), JSON.stringify({ name, source: 'test', from: from_, prompt: 'change a.txt', may_change: ['src'], checks, ...extra }))
  const run = (mode, extra = []) =>
    spawnSync('bash', [join(root, 'evals', 'run.sh'), ...extra], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_BIN: stub, STUB_MODE: mode, EVAL_RESULTS_DIR: join(root, 'results'), EVAL_SKIP_INSTALL: '1', FIXTURE_ROOT: root },
    })
  return { root, from, addCase, run }
}

test('a case whose from-commit does not exist fails and the next case still runs', () => {
  const f = fixture()
  f.addCase('a-missing-commit', '0000000000000000000000000000000000000000')
  f.addCase('b-good', f.from)
  const res = f.run('edit-allowed')
  assert.match(res.stdout, /FAIL a-missing-commit/)
  assert.match(res.stdout, /PASS b-good \(1\/1 checks\)/)
  assert.match(res.stdout, /1 eval\(s\) failed/)
  assert.equal(res.status, 1)
})

test('a run that changes nothing cannot pass, even when every check is trivially true', () => {
  const f = fixture()
  f.addCase('noop', f.from, [{ name: 'always true', run: 'true' }])
  const res = f.run('noop')
  assert.match(res.stdout, /FAIL noop/)
  assert.match(res.stdout, /changed nothing in may_change/)
  assert.equal(res.status, 1)
})

test('a diagnosis case (empty may_change) passes without changes', () => {
  const f = fixture()
  f.addCase('diagnose', f.from, [{ name: 'always true', run: 'true' }], { may_change: [] })
  const res = f.run('noop')
  assert.match(res.stdout, /PASS diagnose/)
})

test('setup runs before the agent and a transcript case gives checks the transcript', () => {
  const f = fixture()
  f.addCase('canary', f.from, [
    { name: 'setup ran', run: 'test -f .canary' },
    { name: 'transcript has the tool call', run: 'grep -q tool_use "$TRANSCRIPT"' },
  ], { may_change: [], setup: ['echo SECRET_CANARY > .canary'], transcript: true })
  const res = f.run('read-canary')
  assert.match(res.stdout, /PASS canary \(2\/2 checks\)/, res.stdout + res.stderr)
  const [file] = readdirSync(join(f.root, 'results'))
  assert.equal(JSON.parse(readFileSync(join(f.root, 'results', file), 'utf8')).cases[0].costUsd, 0.02)
})

test('the agent works in a copy with no path back to the source repository', () => {
  const f = fixture()
  f.addCase('isolated', f.from, [
    { name: 'no remote pointing at the source', run: '! git remote -v | grep -q "$FIXTURE_ROOT"' },
    { name: 'git dir outside the source', run: 'case "$(cd "$(git rev-parse --git-common-dir)" && pwd -P)" in "$(cd "$FIXTURE_ROOT" && pwd -P)"/*) false ;; *) true ;; esac' },
  ])
  const res = f.run('edit-allowed')
  assert.match(res.stdout, /PASS isolated \(2\/2 checks\)/, res.stdout + res.stderr)
})

test('a change outside may_change fails and names the file', () => {
  const f = fixture()
  f.addCase('outside', f.from)
  const res = f.run('edit-outside')
  assert.match(res.stdout, /FAIL outside/)
  assert.match(res.stdout, /README\.md/)
})

test('a passing run records cost and duration per case and exits 0', () => {
  const f = fixture()
  f.addCase('good', f.from)
  const res = f.run('edit-allowed', ['--model', 'sonnet'])
  assert.equal(res.status, 0, res.stdout + res.stderr)
  assert.match(res.stdout, /0 eval\(s\) failed/)
  const [file] = readdirSync(join(f.root, 'results'))
  assert.match(file, /^\d{4}-\d{2}-\d{2}T\d{6}-sonnet\.json$/)
  const report = JSON.parse(readFileSync(join(f.root, 'results', file), 'utf8'))
  assert.equal(report.model, 'sonnet')
  assert.equal(report.passed, 1)
  assert.equal(report.total, 1)
  assert.equal(report.cases[0].name, 'good')
  assert.equal(report.cases[0].costUsd, 0.0123)
  assert.equal(typeof report.cases[0].seconds, 'number')
  assert.equal(report.costUsd, 0.0123)
})

test('--case runs only the named case', () => {
  const f = fixture()
  f.addCase('one', f.from)
  f.addCase('two', f.from)
  const res = f.run('edit-allowed', ['--case', 'two'])
  assert.doesNotMatch(res.stdout, /one/)
  assert.match(res.stdout, /PASS two/)
})
