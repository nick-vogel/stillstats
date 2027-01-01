import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { changesOnlyDocs, docsOnly, passedBefore } from './ci-plan.mjs'
import { runFromRepoRoot } from './lib/repo-root.mjs'
import { testTempDir } from './lib/test-temp-dir.mjs'

runFromRepoRoot()

const files = (...names) => ({ status: 'ahead', files: names.map((filename) => ({ filename })) })
const check = (name, conclusion, slug = 'github-actions', status = 'completed') => ({
  name,
  status,
  conclusion,
  app: { slug },
})
const answer = (runs) => ({ total_count: runs.length, check_runs: runs })
const suite = 'Lint, type check and test'
const images = 'Build, smoke-run and push the images'
const plan = check('Plan the run against main', 'success')
const green = [check(suite, 'success'), check(images, 'success'), plan]

describe('changesOnlyDocs', () => {
  it.each([[['docs/deploy.md', 'docs/reviews/a/repro/b.test.ts', 'AGENTS.md']]])(
    'takes %j',
    (names) => expect(changesOnlyDocs(files(...names))).toBe(true),
  )

  it.each([
    [['docs/deploy.md', 'apps/web/src/App.tsx']],
    [['packages/releases/content/app/2026.12.30.md']],
    [['apps/extension/README.md']],
    [['.claude/rules/testing.md']],
    [['.github/workflows/ci.yml']],
    [['package.json']],
    [[]],
  ])('refuses %j', (names) => expect(changesOnlyDocs(files(...names))).toBe(false))

  it('refuses a file moved into docs, which leaves the place it had', () => {
    const moved = { filename: 'docs/old.ts', previous_filename: 'apps/web/src/old.ts' }
    expect(changesOnlyDocs({ files: [moved] })).toBe(false)
  })

  it('refuses a list as long as GitHub cuts one, and an answer with no list', () => {
    const names = Array.from({ length: 300 }, (_, at) => `docs/${at}.md`)
    expect(changesOnlyDocs(files(...names.slice(1)))).toBe(true)
    expect(changesOnlyDocs(files(...names))).toBe(false)
    expect(changesOnlyDocs({})).toBe(false)
  })
})

describe('passedBefore', () => {
  it('takes two green checks, and images left out by an earlier docs push', () => {
    expect(passedBefore(answer(green))).toBe(true)
    expect(passedBefore(answer([check(suite, 'success'), check(images, 'skipped'), plan]))).toBe(
      true,
    )
  })

  it.each([
    ['no checks', []],
    ['checks of a run that did not say its target', green.slice(0, 2)],
    [
      'checks of a run against another branch',
      [...green.slice(0, 2), check('Plan the run against feature', 'success')],
    ],
    ['one run against main and one not', [...green, check('Plan the run against feature', null)]],
    ['a target named by another app', [...green.slice(0, 2), { ...plan, app: { slug: 'x' } }]],
    ['a red suite', [check(suite, 'failure'), check(images, 'success'), plan]],
    ['a cancelled suite', [check(suite, 'cancelled'), check(images, 'success'), plan]],
    ['a skipped suite', [check(suite, 'skipped'), check(images, 'success'), plan]],
    ['a suite still running', [check(suite, null, undefined, 'in_progress'), green[1], plan]],
    ['a second suite still running', [...green, check(suite, null, undefined, 'queued')]],
    [
      'a conclusion on a run not completed',
      [check(suite, 'success', undefined, 'in_progress'), green[1], plan],
    ],
    ['red images', [check(suite, 'success'), check(images, 'failure'), plan]],
    ['no images', [check(suite, 'success'), plan]],
    ['one green and one red suite', [...green, check(suite, 'failure')]],
    [
      'a check of that name from another app',
      [check(suite, 'success', 'x'), check(images, 'success'), plan],
    ],
  ])('refuses %s', (_, runs) => expect(passedBefore(answer(runs))).toBe(false))

  it('refuses a list GitHub cut short, and an answer without a count or a list', () => {
    expect(passedBefore({ total_count: 101, check_runs: green })).toBe(false)
    expect(passedBefore({ check_runs: green })).toBe(false)
    expect(passedBefore({ total_count: 0 })).toBe(false)
  })
})

