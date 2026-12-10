#!/bin/bash
# Runs a test the agent never saw: copies $EVALS/checks/<name>.test.ts.eval to
# <dest> inside the working copy, runs it with jest, removes it again.
# Usage: hidden-test.sh <name> <dest relative to the repository root>
src="$EVALS/checks/$1.test.ts.eval"
dest=$2
[ -f "$src" ] || { echo "no hidden test $src"; exit 2; }
mkdir -p "$(dirname "$dest")"
cp "$src" "$dest"
trap 'rm -f "$dest"' EXIT
corepack yarn jest --config jest.config.cjs --runTestsByPath "$dest" 2>&1 | tail -25
exit "${PIPESTATUS[0]}"
