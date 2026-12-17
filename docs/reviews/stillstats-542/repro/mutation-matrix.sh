#!/bin/sh
# Mutates the bind of each of the branch's three loopback helpers (the test API, the fake Cloudflare
# Email server, the fake OpenPanel) and runs that helper's guard tests against each mutant, on
# Linux (Docker, node:24 as in .node-version, IPv6 on as on ubuntu-latest, a Postgres 18 sidecar
# through TEST_DATABASE_ADMIN_URL). Every database it touches is that sidecar, inside a Docker
# network of its own, so nothing in the caller's environment can point it at another Postgres.
# The macOS run that pre-pr-review-4.md records ran the same rows against testcontainers; it is not
# kept here, because its global setup could be pointed at the caller's own database.
# Every mutant that leaves its guard tests green prints GREEN and makes the script exit 1. Rows
# marked "not counted" run the test API's collision test alone, to check what the header comment
# of start-api.test.ts says it guards on each platform. The last row is a control: the pre-fix
# literal origin with a dual-stack bind, which shows what the fix closed.
# Run from the repo root:
#   sh docs/reviews/stillstats-542/repro/mutation-matrix.sh linux
# It copies HEAD (git archive) and does not edit the worktree.
set -eu
mode=${1:?linux}
[ "$mode" = linux ] || { echo "only the linux mode is kept; see the header" >&2; exit 2; }
T=$(mktemp -d)
cleanup() {
  if [ "$mode" = linux ]; then
    docker rm -f "pg-$$" >/dev/null 2>&1 || true
    docker network rm "net-$$" >/dev/null 2>&1 || true
  fi
  rm -rf "$T"
}
trap cleanup EXIT

cat > "$T/mutants.sh" <<'MUTANTS'
set -u
cd "$1"
export NO_COLOR=1 FORCE_COLOR=0
cat > vitest.repro.config.ts <<'CONFIG'
import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: {
    include: ['{apps,packages}/*/{src,test}/**/*.test.ts'],
    globalSetup: ['packages/database/test/global-setup.ts'],
    hookTimeout: 120_000,
    maxWorkers: 2,
  },
})
CONFIG
api=apps/api/test/start-api.ts
cf=apps/api/test/fake-cloudflare-email.ts
op=packages/event-relay/test/testing.ts
for f in $api $cf $op; do cp "$f" "$f.orig"; done
mutate() {
  node -e '
    const fs = require("node:fs")
    const [file, from, to] = process.argv.slice(1)
    const text = fs.readFileSync(file + ".orig", "utf8")
    if (!text.includes(from)) { console.error("pattern not found in " + file + ": " + from); process.exit(2) }
    fs.writeFileSync(file, text.split(from).join(to))
  ' "$@" || exit 2
}
restore() { for f in $api $cf $op; do cp "$f.orig" "$f"; done; }
undetected=0
# Drops every role but pg_* and postgres, and every creator_analytics_test* database, so it runs
# only against the Postgres sidecar this script starts for the Linux run (REPRO_OWNS_DATABASE=1),
# never against a database the caller's environment points at.
resetdb() {
  [ "${REPRO_OWNS_DATABASE:-}" = 1 ] || return 0
  node -e '
    const pg = require(require.resolve("pg", { paths: ["packages/database"] }))
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_ADMIN_URL })
    ;(async () => {
      const dbs = await pool.query("select datname from pg_database where starts_with(datname, $1)", ["creator_analytics_test"])
      for (const { datname } of dbs.rows) await pool.query(`drop database ${datname} with (force)`)
      const roles = await pool.query("select rolname from pg_roles where rolname !~ $1 and rolname <> $2", ["^pg_", "postgres"])
      for (const { rolname } of roles.rows) await pool.query(`drop owned by ${rolname}`)
      for (const { rolname } of roles.rows) await pool.query(`drop role ${rolname}`)
      await pool.end()
    })().catch((e) => { console.error(e); process.exit(2) })
  ' || exit 2
}
run() {
  label=$1 expect=$2 file=$3 filter=$4
  resetdb
  if [ -n "$filter" ]; then
    node_modules/.bin/vitest run --config vitest.repro.config.ts --reporter=verbose "$file" -t "$filter" >run.log 2>&1
  else
    node_modules/.bin/vitest run --config vitest.repro.config.ts --reporter=verbose "$file" >run.log 2>&1
  fi
  rc=$?
  why=$(grep -m1 -E "AssertionError|TypeError|Error: |expected " run.log | sed 's/^ *//' | cut -c1-150)
  tests=$(grep -m1 -E "^ +Tests " run.log | sed 's/^ *Tests *//')
  if [ "$rc" -eq 0 ]; then
    verdict=GREEN
    [ "$expect" = red ] && undetected=1
  else
    verdict=red
    [ "$expect" = green ] && undetected=1
  fi
  printf '%-58s %-5s (expected %-5s) [%s] %s\n' "$label" "$verdict" "$expect" "$tests" "$why"
}
sa=apps/api/test/start-api.test.ts
ne=apps/api/src/notification-email.test.ts
ri=packages/event-relay/src/index.test.ts
apiBind="    hostname: '127.0.0.1',"
apiOrigin='const origin = `http://${bound.family === '"'IPv6'"' ? `[${bound.address}]` : bound.address}:${bound.port}`'
listen="server.listen(port, '127.0.0.1')"

