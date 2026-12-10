import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comparisonTable } from '../compare.mjs'

const run = (model, at, cases) => ({
  model,
  at,
  total: cases.length,
  passed: cases.filter((c) => c.passed).length,
  costUsd: cases.reduce((sum, c) => sum + c.costUsd, 0),
  seconds: cases.reduce((sum, c) => sum + c.seconds, 0),
  cases,
})

test('one row per model from its latest run, with a mark per case', () => {
  const table = comparisonTable([
    run('sonnet', '2026-12-10T10:00:00Z', [{ name: 'a', passed: false, costUsd: 1, seconds: 60 }]),
    run('sonnet', '2026-12-10T12:00:00Z', [{ name: 'a', passed: true, costUsd: 0.346, seconds: 50 }, { name: 'b', passed: false, costUsd: 0.2, seconds: 70 }]),
    run('deepseek', '2026-12-10T13:00:00Z', [{ name: 'a', passed: true, costUsd: 0.05, seconds: 200 }, { name: 'b', passed: true, costUsd: 0.04, seconds: 100 }]),
  ])
  const lines = table.split('\n')
  assert.equal(lines[0], '| Model | Passed | Cost (USD) | Minutes | a | b |')
  assert.equal(lines[2], '| sonnet | 1/2 | 0.55 | 2.0 | ✓ | ✗ |')
  assert.equal(lines[3], '| deepseek | 2/2 | 0.09 | 5.0 | ✓ | ✓ |')
})

test('a case a model did not run shows a dash', () => {
  const table = comparisonTable([
    run('opus', '2026-12-10T10:00:00Z', [{ name: 'a', passed: true, costUsd: 1, seconds: 30 }]),
    run('haiku', '2026-12-10T10:00:00Z', [{ name: 'b', passed: true, costUsd: 0.01, seconds: 30 }]),
  ])
  assert.match(table, /\| opus \| 1\/1 \| 1\.00 \| 0\.5 \| ✓ \| - \|/)
})
