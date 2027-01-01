import assert from 'node:assert/strict'
import { docsOnly } from '../../../../scripts/ci-plan.mjs'

const event = {
  action: 'synchronize',
  before: 'old',
  pull_request: { base: { ref: 'main', sha: 'base' }, head: { sha: 'new' } },
}
const files = [{ filename: 'docs/guide.md' }]
const answers = {
  'compare/base...new': { status: 'ahead', files },
  'compare/old...new': { status: 'diverged', files },
}
const requested = []
const docs = await docsOnly({
  eventName: 'pull_request',
  event,
  get: async (path) => {
    requested.push(path)
    return answers[path]
  },
})
console.log({ requested, docs })
assert.equal(docs, false, 'Rewriting the docs branch requires a full run')