restore
run "baseline: start-api.test.ts" green $sa ""
run "baseline: notification-email.test.ts" green $ne ""
run "baseline: event-relay index.test.ts" green $ri ""
for host in "" "0.0.0.0" "::" "::1" "127.0.0.2"; do
  restore
  if [ -z "$host" ]; then mutate $api "$apiBind
" ""; else mutate $api "$apiBind" "    hostname: '$host',"; fi
  run "test API hostname '${host:-(none: dual-stack)}'" red $sa ""
  run "  its collision test alone (comment check, not counted)" any $sa "cannot share a port"
  restore
  if [ -z "$host" ]; then to="server.listen(port)"; else to="server.listen(port, '$host')"; fi
  mutate $cf "$listen" "$to"
  run "fake Cloudflare $to" red $ne "binds 127.0.0.1"
  restore
  mutate $op "$listen" "$to"
  run "fake OpenPanel $to" red $ri "binds 127.0.0.1"
done
restore
mutate $api "    port,
$apiBind" "    port: 0,
$apiBind"
run "test API ignores the supplied port" red $sa ""
run "  its collision test alone (comment check, not counted)" any $sa "cannot share a port"
restore
mutate $api "$apiBind
" ""
node -e '
  const fs = require("node:fs")
  const [file, from] = process.argv.slice(1)
  const text = fs.readFileSync(file, "utf8")
  if (!text.includes(from)) process.exit(2)
  fs.writeFileSync(file, text.replace(from, "const origin = `http://127.0.0.1:${bound.port}`"))
' $api "$apiOrigin" || { echo "origin line not found"; exit 2; }
run "control (not counted): pre-fix origin text, dual-stack API" any $sa ""
restore
for f in $api $cf $op; do rm -f "$f.orig"; done
exit $undetected
MUTANTS

if [ "$mode" = linux ]; then
  git archive HEAD | tar -x -C "$T"
  docker network create "net-$$" >/dev/null
  docker run -d --name "pg-$$" --network "net-$$" -e POSTGRES_PASSWORD=postgres postgres:18-alpine \
    postgres -c fsync=off -c synchronous_commit=off -c full_page_writes=off >/dev/null
  docker run --rm --network "net-$$" --sysctl net.ipv6.conf.all.disable_ipv6=0 \
    -e TEST_DATABASE_ADMIN_URL="postgres://postgres:postgres@pg-$$:5432/postgres" -e REPRO_OWNS_DATABASE=1 \
    -v "$T:/w" -w /w node:24 sh -c '
    uname -sr; node --version
    npm i -g pnpm@10.13.1 >/dev/null 2>&1
    pnpm install --frozen-lockfile --ignore-scripts --filter creator-analytics --filter "@creator-analytics/api..." --filter "@creator-analytics/event-relay..." >install.log 2>&1 || { tail -20 install.log; exit 2; }
    sh mutants.sh /w
  '
fi
