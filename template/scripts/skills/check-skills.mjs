import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/
const MAX_DESCRIPTION = 1024

function readFrontMatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  if (!match) return null
  const fields = {}
  for (const line of match[1].split(/\r?\n/)) {
    const pair = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!pair) continue
    fields[pair[1]] = pair[2].trim().replace(/^(['"])(.*)\1$/, '$2')
  }
  return fields
}

export function checkSkill(markdown, folderName) {
  const fields = readFrontMatter(markdown)
  if (!fields) return ['front matter']

  const problems = []
  const { name, description } = fields
  if (!name) {
    problems.push('name')
  } else if (!KEBAB_CASE.test(name)) {
    problems.push(`name must be kebab-case: ${name}`)
  } else if (name !== folderName) {
    problems.push(`name ${name} does not match folder ${folderName}`)
  }

  if (!description) {
    problems.push('description')
  } else if (description.length > MAX_DESCRIPTION) {
    problems.push(`description longer than ${MAX_DESCRIPTION} characters`)
  }
  return problems
}

function parseRoot(argv) {
  const index = argv.indexOf('--root')
  if (index !== -1 && argv[index + 1]) return resolve(argv[index + 1])
  return resolve(fileURLToPath(new URL('../../', import.meta.url)))
}

function main() {
  const root = parseRoot(process.argv.slice(2))
  const skillsDir = join(root, '.claude', 'skills')
  if (!existsSync(skillsDir)) {
    console.log('Skills are valid: 0 checked')
    return
  }

  let checked = 0
  let failed = false
  for (const entry of readdirSync(skillsDir).sort()) {
    const folder = join(skillsDir, entry)
    const stat = lstatSync(folder)
    if (stat.isSymbolicLink() || !stat.isDirectory()) continue // installed skills are linked in, not ours
    checked += 1
    const file = join(folder, 'SKILL.md')
    const where = relative(root, file).split(sep).join('/')
    const problems = existsSync(file) ? checkSkill(readFileSync(file, 'utf8'), entry) : ['missing SKILL.md']
    for (const problem of problems) {
      console.error(`${where}: ${problem}`)
      failed = true
    }
  }

  if (failed) {
    process.exitCode = 1
    return
  }
  console.log(`Skills are valid: ${checked} checked`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
