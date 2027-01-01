#!/bin/sh
set -eu
pnpm exec biome check --diagnostic-level=error docs/reviews/stillstats-incremental-typecheck/pre-pr-review-2.md
