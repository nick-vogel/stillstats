import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'
import { checkStagingMigration, checkStagingMigrationJson } from '../src/index.ts'

const checkName = 'Migrate the staging database'
const passUrl = 'https://github.com/example/repo/actions/runs/100/job/1'
const failUrl = 'https://github.com/example/repo/actions/runs/101/job/2'
const cancelUrl = 'https://github.com/example/repo/actions/runs/102/job/3'
const runningUrl = 'https://github.com/example/repo/actions/runs/103/job/4'
const skippedUrl = 'https://github.com/example/repo/actions/runs/104/job/5'
const otherAppUrl = 'https://github.com/example/repo/runs/105'
const otherJobUrl = 'https://github.com/example/repo/actions/runs/106/job/6'

interface RunInput {
  name?: string
  status?: string
  conclusion?: string | null
  html_url?: string
  app?: { slug?: string } | null
}

function checkRun(overrides: Partial<RunInput> = {}): RunInput {
  return {
    name: checkName,
    status: 'completed',
    conclusion: 'success',
    html_url: passUrl,
    app: { slug: 'github-actions' },
    ...overrides,
  }
}

interface Case {
  label: string
  checkRuns: RunInput[]
  outcome: 'pass' | 'refuse'
  expectedUrl?: string | null
  expectedMessage?: RegExp
}

const cases: Case[] = [
  {
    label: 'passed',
    checkRuns: [checkRun()],
    outcome: 'pass',
    expectedUrl: passUrl,
  },
  {
    label: 'failed',
    checkRuns: [checkRun({ conclusion: 'failure', html_url: failUrl })],
    outcome: 'refuse',
    expectedMessage: new RegExp(
      `did not pass.*failure.*${failUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
    ),
  },
  {
    label: 'cancelled',
    checkRuns: [checkRun({ conclusion: 'cancelled', html_url: cancelUrl })],
    outcome: 'refuse',
    expectedMessage: new RegExp(
      `did not pass.*cancelled.*${cancelUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
    ),
  },
  {
    label: 'in progress',
    checkRuns: [checkRun({ status: 'in_progress', conclusion: null, html_url: runningUrl })],
    outcome: 'refuse',
    expectedMessage: new RegExp(
      `still running.*${runningUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
    ),
  },
  {
    label: 'skipped alone',
    checkRuns: [checkRun({ conclusion: 'skipped', html_url: skippedUrl })],
    outcome: 'refuse',
    expectedMessage: new RegExp(
      `did not run.*${skippedUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
    ),
  },
  {
    label: 'skipped beside a success',
    checkRuns: [
      checkRun({ conclusion: 'skipped', html_url: skippedUrl }),
      checkRun({ conclusion: 'success', html_url: passUrl }),
    ],
    outcome: 'pass',
    expectedUrl: passUrl,
  },
  {
    label: 'a failed one beside a success',
    checkRuns: [
      checkRun({ conclusion: 'success', html_url: passUrl }),
      checkRun({ conclusion: 'failure', html_url: failUrl }),
    ],
    outcome: 'refuse',
    expectedMessage: new RegExp(
      `did not pass.*failure.*${failUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
    ),
  },
  {
    label: 'none',
    checkRuns: [],
    outcome: 'refuse',
    expectedMessage: /did not run/,
  },
  {
    label: 'a success of that name by another app',
    checkRuns: [checkRun({ app: { slug: 'other-app' }, html_url: otherAppUrl })],
    outcome: 'refuse',
    expectedMessage: /did not run/,
  },
  {
    label: 'a success of another name',
    checkRuns: [checkRun({ name: 'Other job', html_url: otherJobUrl })],
    outcome: 'refuse',
    expectedMessage: /did not run/,
  },
]

describe('the staging migration check', () => {
  test.each(cases)('$label', ({ checkRuns, outcome, expectedUrl, expectedMessage }) => {
    const answer = { total_count: checkRuns.length, check_runs: checkRuns }
    if (outcome === 'pass') {
      expect(checkStagingMigration(answer, checkName)).toEqual({ htmlUrl: expectedUrl })
      return
    }
    let message: string | undefined
    try {
      checkStagingMigration(answer, checkName)
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toBeDefined()
    expect(message).toMatch(expectedMessage as RegExp)
    expect(message).not.toContain('\n')
    expect(message).not.toMatch(/[—–]/)
  })

  test('an in-progress run beside a success is refused', () => {
    const answer = {
      total_count: 2,
      check_runs: [
        checkRun({ conclusion: 'success', html_url: passUrl }),
        checkRun({ status: 'queued', conclusion: null, html_url: runningUrl }),
      ],
    }

    expect(() => checkStagingMigration(answer, checkName)).toThrow(/still running/)
  })

  test.each([
    ['empty answer', ''],
    ['whitespace-only answer', '   \n'],
    ['not JSON', 'not json'],
    ['JSON null', 'null'],
    ['missing check_runs', '{}'],
    ['non-array check_runs', '{"check_runs": "nope"}'],
    ['truncated check_runs', JSON.stringify({ total_count: 2, check_runs: [checkRun()] })],
  ])('refuses malformed input: %s', (_label, raw) => {
    expect(() => checkStagingMigrationJson(raw, checkName)).toThrow()
  })
})

interface WorkflowJob {
  name?: string
  needs?: string | string[]
  steps?: Array<{ env?: Record<string, string>; run?: string }>
}

interface Workflow {
  jobs?: Record<string, WorkflowJob>
}

describe('the release workflow wiring for the staging migration check', () => {
  const repoRoot = new URL('../../../', import.meta.url)
  const ci = parse(
    readFileSync(fileURLToPath(new URL('.github/workflows/ci.yml', repoRoot)), 'utf8'),
  ) as Workflow
  const release = parse(
    readFileSync(fileURLToPath(new URL('.github/workflows/release.yml', repoRoot)), 'utf8'),
  ) as Workflow

  test('release.yml asks for the name of migrate-staging in ci.yml before migrate runs', () => {
    const stagingJobName = ci.jobs?.['migrate-staging']?.name
    expect(typeof stagingJobName).toBe('string')
    expect(stagingJobName).not.toBe('')

    const prepareSteps = release.jobs?.prepare?.steps ?? []
    const checkStep = prepareSteps.find(
      (step) => typeof step.run === 'string' && step.run.includes('staging-migration-check'),
    )
    expect(checkStep).toBeDefined()
    expect(checkStep?.env?.STAGING_MIGRATION_CHECK).toBe(stagingJobName)

    const migrateNeeds = release.jobs?.migrate?.needs
    const needsList = Array.isArray(migrateNeeds)
      ? migrateNeeds
      : migrateNeeds
        ? [migrateNeeds]
        : []
    expect(needsList).toContain('prepare')
  })
})
