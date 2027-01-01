#!/bin/sh
set -eu
pnpm test apps/web/src/without-owner-stacks.test.ts --repeats=1
