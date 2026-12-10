#!/usr/bin/env node
// Installs the kit into an Open Mercato app (made with `npx create-mercato-app`).
//
//   node install.mjs <app-dir> [--force]
//
// Copies template/ into the app without overwriting files the app already
// changed (--force overwrites), merges .claude/settings.json (keeps the app's
// own hooks, adds the gates and the .env deny rules), lets git version
// .claude/ (framework om-* skills and local state stay ignored), adds the
// package.json scripts and a "Business rules" section to CLAUDE.md. Running it
// again changes nothing.
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const KIT = dirname(fileURLToPath(import.meta.url))
const TEMPLATE = join(KIT, 'template')
const GITIGNORE_LINES = ['.claude/skills/om-*', '.claude/.fix-mode', '.claude/worktrees/', '.claude/settings.local.json', 'evals/results/*.json']

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* walk(path)
    else yield path
  }
}

const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback)
function writeIfChanged(path, content) {
  if (existsSync(path) && readFileSync(path, 'utf8') === content) return false
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
  return true
}

function copyTemplate(app, force, report) {
  for (const source of walk(TEMPLATE)) {
    const rel = relative(TEMPLATE, source)
    const target = join(app, rel)
    if (existsSync(target)) {
      if (readFileSync(target).equals(readFileSync(source))) continue
      if (!force) {
        report.skipped.push(rel)
        continue
      }
    }
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(source, target)
    if (source.endsWith('.sh')) chmodSync(target, 0o755)
    report.copied.push(rel)
  }
}

function mergeSettings(app) {
  const path = join(app, '.claude', 'settings.json')
  const settings = readJson(path, {})
  const kit = readJson(join(KIT, 'kit', 'settings.json'), {})
  settings.permissions ??= {}
  settings.permissions.deny = [...new Set([...(settings.permissions.deny ?? []), ...kit.permissions.deny])]
  settings.hooks ??= {}
  for (const [event, entries] of Object.entries(kit.hooks)) {
    settings.hooks[event] ??= []
    for (const entry of entries) {
      const existing = settings.hooks[event].find((candidate) => candidate.matcher === entry.matcher)
      if (!existing) {
        settings.hooks[event].push(structuredClone(entry))
        continue
      }
      for (const hook of entry.hooks) {
        if (!existing.hooks.some((present) => present.command === hook.command)) existing.hooks.push(structuredClone(hook))
      }
    }
  }
  writeIfChanged(path, `${JSON.stringify(settings, null, 2)}\n`)
}

function fixGitignore(app) {
  const path = join(app, '.gitignore')
  const lines = existsSync(path) ? readFileSync(path, 'utf8').replace(/\n$/, '').split('\n') : []
  const kept = lines.filter((line) => !['.claude/', '/.claude/', '.claude', '/.claude'].includes(line.trim()))
  const missing = GITIGNORE_LINES.filter((line) => !kept.includes(line))
  if (missing.length > 0) kept.push('', '# Claude Code kit: version .claude/, keep framework skills and local state out', ...missing)
  writeIfChanged(path, `${kept.join('\n')}\n`)
}

function addScripts(app) {
  const path = join(app, 'package.json')
  if (!existsSync(path)) return
  const pkg = readJson(path, {})
  pkg.scripts ??= {}
  for (const [name, command] of Object.entries(readJson(join(KIT, 'kit', 'package-scripts.json'), {}))) pkg.scripts[name] ??= command
  writeIfChanged(path, `${JSON.stringify(pkg, null, 2)}\n`)
}

function addBusinessRules(app) {
  const path = join(app, 'CLAUDE.md')
  const current = existsSync(path) ? readFileSync(path, 'utf8') : '@AGENTS.md\n'
  if (current.includes('## Business rules')) return
  writeIfChanged(path, current.replace(/\n*$/, '\n') + readFileSync(join(KIT, 'kit', 'claude-section.md'), 'utf8'))
}

export function install(appDir, { force = false } = {}) {
  const app = resolve(appDir)
  const report = { copied: [], skipped: [] }
  copyTemplate(app, force, report)
  mergeSettings(app)
  fixGitignore(app)
  addScripts(app)
  addBusinessRules(app)
  return report
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const appDir = args.find((arg) => !arg.startsWith('--'))
  if (!appDir || !existsSync(join(appDir, 'package.json'))) {
    console.error('Usage: node install.mjs <path to an Open Mercato app> [--force]')
    process.exit(2)
  }
  const report = install(appDir, { force: args.includes('--force') })
  console.log(`Copied ${report.copied.length} file(s).`)
  if (report.skipped.length > 0) console.log(`Kept your version of ${report.skipped.length} file(s) (use --force to overwrite):\n  ${report.skipped.join('\n  ')}`)
  console.log('Merged .claude/settings.json, .gitignore, package.json scripts and CLAUDE.md. Next: README.md, "After installing".')
}
