#!/bin/sh
set -eu
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
file="$dir/session"
printf 'export FROM_HOOK=kept\n' >"$file"
run_bash() {
  /bin/zsh -afc 'exec /bin/bash --noprofile --norc -euc "$1" bash "$2"' zsh '. "$1"; echo "$FROM_HOOK"; echo after' "$file"
}
run_bash
CLAUDE_ENV_FILE="$file" .claude/hooks/session-shell.sh
run_bash
