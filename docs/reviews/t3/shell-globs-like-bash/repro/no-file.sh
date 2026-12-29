#!/bin/bash
set -eu
export SHELLOPTS
unset CLAUDE_ENV_FILE
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
.claude/hooks/session-shell.sh >"$dir/out" 2>"$dir/err" || {
  cat "$dir/err" >&2
  exit 1
}
test ! -s "$dir/out" && test ! -s "$dir/err"
