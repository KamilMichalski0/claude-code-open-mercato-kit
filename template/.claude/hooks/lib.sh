# Shared helpers of the approval gates (PreToolUse hooks). Bash 3.2 compatible:
# Claude Code runs the gates directly through their #!/bin/bash line on macOS.
# A gate prints one decision (allow/ask/deny) or nothing (no opinion); any
# input it cannot read blocks the action (exit 2), never allows it.

JQ=/usr/bin/jq
[ -x "$JQ" ] || JQ=$(command -v jq)

fail() {
  echo "Approval gate: could not read the hook input ($1), so the action is blocked." >&2
  exit 2
}

read_input() {
  INPUT=$(cat)
  [ -n "$INPUT" ] || fail "empty input"
  printf '%s' "$INPUT" | "$JQ" -e 'type == "object"' >/dev/null 2>&1 || fail "not a JSON object"
}

field() {
  printf "%s" "$INPUT" | "$JQ" -r "$1 // empty" 2>/dev/null || fail "jq"
}

decide() {
  "$JQ" -n --arg d "$1" --arg r "$2" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: $d, permissionDecisionReason: $r}}' || fail "jq"
  exit 0
}

# One command per line: splits on && || ; and |
segments() {
  printf '%s\n' "$1" | awk '{ gsub(/&&|\|\||;|\|/, "\n"); print }'
}

# Words of one segment without leading VAR=value assignments, in WORDS.
segment_words() {
  set -f
  read -r -a WORDS <<< "$1"
  set +f
  while [ "${#WORDS[@]}" -gt 0 ] && [[ ${WORDS[0]} =~ ^[A-Za-z_][A-Za-z0-9_]*= ]]; do
    WORDS=("${WORDS[@]:1}")
  done
}
