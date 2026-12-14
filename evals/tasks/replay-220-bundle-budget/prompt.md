# Fail the build when the web app's JavaScript passes its budget

## Parent

nick-vogel/creator-analytics#1037, making Stillstats faster. Filed from its baseline, nick-vogel/creator-analytics#1056, whose report is `docs/performance/baseline.md`.

## Why

**Cause 4 in the baseline: the startup chain and the bundle, 17% of the felt wait before #146**, which #146 fixed. This guard keeps the bundle from growing back.

After #146 the web app's initial JavaScript is six files, 679,579 bytes (`/app/` on production, 2026-12-04). The budget is that size plus 10%: 747,537 bytes.

### What to build

A test in the CI commit stage that reads the built web app's initial JavaScript (the entry and every file it preloads, not the lazy chunks) and fails when the total passes 747,537 bytes, naming the files and their sizes. Prior art: `built-css.test.ts`.

### Acceptance criteria

- [ ] The test passes on `main` and fails on a build with an added 70 KB import in the entry, shown in the PR.
- [ ] The budget is one constant, with this baseline cited beside it.
