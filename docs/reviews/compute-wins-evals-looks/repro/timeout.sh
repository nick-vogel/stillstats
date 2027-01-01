#!/bin/sh
set -eu
work=$(mktemp -d)
work=$(cd "$work" && pwd -P)
export CHECK_ROOT="$work"
worker=
finish() {
  if [ -s "$work/worker" ]; then
    worker=$(cat "$work/worker")
    case "$worker" in ''|*[!0-9]*) return 1 ;; esac
    if /bin/ps -p "$worker" -o command= | grep -Fq "$work/"; then
      kill -KILL "$worker" 2>/dev/null || true
    fi
  fi
  rm -rf "$work"
}
trap finish EXIT
cat > "$work/lsof" <<'SH'
#!/bin/sh
/bin/ps -axo pid=,ppid=,command= | awk -v parent="$PPID" -v root="$CHECK_ROOT/" '$2 == parent && index($0,root) && index($0,"/agent.mjs") {print $1; exit}' > "$CHECK_ROOT/worker"
sleep 27
SH
chmod +x "$work/lsof"
TMPDIR="$work" PATH="$work:$PATH" pnpm exec vitest run --config vitest.tooling.config.ts evals/history.test.mjs -t 'waits half a second' > "$work/test.log" 2>&1 || true
grep 'Test timed out in 25000ms' "$work/test.log" || { cat "$work/test.log"; exit 2; }
[ -s "$work/worker" ] || { echo 'Missing fixture pid'; exit 2; }
worker=$(cat "$work/worker")
if /bin/ps -p "$worker" -o command= | grep -Fq "$work/"; then
  echo 'FAIL: the test ended with its own detached agent still running'
  exit 1
fi
echo 'PASS: the test cleaned up its detached agent'
