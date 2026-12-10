## Why

<!-- Link the intent, spec and plan this PR implements, e.g. intent/001-silent-deals, .ai/specs/..., docs/superpowers/plans/... -->

## What changed

<!-- Short list, in the words of the spec. -->

## How it was verified

<!-- Commands and their result (gate, tests, live checks on the demo tenant). -->

## Human must read

Agents review the rest; a person reads these parts of the diff:

- [ ] Migrations (new tables, dropped columns, data changes)
- [ ] Auth, tenant and organization scope, ACL features
- [ ] `scripts/deploy.sh`, `.github/workflows/`
- [ ] `.claude/hooks/`, `.claude/settings.json`, `CLAUDE.md`, `AGENTS.md`
- [ ] Nothing above changed in this PR
