#!/bin/sh
set -eu
node --input-type=module <<'NODE'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { docsOnly } from './scripts/ci-plan.mjs'

const event = {
  action: 'opened',
  pull_request: { base: { ref: 'main', sha: 'base' }, head: { sha: 'head' } },
}
const workflow = readFileSync('.github/workflows/ci.yml', 'utf8')
const body = workflow.split('\n  check:\n')[1].split('        run: |\n')[1].split('\n\n')[0]
for (const filename of ['README.md', 'docs/merge-rules.md', '.claude/rules/testing.md']) {
  const get = async () => ({ files: [{ filename }] })
  const skip = await docsOnly({ eventName: 'pull_request', event, get })
  const result = spawnSync('/bin/bash', ['-e', '-c', body], {
    env: {
      SUITE: skip ? 'skipped' : 'success',
      SHARDS: 'skipped',
      FLAG_VALUES: 'skipped',
      TOOLING: 'success',
    },
    encoding: 'utf8',
  })
  if (result.error) throw result.error
  console.log(filename, 'docs_only', skip, 'gate exit with skipped shards', result.status)
}
NODE
