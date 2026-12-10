#!/usr/bin/env node
// Builds the model comparison table from evals/results/*.json: one row per
// model (its latest run), pass count, cost, minutes and a mark per case.
//   node evals/compare.mjs [--out evals/results/comparison-<date>.md]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export function comparisonTable(runs) {
  const latest = new Map()
  for (const run of runs) {
    const seen = latest.get(run.model)
    if (!seen || run.at > seen.at) latest.set(run.model, run)
  }
  const models = [...latest.values()]
  const names = [...new Set(models.flatMap((run) => run.cases.map((c) => c.name)))].sort()
  const header = ['Model', 'Passed', 'Cost (USD)', 'Minutes', ...names]
  const rows = models.map((run) => {
    const marks = names.map((name) => {
      const found = run.cases.find((c) => c.name === name)
      return found ? (found.passed ? '✓' : '✗') : '-'
    })
    return [run.model, `${run.passed}/${run.total}`, run.costUsd.toFixed(2), (run.seconds / 60).toFixed(1), ...marks]
  })
  const line = (cells) => `| ${cells.join(' | ')} |`
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = fileURLToPath(new URL('./results', import.meta.url))
  const runs = readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')))
  const table = comparisonTable(runs)
  const outIndex = process.argv.indexOf('--out')
  if (outIndex > 0) writeFileSync(process.argv[outIndex + 1], `${table}\n`)
  console.log(table)
}
