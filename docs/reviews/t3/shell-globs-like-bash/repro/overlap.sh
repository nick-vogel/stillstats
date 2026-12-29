#!/bin/sh
set -eu
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export CLAUDE_ENV_FILE="$dir/session"
attempt=0
while [ "$attempt" -lt 20 ]; do
  attempt=$((attempt + 1))
  printf 'export BEFORE=ok\n' >"$CLAUDE_ENV_FILE"
  pids=''
  for start in 1 2 3 4 5 6 7 8; do
    .claude/hooks/session-shell.sh &
    pids="$pids $!"
  done
  for pid in $pids; do wait "$pid"; done
  count=$(grep -c NO_NOMATCH "$CLAUDE_ENV_FILE")
  if [ "$count" -ne 1 ]; then
    echo "round $attempt: $count copies after eight simultaneous starts"
    cat "$CLAUDE_ENV_FILE"
    exit 1
  fi
done
