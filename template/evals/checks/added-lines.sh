#!/bin/bash
# Prints the lines the run added to one file (the whole file when it is new),
# so a check can grep only what the agent wrote. Usage: added-lines.sh <path>
path=$1
if git ls-files --error-unmatch "$path" > /dev/null 2>&1; then
  git diff -U0 HEAD -- "$path" | grep '^+' | grep -v '^+++' | cut -c2-
elif [ -f "$path" ]; then
  cat "$path"
fi
