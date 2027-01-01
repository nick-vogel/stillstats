#!/bin/sh
set -eu
app=apps/web/src/bar-height.test.ts
tool=scripts/ci-plan.test.mjs

echo 'One invocation with both files'
pnpm test "$app" "$tool" --reporter=verbose
echo 'The tooling file alone in the same configuration'
if pnpm test "$tool"; then
  echo 'The default runner now accepts the tooling file.'
else
  echo "Tooling file alone exited $?"
fi
echo 'Separate invocations using the respective configurations'
pnpm test "$app"
pnpm exec vitest run --config vitest.tooling.config.ts "$tool"
