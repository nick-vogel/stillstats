#!/bin/sh
set -eu

node lint/test-limits.mjs
printf '%s\n' 'The header placement check passed. Compare the live checks in the two suites.'
for file in apps/api/src/revenue-consent.test.ts apps/api/src/revenue-consent-race.test.ts
do
  printf '\n%s\n' "$file"
  sed -n '/^\/\//p; /^import/q' "$file"
done
printf '\n%s\n' 'Other comments in the race suite that could supply the manual step'
sed -n '/^import/,$p' apps/api/src/revenue-consent-race.test.ts | grep -E '^[[:space:]]*(//|/\*|\*)'
