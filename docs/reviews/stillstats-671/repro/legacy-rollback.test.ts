// Limits: local tags, the older worker entry point with current dependencies, and the test
// Postgres. Stand in for the API, registry and tag fetches, not the worker check. Confirm the
// actual container identities during a rollback in Dokploy.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { expect, test, vi } from 'vitest'
import { databaseUrls } from '../../../../packages/database/test/harness.ts'
import { deploymentOf } from '../../../../packages/releases/src/deployment.ts'

test('an unchanged legacy worker cannot certify a rollback to another legacy version', async () => {
  const target = '2026.12.26'
  const previous = `${target}.1`
  const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
  const commit = git('rev-parse', `refs/tags/${target}^{commit}`)
  const { app, migrator } = databaseUrls()
  const env = {
    PATH: process.env.PATH,
    STILLSTATS_ENVIRONMENT: 'production',
    DATABASE_URL: app,
    GOOGLE_CLIENT_ID: 'smoke',
    GOOGLE_CLIENT_SECRET: 'smoke',
    TOKEN_ENCRYPTION_KEYS: `1:${randomBytes(32).toString('base64')}`,
    DELETION_LOG_KEY: randomBytes(32).toString('base64'),
  }
  expect(deploymentOf(env).version).toBe(previous)
  const source = git('show', `refs/tags/${previous}:apps/worker/src/worker.ts`)
  const worker = spawn(process.execPath, ['--input-type=module-typescript', '-e', source], {
    cwd: 'apps/worker/src',
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  let log = ''
  worker.stdout.on('data', (chunk) => {
    log += chunk
  })
  try {
    await vi.waitFor(() => expect(log).toContain('Job worker started'), { timeout: 15_000 })
    const steps = JSON.parse(
      execFileSync(
        'ruby',
        [
          '-ryaml',
          '-rjson',
          '-e',
          `j = YAML.safe_load_file('.github/workflows/rollback.yml').fetch('jobs')
         puts JSON.generate(j.values_at('check','rollback').flat_map { |job| job.fetch('steps') })`,
        ],
        { encoding: 'utf8' },
      ),
    ) as { id?: string; run?: string; name?: string; if?: string }[]
    const inputs = `
      git() {
        if [[ $1 == fetch ]]; then return 0; fi
        if [[ $1 == cat-file && $3 == 2026.12.27:* ]]; then
          command git cat-file -e "HEAD:\${3#*:}"
        else
          command git "$@"
        fi
      }
      curl() { echo "$ANSWER"; }
      docker() {
        while [[ $# -gt 0 && $1 != pnpm ]]; do shift; done
        [[ $# -gt 0 ]] || exit 2
        "$@"
      }
    `
    function run(step: (typeof steps)[number] | undefined, answer: string, mode = '') {
      if (!step?.run || step.if) throw new Error('Expected an unconditional shell step')
      return spawnSync('bash', ['-e', '-c', inputs + step.run], {
        env: {
          PATH: env.PATH,
          VERSION: target,
          COMMIT: commit,
          GITHUB_OUTPUT: '/dev/stdout',
          ANSWER: answer,
          WORKER_CHECK: mode,
          MIGRATION_DATABASE_URL: migrator,
        },
        encoding: 'utf8',
        timeout: 50_000,
      })
    }
    const before = JSON.stringify({ version: '2026.12.27' })
    const after = JSON.stringify({ version: target, commit: commit.slice(0, 7) })
    expect(
      run(
        steps.find((s) => s.id === 'rule'),
        before,
      ).status,
    ).toBe(0)
    const choice = run(
      steps.find((s) => s.id === 'worker'),
      before,
    )
    expect(choice.status).toBe(0)
    const mode = choice.stdout.match(/^worker-check=(.+)$/m)?.[1]
    expect(mode).toBeTruthy()
    expect(
      run(
        steps.find((s) => s.name?.startsWith('Check that the API')),
        after,
      ).status,
    ).toBe(0)
    const verdict = run(
      steps.find((s) => s.name?.startsWith('Check that the worker')),
      after,
      mode,
    )
    expect(worker.exitCode).toBeNull()
    expect(worker.signalCode).toBeNull()
    console.log({ previous, target, mode, status: verdict.status, output: verdict.stdout.trim() })
    expect(verdict.status).toBe(1)
    expect(verdict.stdout + verdict.stderr).toContain('::error::')
  } finally {
    if (worker.exitCode === null && worker.signalCode === null) {
      const exit = once(worker, 'exit')
      worker.kill('SIGKILL')
      await exit
    }
  }
})
