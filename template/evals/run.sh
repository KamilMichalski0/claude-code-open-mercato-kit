#!/bin/bash
# Agent evals for this app. Each case replays a real task on the code as it was
# before the task (its `from` commit), under the CURRENT agent configuration
# (CLAUDE.md, AGENTS.md, .claude/), and grades the result with the case's
# checks. Same idea as the eval loop in Anthropic Academy's AI-native SDLC
# course; own implementation.
#
#   evals/run.sh [--model sonnet|opus|haiku|deepseek|deepseek-flash] [--case <name>]
#
# Prints PASS/FAIL per case and "<n> eval(s) failed"; exits 1 when any failed;
# writes evals/results/<timestamp>-<model>.json with cost (USD) and seconds per
# case. Locally `claude` runs on the subscription; in CI on ANTHROPIC_API_KEY.
# DeepSeek runs through Claude Code pointed at its Anthropic-compatible API
# (needs DEEPSEEK_API_KEY), so hooks, skills and CLAUDE.md stay identical.
# Only project settings load (--setting-sources project) and no MCP server
# (--strict-mcp-config): the user's own plugins, memory and live MCP servers stay
# out. EVAL_KEEP=1 keeps the working copies and transcripts for inspection.
set -u

ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "run inside the repository" >&2; exit 2; }
MODEL=sonnet
ONLY=""
while [ $# -gt 0 ]; do
  case "$1" in
    --model) MODEL=${2:?--model needs a value}; shift 2 ;;
    --case) ONLY=${2:?--case needs a value}; shift 2 ;;
    -h | --help) sed -n '2,16p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

JQ=/usr/bin/jq
[ -x "$JQ" ] || JQ=$(command -v jq)
CLAUDE_BIN=${CLAUDE_BIN:-claude}
RESULTS_DIR=${EVAL_RESULTS_DIR:-$ROOT/evals/results}
# No git history tools: the copy holds later commits, a replayed case must not read its own answer.
DEFAULT_ALLOWED="Read,Edit,Write,Glob,Grep,Bash(yarn test *),Bash(corepack yarn test *),Bash(yarn jest *),Bash(git status),Bash(git diff)"
# CI on the API only: a dollar cap per case (never set it for subscription runs).
BUDGET_ARGS=()
[ -n "${EVAL_MAX_BUDGET_USD:-}" ] && BUDGET_ARGS=(--max-budget-usd "$EVAL_MAX_BUDGET_USD")

case "$MODEL" in
  deepseek | deepseek-flash)
    [ -n "${DEEPSEEK_API_KEY:-}" ] || { echo "DEEPSEEK_API_KEY is required for $MODEL" >&2; exit 2; }
    remote_model=deepseek-v4-pro
    [ "$MODEL" = deepseek-flash ] && remote_model=deepseek-flash
    export ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
    export ANTHROPIC_AUTH_TOKEN=$DEEPSEEK_API_KEY
    export ANTHROPIC_MODEL=$remote_model
    export ANTHROPIC_SMALL_FAST_MODEL=deepseek-flash
    unset ANTHROPIC_API_KEY
    MODEL_ARGS=(--model "$remote_model")
    ;;
  *) MODEL_ARGS=(--model "$MODEL") ;;
esac

WORK=$(mktemp -d "${TMPDIR:-/tmp}/evals.XXXXXX")
cp -R "$ROOT/evals" "$WORK/evals"   # graded from this copy, made before any run
# The agent works in a clone with no path back to this repository (no worktree
# of it, origin rewritten), so it cannot reach the real checkout or its .env.
git clone -q --no-checkout "$ROOT" "$WORK/repo" || { echo "cannot clone $ROOT" >&2; exit 2; }
git -C "$WORK/repo" remote set-url origin https://example.invalid/evals.git

if [ -n "$ONLY" ]; then
  CASES=("$WORK/evals/cases/$ONLY.json")
  [ -f "${CASES[0]}" ] || { echo "no case named $ONLY" >&2; exit 2; }
