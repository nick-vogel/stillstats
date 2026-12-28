// The release workflow pipes GitHub's check-runs answer into this command, so these tests hold
// what the workflow relies on: exit code 0 on a passing staging migration, and exit code 1 with a
// message on stderr on a refusal or an empty answer.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

const cli = fileURLToPath(new URL('../src/staging-migration-check-cli.ts', import.meta.url))
const checkName = 'Migrate the staging database'

interface Run {
  code: number
  stdout: string
  stderr: string
}

function stagingMigrationCheck(args: string[], stdin: string): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], { stdio: ['pipe', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })
    child.on('error', reject)
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr })
    })
    child.stdin.end(stdin)
  })
}

describe('the staging migration check command', () => {
  test('a passing staging migration exits 0', async () => {
    const answer = JSON.stringify({
      total_count: 1,
      check_runs: [
        {
          name: checkName,
          status: 'completed',
          conclusion: 'success',
          html_url: 'https://github.com/example/repo/actions/runs/100/job/1',
          app: { slug: 'github-actions' },
        },
      ],
    })

    const run = await stagingMigrationCheck(['--check-name', checkName], answer)

    expect(run.code).toBe(0)
    expect(run.stderr).toBe('')
  })

  test('a refused staging migration exits 1 with a message on stderr', async () => {
    const answer = JSON.stringify({
      total_count: 1,
      check_runs: [
        {
          name: checkName,
          status: 'completed',
          conclusion: 'failure',
          html_url: 'https://github.com/example/repo/actions/runs/101/job/2',
          app: { slug: 'github-actions' },
        },
      ],
    })

    const run = await stagingMigrationCheck(['--check-name', checkName], answer)

    expect(run.code).toBe(1)
    expect(run.stdout).toBe('')
    expect(run.stderr.trim().length).toBeGreaterThan(0)
  })

  test('an empty stdin exits 1 with a message on stderr', async () => {
    const run = await stagingMigrationCheck(['--check-name', checkName], '')

    expect(run.code).toBe(1)
    expect(run.stdout).toBe('')
    expect(run.stderr.trim().length).toBeGreaterThan(0)
  })
})
