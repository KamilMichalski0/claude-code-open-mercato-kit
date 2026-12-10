#!/bin/bash
# While .claude/.fix-mode exists, tests are frozen: a bug is fixed by making the
# code pass the test written first. Covers the edit tools (file_path or
# notebook_path) and shell commands that write to test files or remove the marker.
. "$(dirname "$0")/lib.sh"
read_input
tool=$(field .tool_name) || exit 2
project=${CLAUDE_PROJECT_DIR:-$(field .cwd)}
[ -f "$project/.claude/.fix-mode" ] || exit 0
reason="Tests are frozen during a fix (.claude/.fix-mode exists). Make the code pass the existing test; delete .claude/.fix-mode only with the owner's OK."

is_test_path() {
  case "$1" in */__tests__/* | __tests__/* | *.test.* | *.spec.*) return 0 ;; esac
  return 1
}

case "$tool" in
  Edit | Write | MultiEdit | NotebookEdit)
    file=$(printf '%s' "$INPUT" | "$JQ" -r '.tool_input.file_path // .tool_input.notebook_path // empty' 2>/dev/null) || exit 2
    is_test_path "$file" && decide deny "$reason"
    ;;
  Bash)
    cmd=$(field .tool_input.command) || exit 2
    case "$cmd" in *.fix-mode*) decide deny "$reason" ;; esac
    writes=false
    if printf '%s' "$cmd" | grep -Eq '(^|[^0-9&])>|(^|[[:space:]])(tee|rm|mv|cp|truncate|dd)[[:space:]]|sed[[:space:]]+(-[a-z]*i|--in-place)|perl[[:space:]]+-[a-z]*i'; then
      writes=true
    fi
    if $writes; then
      set -f
      for word in $(printf '%s' "$cmd" | tr -d "\"'" | tr ';&|>' '    '); do
        is_test_path "$word" && decide deny "$reason"
      done
    fi
    ;;
esac
exit 0
