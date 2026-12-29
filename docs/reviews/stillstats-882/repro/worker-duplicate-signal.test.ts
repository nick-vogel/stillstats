import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, onTestFinished, test } from 'vitest'
import { databaseUrls } from '../../../../packages/database/test/harness.ts'

const entry = fileURLToPath(new URL('../../../../apps/worker/src/worker.ts', import.meta.url))

describe('finding 2: duplicate stop signals on worker.ts', () => {
  test('SIGTERM followed by SIGINT exits 0 without calling pool.end() twice', async () => {
    const child = spawn(process.execPath, [entry], {
      env: {
        PATH: process.env.PATH ?? '',
        STILLSTATS_ENVIRONMENT: 'production',
        DATABASE_URL: databaseUrls().app,
        DELETION_LOG_KEY: randomBytes(32).toString('base64'),
        GOOGLE_CLIENT_ID: 'test',
        GOOGLE_CLIENT_SECRET: 'test',
        TOKEN_ENCRYPTION_KEYS: `1:${randomBytes(32).toString('base64')}`,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = ''
    let err = ''
    const ready = Promise.withResolvers<void>()
    child.stdout.on('data', (chunk) => {
      out += chunk.toString()
      if (out.includes('Job worker started')) ready.resolve()
    })
    child.stderr.on('data', (chunk) => {
      err += chunk.toString()
    })
    onTestFinished(() => {
      if (child.exitCode === null) child.kill('SIGKILL')
    })

    await Promise.race([
      ready.promise,
      sleep(15_000).then(() => {
        throw new Error(`worker did not start: out=${out} err=${err}`)
      }),
    ])

    child.kill('SIGTERM')
    child.kill('SIGINT')
    const [code, signal] = await Promise.race([
      once(child, 'exit'),
      sleep(5_000).then(() => ['HUNG', null] as const),
    ])

    expect({ code, signal, err }).toEqual({ code: 0, signal: null, err: '' })
  })
})
