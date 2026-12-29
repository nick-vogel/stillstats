// Limits: these run the rollback workflow's own shell steps with git, curl and docker replaced. No
// registry, tailnet or deploy is touched, and what the check itself sees is in
// packages/database/test/running-worker-check.test.ts.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'

const root = new URL('../../../', import.meta.url)
const marker = 'packages/database/src/worker-session.ts'

interface Step {
  id?: string
  name?: string
  if?: string
  run?: string
}
const { jobs } = parse(readFileSync(new URL('.github/workflows/rollback.yml', root), 'utf8')) as {
  jobs: Record<'check' | 'rollback', { steps: Step[] }>
}
const chooses = jobs.check.steps.find((step) => step.id === 'worker')
const checks = jobs.rollback.steps.at(-1)

/** Runs a step's script as a runner does, with the commands it calls replaced by `stubs`. */
function runStep(step: Step | undefined, stubs: string, env: Record<string, string>) {
  // Linux cannot open /dev/stdout again on the socket Node gives a child, and can on a pipe.
  const script = `set -o pipefail\n${stubs}\n(\n${step?.run}\n) | cat`
  const { status, stdout, stderr } = spawnSync('bash', ['-e', '-c', script], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '',
      VERSION: '2026.12.26',
      GITHUB_OUTPUT: '/dev/stdout',
      ...env,
    },
  })
  return { status, output: stdout + stderr }
}

/** A repository whose version holds the file or not, behind an API of a newer version. */
const gitThat = ({ holdsFile = false, fetches = true }) => `
  git() {
    if [ "$1" = fetch ]; then return ${fetches ? 0 : 128}; fi
    [ "$*" = "cat-file -e 2026.12.27:${marker}" ] || ${holdsFile}
  }
  curl() { echo '{"version":"2026.12.27"}'; }`

/** What the last step does with the choice the first one made. */
function rollBack(holdsFile: boolean) {
  const chosen = runStep(chooses, gitThat({ holdsFile }), {})
  expect(chosen).toEqual({ status: 0, output: `names-worker=${holdsFile}\n` })
  return runStep(checks, 'docker() { echo "docker $*"; }', {
    NAMES_WORKER: String(holdsFile),
    API_IMAGE: 'api',
    GITHUB_SHA: 'abc',
  })
}

describe("the rollback workflow's check of the worker", () => {
  test('asks for the version, when its worker names it', () => {
    const { status, output } = rollBack(true)

    expect(status).toBe(0)
    expect(output).toMatch(/^docker run .* running-worker-check --version 2026\.12\.26$/m)
  })

  test('fails and asks for a check by hand when its worker names no version, whatever version the API ran', () => {
    const { status, output } = rollBack(false)

    expect(status).toBe(1)
    expect(output).toMatch(/^::error::.*2026\.12\.26/)
    expect(output).not.toContain('docker')
  })

  test('stops before any deploy when the version cannot be fetched', () => {
    expect(runStep(chooses, gitThat({ fetches: false }), {}).status).not.toBe(0)
  })

  // A rename would send every later version to a check by hand.
  test('looks for the file that names the worker', () => {
    expect(chooses?.run).toContain(marker)
    expect(existsSync(new URL(marker, root))).toBe(true)
  })
})
