import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REQUIRED_HEADINGS = [
  '## Problem',
  '## Proposed outcome',
  '## Affected users and systems',
  '## Constraints',
  '## Open questions',
]

const TITLE_PATTERN = /^# Intent: .+/
const STATUS_PATTERN = /^Author:.*\bStatus: (?:draft|accepted|rejected)(?:\.|$)/

export function checkIntent(markdown) {
  const lines = markdown.split(/\r?\n/)
  const problems = []

  const firstNonEmpty = lines.find((line) => line.trim().length > 0)
  if (!firstNonEmpty || !TITLE_PATTERN.test(firstNonEmpty.trimEnd())) {
    problems.push('# Intent: <name> title line')
  }

  const hasValidStatus = lines.some((line) => STATUS_PATTERN.test(line.trimEnd()))
  if (!hasValidStatus) {
    problems.push('Author: ... Status: draft|accepted|rejected line')
  }

  const lineSet = new Set(lines)
  for (const heading of REQUIRED_HEADINGS) {
    if (!lineSet.has(heading)) {
      problems.push(heading)
    }
  }

  return problems
}

function parseArgs(argv) {
  let root = resolve(fileURLToPath(new URL('../../', import.meta.url)))

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--root') {
      const next = argv[i + 1]
      if (!next) {
        throw new Error('Missing value for --root')
      }
      root = resolve(next)
      i += 1
    } else if (arg.startsWith('--root=')) {
      const value = arg.slice('--root='.length)
      if (!value) {
        throw new Error('Missing value for --root')
      }
      root = resolve(value)
    }
  }

  return { root }
}

function findIntentFiles(root) {
  const intentDir = join(root, 'intent')
  if (!existsSync(intentDir) || !statSync(intentDir).isDirectory()) {
    return []
  }

  const entries = readdirSync(intentDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))

  const files = []
  for (const entry of entries) {
    const intentFile = join(intentDir, entry.name, 'intent.md')
    if (existsSync(intentFile) && statSync(intentFile).isFile()) {
      files.push(intentFile)
    }
  }

  return files
}

function main() {
  let root
  try {
    root = parseArgs(process.argv.slice(2)).root
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
    return
  }

  const files = findIntentFiles(root)
  let hasProblems = false

  for (const file of files) {
    const content = readFileSync(file, 'utf8')
    const problems = checkIntent(content)
    if (problems.length > 0) {
      hasProblems = true
      const relPath = relative(root, file).split(sep).join('/')
      for (const problem of problems) {
        console.error(`${relPath}: ${problem}`)
      }
    }
  }

  if (hasProblems) {
    process.exitCode = 1
    return
  }

  console.log(`Intents are valid: ${files.length} checked`)
  process.exitCode = 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
