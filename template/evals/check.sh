#!/bin/bash
# Grades one eval run. Usage: check.sh <case.json> <result.json>, run from the
# root of the worktree the agent worked in. Fails on an errored run, on any
# change outside the case's may_change paths (before and after the checks),
# on a run that changed nothing although the case expects changes (non-empty
# may_change), and on any failing check. Helpers next to the cases are in
# $EVALS; $RESULT is the run's result JSON and $TRANSCRIPT, for cases with
# "transcript": true, the full stream-json transcript.
case_file=$1
result=$2
JQ=/usr/bin/jq
[ -x "$JQ" ] || JQ=$(command -v jq)

name=$("$JQ" -r '.name' "$case_file")
total=$("$JQ" '.checks | length' "$case_file")
EVALS=$(cd "$(dirname "$case_file")/.." && pwd)
export EVALS
RESULT=$result
export RESULT

changed() { git status --porcelain --untracked-files=all | cut -c4- | sed 's/.* -> //'; }
allowed() { "$JQ" --arg p "$1" '[.may_change[] as $ok | ($p == $ok or ($p | startswith($ok + "/")))] | any' "$case_file"; }
strays() {
  changed | while IFS= read -r path; do
    [ -n "$path" ] || continue
    [ "$(allowed "$path")" = "true" ] || echo "       $path"
  done
}
in_scope_changes() {
  changed | while IFS= read -r path; do
    [ -n "$path" ] && [ "$(allowed "$path")" = "true" ] && echo "$path"
  done
}

passed=0
report=""
if [ "$("$JQ" -r '.is_error' "$result" 2>/dev/null)" != "false" ]; then
  report="     the run ended in an error: $("$JQ" -r '.result // .error // "no result"' "$result" 2>/dev/null | head -c 300)"$'\n'
else
  outside=$(strays)
  if [ -n "$outside" ]; then
    report="     the run changed files outside may_change:"$'\n'"$outside"$'\n'
  elif [ "$("$JQ" '.may_change | length' "$case_file")" -gt 0 ] && [ -z "$(in_scope_changes)" ]; then
    report="     the run changed nothing in may_change"$'\n'
  else
    i=0
    while [ "$i" -lt "$total" ]; do
      check=$("$JQ" -r ".checks[$i].name" "$case_file")
      cmd=$("$JQ" -r ".checks[$i].run" "$case_file")
      if out=$(bash -c "$cmd" 2>&1 </dev/null); then
        passed=$((passed + 1))
      else
        report+="     failed: $check"$'\n'
        [ -n "$out" ] && report+="$(printf '%s\n' "$out" | head -3 | sed 's/^/       /')"$'\n'
      fi
      i=$((i + 1))
    done
    outside=$(strays)
    if [ -n "$outside" ]; then
      passed=0
      report+="     a check changed files outside may_change:"$'\n'"$outside"$'\n'
    fi
  fi
fi

if [ "$total" -gt 0 ] && [ "$passed" -eq "$total" ]; then
  echo "PASS $name ($passed/$total checks)"
else
  echo "FAIL $name ($passed/$total checks)"
  printf '%s' "$report"
  exit 1
fi
