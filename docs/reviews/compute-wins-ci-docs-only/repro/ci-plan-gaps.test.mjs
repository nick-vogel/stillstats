import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { docsOnly } from '../../../../scripts/ci-plan.mjs'

const ciWorkflowPath = fileURLToPath(
  new URL('../../../../.github/workflows/ci.yml', import.meta.url),
)

test('Finding 1: docsOnly refuses a docs-only PR targeting a non-main base branch', async () => {
  const result = await docsOnly({
    eventName: 'pull_request',
    event: {
      action: 'opened',
      pull_request: {
        base: { ref: 'feature-untested', sha: 'feat-sha' },
        head: { sha: 'head-sha' },
      },
    },
    get: async () => ({
      status: 'ahead',
      files: [{ filename: 'docs/notes.md' }],
    }),
  })
  assert.equal(result, false)
})

test('Finding 2: migrate-staging and deploy-staging override implicit success() over ancestor plan', () => {
  const workflow = readFileSync(ciWorkflowPath, 'utf8')
  const migrateBlock = workflow.slice(
    workflow.indexOf('\n  migrate-staging:'),
    workflow.indexOf('\n  deploy-staging:'),
  )
  const deployBlock = workflow.slice(workflow.indexOf('\n  deploy-staging:'))

  assert.match(migrateBlock, /!cancelled\(\)/)
  assert.match(migrateBlock, /needs\.images\.result == 'success'/)
  assert.match(deployBlock, /!cancelled\(\)/)
  assert.match(deployBlock, /needs\.migrate-staging\.result == 'success'/)
})

test('Finding 3a: docsOnly refuses a truncated check-runs response (total_count > check_runs.length)', async () => {
  const result = await docsOnly({
    eventName: 'pull_request',
    event: {
      action: 'synchronize',
      before: 'before-sha',
      pull_request: {
        base: { ref: 'main', sha: 'base-sha' },
        head: { sha: 'head-sha' },
      },
    },
    get: async (path) => {
      if (path === 'compare/base-sha...head-sha') {
        return { status: 'ahead', files: [{ filename: 'apps/api/src/server.ts' }] }
      }
      if (path === 'compare/before-sha...head-sha') {
        return { status: 'ahead', files: [{ filename: 'docs/notes.md' }] }
      }
      if (path.startsWith('commits/before-sha/check-runs')) {
        return {
          total_count: 101,
          check_runs: [
            {
              name: 'Lint, type check and test',
              status: 'completed',
              conclusion: 'success',
              app: { slug: 'github-actions' },
            },
            {
              name: 'Build, smoke-run and push the images',
              status: 'completed',
              conclusion: 'success',
              app: { slug: 'github-actions' },
            },
          ],
        }
      }
      throw new Error(`unexpected path: ${path}`)
    },
  })
  assert.equal(result, false)
})

test('Finding 3b: docsOnly refuses a check run whose status is not completed', async () => {
  const result = await docsOnly({
    eventName: 'pull_request',
    event: {
      action: 'synchronize',
      before: 'before-sha',
      pull_request: {
        base: { ref: 'main', sha: 'base-sha' },
        head: { sha: 'head-sha' },
      },
    },
    get: async (path) => {
      if (path === 'compare/base-sha...head-sha') {
        return { status: 'ahead', files: [{ filename: 'apps/api/src/server.ts' }] }
      }
      if (path === 'compare/before-sha...head-sha') {
        return { status: 'ahead', files: [{ filename: 'docs/notes.md' }] }
      }
      if (path.startsWith('commits/before-sha/check-runs')) {
        return {
          total_count: 2,
          check_runs: [
            {
              name: 'Lint, type check and test',
              status: 'in_progress',
              conclusion: 'success',
              app: { slug: 'github-actions' },
            },
            {
              name: 'Build, smoke-run and push the images',
              status: 'completed',
              conclusion: 'success',
              app: { slug: 'github-actions' },
            },
          ],
        }
      }
      throw new Error(`unexpected path: ${path}`)
    },
  })
  assert.equal(result, false)
})
