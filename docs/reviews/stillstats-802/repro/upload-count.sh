#!/bin/sh
set -eu
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
failed=0
for count in 0 1.5; do
  code=0
  UPLOAD_COUNT=$count GOOGLE_LATENCY_MS=0 CLIENT_RTT_MS=0 \
    node scripts/benchmark-first-data.ts > "$dir/output" 2>&1 || code=$?
  echo "UPLOAD_COUNT=$count exited $code"
  grep -E 'Error:|UPLOAD_COUNT|RESULTS:' "$dir/output" || true
  if [ "$code" -eq 0 ] || grep -q '^BUNDLE:' "$dir/output" || ! grep -q 'UPLOAD_COUNT' "$dir/output"; then
    failed=1
  fi
done
exit "$failed"
