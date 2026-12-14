#!/bin/sh
# Merges origin/main into the branch head in a throwaway clone and lists the files that conflict.
# The worktree, its index and its HEAD are only read. Run it from the repository root:
#   sh docs/reviews/stillstats-287/repro/merge-with-main.sh
# Exit 1 with the conflicting files while the branch does not merge, exit 0 once it does.
set -eu

repo=$(git rev-parse --show-toplevel)
head=$(git -C "$repo" rev-parse HEAD)
main=$(git -C "$repo" rev-parse origin/main)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

git clone --quiet --no-checkout "$repo" "$tmp/clone"
cd "$tmp/clone"
git fetch --quiet origin refs/remotes/origin/main
[ "$(git rev-parse FETCH_HEAD)" = "$main" ]
git checkout --quiet --detach "$head"

echo "branch head $head"
echo "origin/main $main"
if git -c user.name=repro -c user.email=repro@example.invalid merge --no-commit --no-ff FETCH_HEAD > /dev/null 2>&1; then
  echo "merges cleanly"
else
  echo "does not merge, conflicts in:"
  git diff --name-only --diff-filter=U
  exit 1
fi