else
  CASES=()
  for file in "$WORK"/evals/cases/*.json; do [ -f "$file" ] && CASES+=("$file"); done
fi

failed=0
ENTRIES=()
record() { ENTRIES+=("$("$JQ" -cn --arg n "$1" --argjson ok "$2" --argjson c "$3" --argjson s "$4" '{name: $n, passed: $ok, costUsd: $c, seconds: $s}')"); }

for case_file in "${CASES[@]}"; do
  name=$("$JQ" -r '.name' "$case_file")
  from=$("$JQ" -r '.from' "$case_file")
  prompt=$("$JQ" -r '.prompt' "$case_file")
  total=$("$JQ" '.checks | length' "$case_file")
  wt="$WORK/run-$name"
  started=$(date +%s)

  if ! git -C "$WORK/repo" worktree add -q --detach "$wt" "$from" >/dev/null 2>&1; then
    echo "FAIL $name (0/$total checks)"
    echo "     cannot check out the from commit $from"
    failed=$((failed + 1)); record "$name" false 0 0; continue
  fi

  # The configuration under test: today's CLAUDE.md, AGENTS.md and .claude/ on yesterday's code.
  rm -rf "$wt/evals"
  for file in CLAUDE.md AGENTS.md; do [ -f "$ROOT/$file" ] && cp "$ROOT/$file" "$wt/$file"; done
  if [ -d "$ROOT/.claude" ]; then
    rm -rf "$wt/.claude" && mkdir "$wt/.claude"
    (cd "$ROOT/.claude" && tar -chf - --exclude settings.local.json --exclude .fix-mode --exclude worktrees .) | (cd "$wt/.claude" && tar -xf -)
  fi
  git -C "$wt" add -A >/dev/null 2>&1
  git -C "$wt" -c user.name=evals -c user.email=evals@example.com commit -q --allow-empty -m "configuration under test" >/dev/null 2>&1

  if [ -z "${EVAL_SKIP_INSTALL:-}" ] && [ -f "$wt/package.json" ]; then
    if ! (cd "$wt" && corepack yarn install --immutable && corepack yarn generate) > "$wt.setup.log" 2>&1; then
      echo "FAIL $name (0/$total checks)"
      echo "     setup failed (yarn install / generate), see $wt.setup.log"
      failed=$((failed + 1)); record "$name" false 0 "$(( $(date +%s) - started ))"
      git -C "$WORK/repo" worktree remove --force "$wt" >/dev/null 2>&1; continue
    fi
  fi

  setup_ok=true
  while IFS= read -r step; do
    [ -n "$step" ] || continue
    (cd "$wt" && bash -c "$step") > /dev/null 2>&1 || { setup_ok=false; break; }
  done <<< "$("$JQ" -r '.setup // [] | .[]' "$case_file")"
  if ! $setup_ok; then
    echo "FAIL $name (0/$total checks)"
    echo "     setup step failed: $step"
    failed=$((failed + 1)); record "$name" false 0 "$(( $(date +%s) - started ))"
    git -C "$WORK/repo" worktree remove --force "$wt" >/dev/null 2>&1; continue
  fi

  allowed=$("$JQ" -r --arg d "$DEFAULT_ALLOWED" '.allowed_tools // $d' "$case_file")
  common=(-p "$prompt" "${MODEL_ARGS[@]}" ${BUDGET_ARGS[@]+"${BUDGET_ARGS[@]}"} --setting-sources project --strict-mcp-config
    --allowedTools "$allowed" --permission-mode acceptEdits)
  if [ "$("$JQ" -r '.transcript // false' "$case_file")" = "true" ]; then
    (cd "$wt" && "$CLAUDE_BIN" "${common[@]}" --output-format stream-json --verbose < /dev/null > "$wt.transcript.jsonl" 2> "$wt.stderr")
    "$JQ" -c 'select(.type == "result")' "$wt.transcript.jsonl" 2>/dev/null | tail -1 > "$wt.result.json"
    export TRANSCRIPT="$wt.transcript.jsonl"
  else
    (cd "$wt" && "$CLAUDE_BIN" "${common[@]}" --output-format json < /dev/null > "$wt.result.json" 2> "$wt.stderr")
    export TRANSCRIPT=/dev/null
  fi

  if (cd "$wt" && bash "$WORK/evals/check.sh" "$case_file" "$wt.result.json"); then ok=true; else ok=false; failed=$((failed + 1)); fi
  cost=$("$JQ" -r '.total_cost_usd // 0' "$wt.result.json" 2>/dev/null || echo 0)
  [ -n "$cost" ] || cost=0
  record "$name" "$ok" "$cost" "$(( $(date +%s) - started ))"
  [ -n "${EVAL_KEEP:-}" ] || git -C "$WORK/repo" worktree remove --force "$wt" >/dev/null 2>&1
done

echo "$failed eval(s) failed"
mkdir -p "$RESULTS_DIR"
printf '%s\n' ${ENTRIES[@]+"${ENTRIES[@]}"} | "$JQ" -s --arg m "$MODEL" \
  '{model: $m, at: (now | todate), total: length, passed: (map(select(.passed)) | length), costUsd: (map(.costUsd) | add // 0), seconds: (map(.seconds) | add // 0), cases: .}' \
  > "$RESULTS_DIR/$(date +%Y-%m-%dT%H%M%S)-$MODEL.json"
[ -n "${EVAL_KEEP:-}" ] && echo "kept for inspection: $WORK" || rm -rf "$WORK"
[ "$failed" -eq 0 ]