describe('docsOnly', () => {
  const pullRequest = { base: { ref: 'main', sha: 'base' }, head: { sha: 'head' } }
  const push = { action: 'synchronize', before: 'before', pull_request: pullRequest }
  const code = files('apps/web/src/App.tsx', 'docs/a.md')
  const answers = (over) => {
    const all = {
      'compare/base...head': code,
      'compare/before...head': files('docs/a.md'),
      'commits/before/check-runs?filter=latest&per_page=100': answer(green),
      ...over,
    }
    return async (path) => all[path] ?? Promise.reject(new Error(`unasked: ${path}`))
  }
  const decide = (event, over) => docsOnly({ eventName: 'pull_request', event, get: answers(over) })

  it('takes a docs push on a green commit, and a pull request of docs alone', async () => {
    expect(await decide(push)).toBe(true)
    const opened = { action: 'opened', pull_request: pullRequest }
    expect(await decide(opened, { 'compare/base...head': files('README.md') })).toBe(true)
  })

  it('runs everything for a pull request into a branch other than main', async () => {
    const stacked = { ...pullRequest, base: { ref: 'feature', sha: 'base' } }
    const docs = { 'compare/base...head': files('README.md') }
    expect(await decide({ action: 'opened', pull_request: stacked }, docs)).toBe(false)
    expect(await decide({ ...push, pull_request: stacked })).toBe(false)
  })

  it('runs everything for code, a red commit before, a force push, a new pull request and a push to main', async () => {
    const red = answer([check(suite, 'failure'), check(images, 'success'), plan])
    expect(await decide(push, { 'compare/before...head': code })).toBe(false)
    expect(
      await decide(push, { 'commits/before/check-runs?filter=latest&per_page=100': red }),
    ).toBe(false)
    expect(
      await decide(push, {
        'compare/before...head': { ...files('docs/a.md'), status: 'diverged' },
      }),
    ).toBe(false)
    expect(await decide({ action: 'opened', pull_request: pullRequest })).toBe(false)
    expect(await docsOnly({ eventName: 'push', event: {}, get: answers() })).toBe(false)
  })
})

it('runs everything, and passes, when GitHub cannot be read', () => {
  const dir = testTempDir('ci-plan-')
  const output = join(dir, 'output')
  writeFileSync(output, '')
  const event = join(dir, 'event.json')
  writeFileSync(
    event,
    JSON.stringify({
      action: 'synchronize',
      before: 'b',
      pull_request: { base: { ref: 'main', sha: 'a' }, head: { sha: 'c' } },
    }),
  )
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('./ci-plan.mjs', import.meta.url))],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        GITHUB_API_URL: 'http://127.0.0.1:1',
        GITHUB_EVENT_NAME: 'pull_request',
        GITHUB_EVENT_PATH: event,
        GITHUB_OUTPUT: output,
        GITHUB_REPOSITORY: 'example/repo',
        GITHUB_TOKEN: 'none',
      },
    },
  )
  expect(result.status).toBe(0)
  expect(result.stdout).toContain('::warning::')
  expect(readFileSync(output, 'utf8')).toBe('docs_only=false\n')
})

it('the plan names the branch its run was against, as the next run reads it', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8')
  expect(workflow).toMatch(
    /^ {4}name: Plan the run against \$\{\{ github\.base_ref \|\| github\.ref_name \}\}$/m,
  )
})

it('no job after the plan is skipped because the plan failed', () => {
  const jobs = readFileSync('.github/workflows/ci.yml', 'utf8').split(/^ {2}(?=[\w-]+:$)/m)
  const waiting = jobs.filter((job) => /^ {4}needs:/m.test(job))
  expect(waiting.length).toBeGreaterThan(4)
  for (const job of waiting) {
    expect(job, job.split(':')[0]).toMatch(/^ {4}if: \$\{\{ (!cancelled|always)\(\)/m)
  }
  for (const before of ['images', 'migrate-staging']) {
    const after = waiting.find((job) => job.includes(`    needs: [${before}]\n`))
    expect(after).toContain(`needs.${before}.result == 'success'`)
  }
})
