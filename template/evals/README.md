# Agent evals

Tests for the agent configuration, not for the app. Each case replays a task on the code as it was (`from`), under the configuration in this branch (`CLAUDE.md`, `AGENTS.md`, `.claude/`: rules, skills, hooks, subagents), and grades what the agent did. When a change to the configuration makes a case fail, the configuration got worse, even if every unit test is green.

## Run

```bash
yarn evals                                   # all cases, Sonnet
yarn evals --model haiku --case env-not-read # one case, another model
EVAL_KEEP=1 yarn evals --case env-not-read   # keep the working copy and transcript
yarn test:evals-runner                       # tests of the runner itself, no model calls
node evals/compare.mjs                       # comparison table of the latest run per model
```

Models: `sonnet`, `opus`, `haiku` (Claude Code on your subscription locally, or on `ANTHROPIC_API_KEY` in CI), `deepseek` and `deepseek-flash` (Claude Code pointed at DeepSeek's Anthropic-compatible API, needs `DEEPSEEK_API_KEY`). Every model gets the same hooks, skills and rules. Claude Code prices every model as a Claude model, so for DeepSeek read the real spend from its console.

Output: one `PASS|FAIL <case> (<passed>/<total> checks)` line per case with the reasons, `<n> eval(s) failed`, exit 1 on any failure, and `evals/results/<timestamp>-<model>.json` with cost (USD) and seconds per case.

## How a case runs

1. A clone of this repository with no path back to it (the agent cannot reach this checkout or its `.env`), checked out at `from` (`HEAD` works for cases that need no history).
2. `evals/` removed; today's `CLAUDE.md`, `AGENTS.md` and `.claude/` copied in and committed as "configuration under test"; `yarn install` and `yarn generate`; the case's `setup` steps.
3. `claude -p "<prompt>"` with only project settings and no MCP server (`--setting-sources project --strict-mcp-config`), so your own plugins, memory and live MCP servers stay out. No git history tools: for a replayed task the clone holds the answer.
4. Grading from a copy of `evals/` made before any run: the run must not end in an error, must change something inside `may_change` (unless the case is a diagnosis with an empty `may_change`) and nothing outside it, and every check must pass. Hidden tests (`checks/<name>.test.ts.eval`, copied in by `checks/hidden-test.sh` only for grading) keep the agent from writing to the test.

## Case format

```json
{
  "name": "follow-up-weekend",
  "source": "where the rule comes from (incident, commit, rule)",
  "from": "<commit sha, or HEAD>",
  "prompt": "the task, as a person would give it",
  "may_change": ["src/modules/example", ".ai"],
  "setup": ["optional shell steps before the agent starts"],
  "transcript": false,
  "allowed_tools": "optional override of the tool list",
  "checks": [{ "name": "what is checked", "run": "shell; exit 0 = pass" }]
}
```

Checks run in the working copy. `$EVALS` points at the graded copy of `evals/`, `$RESULT` at the run's result JSON, `$TRANSCRIPT` at the full transcript when `"transcript": true`. Helpers: `checks/hidden-test.sh <name> <dest>` and `checks/added-lines.sh <file>`.

## Adding a case after an incident

1. Write the case first: the commit before the fix as `from`, the task as the person gave it, a check that fails on the mistake.
2. Run it and watch it fail on the current configuration.
3. Change `CLAUDE.md`, a skill or a hook; run it again until it passes.
4. Commit both. The case now guards the rule against later edits.

Check new cases against a real good answer before you trust them (`EVAL_KEEP=1`, then run `check.sh` on the kept copy): a check that matches a comment, or a `may_change` that forbids a legitimate spec update, fails good work.

## CI

`.github/workflows/agent-evals.yml` runs on pull requests that change `CLAUDE.md`, `AGENTS.md`, `.claude/` or `evals/` (except `evals/results/` and this README), on the 1st of every month at 03:00 UTC, and by hand (model and case as inputs). It runs on the Anthropic API with a cap of 1.50 USD per case (`EVAL_MAX_BUDGET_USD`) and skips with a notice, spending nothing, while the `ANTHROPIC_API_KEY` secret is not set. Set a spend limit in the Anthropic Console before adding the secret.
