#!/usr/bin/env bash
# Opens the WITH CHECK half of one year_report_metrics policy in a scratch worktree, then runs the
# working tree's own table tests there. Usage, from the repository root:
#   bash docs/reviews/stillstats-678/repro/open-write-check.sh web|worker
# Exits 0 when every test that claims to guard that half goes red, 1 when one stays green.
set -euo pipefail
policy=${1:?web or worker}
root=$(git rev-parse --show-toplevel)
scratch=$(mktemp -d)
trap 'cd "$root"; git -C "$root" worktree remove --force "$scratch/head" 2>/dev/null; rm -rf "$scratch"' EXIT
git -C "$root" worktree add --detach "$scratch/head" HEAD >/dev/null 2>&1
test_file=packages/database/test/year-report-metrics.test.ts
cp "$root/$test_file" "$scratch/head/$test_file"
cd "$scratch/head"
pnpm install --offline --frozen-lockfile >/dev/null
sed -i.bak -E "/^CREATE POLICY \"year_report_metrics_$policy\"/s/ WITH CHECK .*;(--> statement-breakpoint)?\$/ WITH CHECK (true);\1/" \
  packages/database/drizzle/0057_year_report_metrics.sql
grep -q "year_report_metrics_$policy.*WITH CHECK (true);" packages/database/drizzle/0057_year_report_metrics.sql
rm packages/database/drizzle/0057_year_report_metrics.sql.bak
pnpm vitest run "$test_file" >"$scratch/out.txt" 2>&1 || true
grep -E 'Tests  ' "$scratch/out.txt"
claims=('the anonymous and system scopes, which have no user, read no choice and store none')
if [ "$policy" = web ]; then
  claims+=('a user outside the channel can neither store its first choice nor replace the one it holds')
fi
missed=0
for claim in "${claims[@]}"; do
  if grep -qF "× $claim" "$scratch/out.txt"; then echo "red:   $claim"
  else echo "GREEN: $claim"; missed=1; fi
done
exit $missed
