#!/bin/bash
# A production deploy (scripts/deploy.sh; change the name below if yours
# differs) asks the person first. Only a real standalone --dry-run
# passes: not one consumed as the value of a flag listed in DEPLOY_VALUE_FLAGS
# (flags of your deploy script that take a value), not one after #.
. "$(dirname "$0")/lib.sh"
read_input
tool=$(field .tool_name) || exit 2
[ "$tool" = "Bash" ] || exit 0
cmd=$(field .tool_input.command) || exit 2
VALUE_FLAGS=${DEPLOY_VALUE_FLAGS:-"--env --target"}

while IFS= read -r seg; do
  segment_words "$seg"
  [ "${#WORDS[@]}" -gt 0 ] || continue
  exe=${WORDS[0]}
  start=1
  target=""
  case "$exe" in
    *deploy.sh) target=$exe ;;
    bash | sh | zsh) case "${WORDS[1]}" in *deploy.sh) target=${WORDS[1]}; start=2 ;; esac ;;
  esac
  [ -n "$target" ] || continue
  dry=false
  takes_value=false
  for word in "${WORDS[@]:$start}"; do
    case "$word" in \#*) break ;; esac
    if $takes_value; then takes_value=false; continue; fi
    case "$word" in
      --dry-run) dry=true ;;
      *) case " $VALUE_FLAGS " in *" $word "*) takes_value=true ;; esac ;;
    esac
  done
  $dry && continue
  decide ask "This runs a production deploy ($target). Approve only if you want to deploy now."
done <<< "$(segments "$cmd")"
exit 0
