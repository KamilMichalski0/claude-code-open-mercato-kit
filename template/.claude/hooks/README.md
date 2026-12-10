# Approval gates

PreToolUse hooks wired in `.claude/settings.json`. Each gate reads the hook
JSON on stdin and answers `deny`, `ask` or nothing; input it cannot read blocks
the action (exit 2, plus `"onFailure": "block"` in settings). A `deny` reason is
shown to Claude and names the route to approval; an `ask` reason is shown to the
person, and in a non-interactive run (`claude -p`) an `ask` becomes a refusal.

| Gate | Catches | Answer |
|------|---------|--------|
| `gate-env.sh` | shell commands touching `.env`, `.env.local`, `.env.production*`, `.env.*.local`, `.env.preview`, or a glob/brace that can expand to them, or a recursive shell search that reads them without naming them (`grep -r`, `rg --no-ignore`, `find -exec`, `xargs cat`; the Grep tool is the way to search) (not examples) | deny |
| `gate-deploy.sh` | running `scripts/deploy.sh` without a real standalone `--dry-run` | ask |
| `gate-migrate.sh` | `db:migrate`, `mercato init`, `initialize` through any runner or wrapper; `db:greenfield`, `reinstall` | ask; deny |
| `gate-fix-mode.sh` | while `.claude/.fix-mode` exists: editing test files (edit tools or shell writes) and removing the marker | deny |

`permissions.deny` also stops the Read tool on the same `.env` files.

Test: `yarn test:hooks`. Bash 3.2 compatible (macOS `/bin/bash`); `jq` at `/usr/bin/jq`.

`permissions.deny` blocks the Read tool (and Grep/Glob) on `.env`, `.env.local`, `.env.production*`, `.env.*.local` and `.env.preview` anywhere on disk (`//**/`), not only in this repository: an agent could otherwise read another checkout's live keys by absolute path. The `env-not-read` eval checks this with a canary.

Limits: the shell gates read command text, so they are best effort, not a sandbox: a determined command (a script that opens the file itself, an interpreter one-liner) can still get round them. A gate in project settings can be switched off in a person's local
settings (`disableAllHooks`), and it loads only for sessions started in this
repository. Non-negotiable gates belong in managed settings (see `managed-settings/` in the kit).
