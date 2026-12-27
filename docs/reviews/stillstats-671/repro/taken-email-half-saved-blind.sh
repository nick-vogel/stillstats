#!/bin/sh
# Pre-PR review 39, finding 1: can the "nothing is half saved" assertions of
# apps/api/src/auth-database.test.ts see a half save on their own?
#
# In a scratch worktree at HEAD, with the working tree's test file (or the file given as the first
# argument) copied in, it breaks updateKeepingTakenEmail so a failed second try is swallowed and its
# write is kept, and replaces the test's rejection assertion so only the row assertions judge.
#
# Exit 1: the row assertions stay green over a kept write (the finding holds).
# Exit 0: the row assertions go red (the finding is fixed).
#
# Run from the repo root: sh docs/reviews/stillstats-671/repro/taken-email-half-saved-blind.sh
set -eu
root=$(git rev-parse --show-toplevel)
test_file=${1:-"$root/apps/api/src/auth-database.test.ts"}
scratch=$(mktemp -d)
git -C "$root" worktree add --detach "$scratch/tree" HEAD >/dev/null 2>&1
trap 'cd "$root"; git -C "$root" worktree remove --force "$scratch/tree"; rm -rf "$scratch"' EXIT
cd "$scratch/tree"
pnpm install --frozen-lockfile --offline >/dev/null 2>&1
cp "$test_file" apps/api/src/auth-database.test.ts

perl -0pi -e 's/(return run\(transaction, \[\{ \.\.\.call, update: kept \}, \.\.\.rest\]\))/$1.catch(() => null)/' \
  apps/api/src/auth-database.ts
perl -0pi -e 's/await expect\(updating\)\.rejects\.toBe\(secondFailure\)/await updating.catch(() => null)/' \
  apps/api/src/auth-database.test.ts
grep -q 'rest\]).catch(() => null)' apps/api/src/auth-database.ts || { echo 'mutation not applied: auth-database.ts'; exit 2; }
grep -q 'await updating.catch(() => null)' apps/api/src/auth-database.test.ts || { echo 'mutation not applied: test'; exit 2; }

if pnpm vitest run apps/api/src/auth-database.test.ts -t 'second try fails too' >"$scratch/out.txt" 2>&1; then
  echo 'BLIND: the row assertions stayed green with the second try failing and its failure swallowed'
  exit 1
fi
grep -E 'AssertionError' "$scratch/out.txt" | head -3
echo 'SEEN: the row assertions went red over the kept write'
