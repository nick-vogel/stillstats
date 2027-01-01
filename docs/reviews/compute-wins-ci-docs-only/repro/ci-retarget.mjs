import assert from 'node:assert/strict'
import { docsOnly } from '../../../../scripts/ci-plan.mjs'

const main = { ref: 'main', sha: '1'.repeat(40) }
const feature = { ref: 'feature', sha: '2'.repeat(40) }
const before = { ref: 'topic', sha: '3'.repeat(40) }
const head = { ref: 'topic', sha: '4'.repeat(40) }
const prior = { number: 8, base: feature, head: before }
const current = { ...prior, base: main, head }
const comparison = (...names) => ({
  status: 'ahead',
  files: names.map((filename) => ({ filename })),
})

// The test on topic depends on a change present only on feature. Main is an ancestor
// of topic, and feature made its own change after topic branched from main.
const priorPlan = await docsOnly({
  eventName: 'pull_request',
  event: { action: 'opened', pull_request: prior },
  get: async () => ({ ...comparison('apps/web/src/account-menu.test.ts'), status: 'diverged' }),
})
assert.equal(priorPlan, false)

const check_runs = ['Lint, type check and test', 'Build, smoke-run and push the images'].map(
  (name) => ({
    name,
    head_sha: before.sha,
    status: 'completed',
    conclusion: 'success',
    app: { slug: 'github-actions' },
    check_suite: { id: 42 },
    pull_requests: [prior],
  }),
)
const answers = {
  [`compare/${main.sha}...${head.sha}`]: comparison(
    'apps/web/src/account-menu.test.ts',
    'docs/a.md',
  ),
  [`compare/${before.sha}...${head.sha}`]: comparison('docs/a.md'),
  [`commits/${before.sha}/check-runs?filter=latest&per_page=100`]: {
    total_count: check_runs.length,
    check_runs,
  },
}
const docs = await docsOnly({
  eventName: 'pull_request',
  event: { action: 'synchronize', before: before.sha, pull_request: current },
  get: async (path) => answers[path],
})
console.log({ featureRunSkipped: priorPlan, mainRunSkipped: docs })
assert.equal(docs, false, 'Checks from a merge into feature cannot cover the merge into main')
