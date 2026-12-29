#!/bin/sh
set -eu
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
unset REVIEW_DOLLAR
export TMPDIR="$dir/literal-\$REVIEW_DOLLAR"
mkdir "$TMPDIR"
pnpm exec vitest run --config vitest.tooling.config.ts scripts/session-shell.test.mjs
