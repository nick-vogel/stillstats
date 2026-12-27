#!/usr/bin/env bash
set -euo pipefail
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
for seed in 1 2 1; do
  pnpm exec vitest run --config docs/reviews/stillstats-785/repro/shuffle.config.mts --root . \
    packages/api-types --no-cache --shard=1/2 --no-file-parallelism --sequence.shuffle.files \
    --sequence.seed="$seed" --reporter=default --no-color > "$scratch/result"
  awk '$1=="✓" && $2 ~ /\.test\.ts$/ {print $2}' "$scratch/result" > "$scratch/current"
  test "$(wc -l < "$scratch/current")" -gt 2
  echo "Seed $seed"
  cat "$scratch/current"
  if test -f "$scratch/$seed"; then
    diff -u "$scratch/$seed" "$scratch/current"
  fi
  cp "$scratch/current" "$scratch/$seed"
done
diff -u <(sort "$scratch/1") <(sort "$scratch/2")
if cmp -s "$scratch/1" "$scratch/2"; then
  echo 'Both seeds ran the same files in the same order.' >&2
  exit 1
fi
