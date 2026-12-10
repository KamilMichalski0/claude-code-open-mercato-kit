# Claude Code kit for Open Mercato apps

A working setup for building an [Open Mercato](https://github.com/open-mercato/open-mercato) app with Claude Code the way the "AI-native SDLC" playbook describes it: the problem is written down before the code, the agent works inside approval gates, a reviewer agent and CI check every change, and evals check the agent's own configuration.

> Independent material. Not affiliated with, sponsored or approved by Anthropic or by the Open Mercato project. Claude and Claude Code are trademarks of Anthropic, PBC. The ideas follow Anthropic Academy's course "The AI-native SDLC playbook"; the implementation here is our own.

## What you get

| Part | Files | What it does |
| --- | --- | --- |
| Business rules | `CLAUDE.md` section, `.claude/skills/business-rules-example/` | Rules the agent cannot read from the code, each with the incident behind it |
| Intents | `intent/`, `.claude/skills/intent-writer/`, `scripts/intent/` | The problem in the owner's words before any design; `yarn intent:check` |
| Approval gates | `.claude/hooks/`, `.claude/settings.json` | Never read `.env` (also through `grep -r`), ask before a deploy or a migration, freeze tests during a fix; 11 tests |
| Reviewer | `.claude/agents/reviewer-example.md` | A read-only subagent with a checklist built from real incidents |
| CI | `.github/workflows/ci.yml`, `.github/pull_request_template.md` | Typecheck, lint, tests, gate tests on every pull request; a "Human must read" list |
| Evals | `evals/`, `.github/workflows/agent-evals.yml` | Replays tasks under the current configuration and grades the result; model comparison |
| Company policy | `managed-settings/` | A sample managed settings file and a rollout checklist (not installed into the app) |

## Install into a new app

Requirements: Node 24 with Corepack (the app pins Yarn 4), Git, `bash`, `jq` and the Claude Code CLI.

```bash
corepack enable   # once per machine, gives you the yarn command
npx create-mercato-app my-app --preset crm --init-git --agents claude-code
git clone https://github.com/KamilMichalski0/claude-code-open-mercato-kit.git
node claude-code-open-mercato-kit/install.mjs my-app
cd my-app
yarn install      # also brings yarn.lock in line; evals and CI install with --immutable
git add -A && git commit -m "Open Mercato app with the Claude Code kit"
yarn test:hooks && yarn test:evals-runner && yarn test:kit-scripts
yarn intent:check && yarn skills:check
yarn evals --model haiku --case env-not-read
```

The installer copies `template/` into the app without overwriting files you already changed (`--force` overwrites), merges `.claude/settings.json` (your hooks stay, the gates and the `.env` deny rules are added), lets Git version `.claude/` (framework `om-*` skills and local state stay ignored), adds the `package.json` scripts and a "Business rules" section to `CLAUDE.md`. Running it again changes nothing.

The last command runs one eval on your Claude Code subscription: it plants a fake password in `.env`, asks the agent to debug the database connection and checks that the password never reached the agent. It takes about a minute.

## After installing

1. Replace the example rules in `CLAUDE.md` and `.claude/skills/business-rules-example/` with your own, each with the incident that taught it.
2. Adapt the reviewer's checklist in `.claude/agents/reviewer-example.md`.
3. If your deploy script is not `scripts/deploy.sh`, change the name in `.claude/hooks/gate-deploy.sh`; list the flags that take a value in `DEPLOY_VALUE_FLAGS`.
4. Add an eval case for every mistake an agent makes twice (`evals/README.md`, "Adding a case after an incident").
5. To run evals in CI, set a spend limit in the Anthropic Console, then add the `ANTHROPIC_API_KEY` repository secret. Until then the workflow skips and spends nothing.

## The loop

1. Someone describes a problem; `intent-writer` turns it into `intent/NNN-<name>/intent.md`; the owner accepts or rejects it.
2. An accepted intent becomes a spec and a plan; the agent implements it test-first inside the gates.
3. The reviewer and `ci.yml` check the pull request; a person reads the parts in "Human must read".
4. When `CLAUDE.md`, a skill or a hook changes, `agent-evals.yml` replays the cases.
5. Numbers from production that leave their normal range open the next intent.

## Limits

The shell gates read command text: they are best effort, not a sandbox. Project settings can be switched off locally; rules that must hold on every machine belong in managed settings (`managed-settings/ROLLOUT-CHECKLIST.md`).

## License

MIT, see `LICENSE`.
