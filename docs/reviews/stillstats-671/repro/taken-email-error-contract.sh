#!/usr/bin/env bash
set -eu
case "$1" in
  repeat) marker="two failures 22021 22021"; assertion="expected 2 to be 1" ;;
  resolve) marker="returned users_pkey"; assertion="instead of rejecting" ;;
  *) exit 2 ;;
esac

scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
printf "import base from '%s/vitest.config.ts'\n" "$PWD" > "$scratch/check.mts"
cat >> "$scratch/check.mts" <<'CONFIG'
const guard = 'if (!isTakenEmail(error)) throw error'
const repeat = `if (!isTakenEmail(error)) {
  if (error?.cause?.code === '23505') throw error
  try {
    return await run(transaction, args)
  } catch (again) {
    console.log('two failures', error?.cause?.code, again?.cause?.code)
    throw again
  }
}`
const resolve = `if (!isTakenEmail(error)) {
  if (error?.cause?.code !== '23505') throw error
  console.log('returned', error.cause.constraint)
  return error
}`
export default {
  ...base,
  plugins: [...base.plugins, {
    name: 'check-' + process.env.PROBE,
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/apps/api/src/auth-database.ts')) return
      if (code.split(guard).length !== 2) throw Error('Update the probe for the new guard')
      return code.replace(guard, process.env.PROBE === 'repeat' ? repeat : resolve)
    },
  }],
}
CONFIG

unset TEST_DATABASE_ADMIN_URL
result=0
PROBE="$1" pnpm exec vitest run --no-cache --config "$scratch/check.mts" --root . \
  apps/api/src/auth-database.test.ts apps/api/src/account-linking.test.ts \
  --reporter=verbose > "$scratch/run.log" 2>&1 || result=$?
cat "$scratch/run.log"
grep -Fq "$marker" "$scratch/run.log" || exit 2
if [ "$result" = 0 ]; then
  echo "The tests passed with the $1 regression."
  exit 1
fi
grep -Fq "$assertion" "$scratch/run.log" || exit 2
grep -Fq '1 failed | 6 passed (7)' "$scratch/run.log" || exit 2
