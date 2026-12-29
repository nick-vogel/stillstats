#!/bin/sh
# Runs the fake OpenPanel's collision test on Linux (Docker, node:26, IPv6 on, as on ubuntu-latest)
# with its helper's bind mutated off 127.0.0.1, and exits 1 when any mutant leaves the test green.
# Run from the repo root: sh docs/reviews/stillstats-542/repro/linux-mutation.sh
# It copies HEAD plus the working tree's helper and test into a mktemp folder, never the worktree.
set -eu
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
git archive HEAD | tar -x -C "$T"
cp packages/event-relay/test/testing.ts "$T/packages/event-relay/test/testing.ts"
cp packages/event-relay/src/index.test.ts "$T/packages/event-relay/src/index.test.ts"
cat > "$T/vitest.linux.config.ts" <<'CONFIG'
import { defineConfig } from 'vitest/config'
export default defineConfig({ test: { include: ['packages/event-relay/src/index.test.ts'] } })
CONFIG
docker run --rm --sysctl net.ipv6.conf.all.disable_ipv6=0 -v "$T:/w" -w /w node:26 sh -c '
npm i -g pnpm@10.13.1 >/dev/null 2>&1
pnpm install --frozen-lockfile --ignore-scripts --filter creator-analytics --filter "@creator-analytics/event-relay..." >/tmp/install.log 2>&1 || { tail -20 /tmp/install.log; exit 2; }
grep -q "server.listen(port, .127.0.0.1.)" packages/event-relay/test/testing.ts || { echo "helper bind line not found"; exit 2; }
cp packages/event-relay/test/testing.ts /tmp/testing.ts
undetected=0
for host in "" ", \"0.0.0.0\"" ", \"::\""; do
  sed "s/server.listen(port, .127.0.0.1.)/server.listen(port$host)/" /tmp/testing.ts > packages/event-relay/test/testing.ts
  line=$(grep -n "server.listen" packages/event-relay/test/testing.ts)
  if node_modules/.bin/vitest run --config vitest.linux.config.ts -t "binds 127.0.0.1" >/tmp/run.log 2>&1; then
    echo "GREEN (mutant undetected): $line"; undetected=1
  else
    echo "red (mutant caught):       $line"
  fi
done
exit $undetected
'
