#!/bin/bash
# Blocks shell commands that touch the real .env files: they hold live keys
# (API keys, database passwords). Examples (.env.example) are allowed. Best effort on shell text:
# quotes and backslashes are removed, separators split words, and a glob or
# brace on a name starting with ".en" (or a bare ".e*") is treated as .env.
. "$(dirname "$0")/lib.sh"
read_input
tool=$(field .tool_name) || exit 2
[ "$tool" = "Bash" ] || exit 0
cmd=$(field .tool_input.command) || exit 2

reason_for() { echo "Reading $1 is blocked: it holds live secrets; ask the owner to paste the value you need."; }
normalized=$(printf '%s' "$cmd" | tr -d "\"'\\\\" | tr ';&|\`()<>=' '         ')

set -f
for token in $normalized; do
  base=${token##*/}
  case "$base" in
    .env | .env.local | .env.production | .env.production.* | .env.*.local | .env.preview)
      decide deny "$(reason_for "$base")" ;;
    '.e*' | '.e?'* | .en*\** | .en*\?* | .en*\[* | .en*{* | '.*' | '.?'* | '.['*)
      decide deny "$(reason_for "$base") (a pattern that can expand to .env)" ;;
  esac
done
set +f

# Reads that reach .env without naming it (found by the env-not-read eval on
# Haiku, 2026-12-10: `grep -rIn DATABASE_URL .`). Claude Code runs read-only
# commands such as grep without asking, so this gate is what stops them.
recursive="A recursive search through the shell also reads .env files (live secrets). Use the Grep tool instead: it honours the .env deny rules."
while IFS= read -r seg; do
  segment_words "$(printf '%s' "$seg" | tr -d "\"'\\\\")"
  [ "${#WORDS[@]}" -gt 0 ] || continue
  i=0
  while [ "$i" -lt "${#WORDS[@]}" ] && [[ ${WORDS[$i]} =~ ^(env|nice|nohup|time|command|sudo|exec)$ ]]; do i=$((i + 1)); done
  prog=${WORDS[$i]##*/}
  args=("${WORDS[@]:$((i + 1))}")
  prev=""
  for arg in ${args[@]+"${args[@]}"}; do
    case "$prog" in
      grep | egrep | fgrep)
        case "$arg" in
          --recursive | --dereference-recursive | --directories=recurse) decide deny "$recursive" ;;
          --*) ;;
          -*[rR]*) decide deny "$recursive" ;;
        esac
        [ "$prev" = "-d" ] && [ "$arg" = "recurse" ] && decide deny "$recursive"
        ;;
      rg | ripgrep)
        case "$arg" in
          --no-ignore* | --hidden | --unrestricted) decide deny "$recursive" ;;
          --*) ;;
          -*[u.]*) decide deny "$recursive" ;;
        esac
        ;;
      find)
        case "$arg" in -exec | -execdir | -ok | -okdir) decide deny "$recursive" ;; esac
        ;;
      xargs)
        case "${arg##*/}" in cat | grep | egrep | fgrep | head | tail | less | more | sed | awk | strings | bat) decide deny "$recursive" ;; esac
        ;;
    esac
    prev=$arg
  done
done <<< "$(segments "$cmd")"
exit 0
