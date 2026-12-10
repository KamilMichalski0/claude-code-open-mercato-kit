#!/bin/bash
# Applying migrations or initialising the database asks first (AGENTS.md: ask
# before applying them); greenfield and reinstall wipe data and are refused.
# Any runner or wrapper counts (yarn run, pnpm, npm run-script, exec, .bin,
# bash -c); commands that only print or search text do not.
. "$(dirname "$0")/lib.sh"
read_input
tool=$(field .tool_name) || exit 2
[ "$tool" = "Bash" ] || exit 0
cmd=$(field .tool_input.command) || exit 2

while IFS= read -r seg; do
  segment_words "$seg"
  [ "${#WORDS[@]}" -gt 0 ] || continue
  case "${WORDS[0]}" in
    echo | printf | grep | egrep | rg | cat | head | tail | less | more | sed | awk | jq | wc) continue ;;
  esac
  text=" $(printf '%s' "${WORDS[*]}" | tr '[:upper:]' '[:lower:]' | tr -d "\"'") "
  if [[ $text =~ db[:\ ]greenfield ]] || [[ $text =~ \ reinstall\  ]] || [[ $text =~ \ init\ .*--reinstall ]] || [[ $text =~ \ init\ -r\  ]]; then
    decide deny "This wipes the database (greenfield / reinstall); run it yourself outside Claude if you really mean it."
  fi
  if [[ $text =~ db[:\ ]migrate ]] || [[ $text =~ \ initialize\  ]] || [[ $text =~ mercato\ init ]]; then
    decide ask "This changes the database schema (migrations / init). Ask the owner first; check which DATABASE_URL this checkout points at."
  fi
done <<< "$(segments "$cmd")"
exit 0
