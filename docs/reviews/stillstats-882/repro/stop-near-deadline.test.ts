import { setTimeout as sleep } from 'node:timers/promises'
import { describe, expect, onTestFinished, test } from 'vitest'
import pg from '../../../../apps/worker/node_modules/pg/lib/index.js'
import { stopWorker } from '../../../../apps/worker/src/stop.ts'
import { startJobRunner } from '../../../../packages/database/src/index.ts'
import { databaseUrls } from '../../../../packages/database/test/harness.ts'
import { createLogger } from '../../../../packages/reporter/src/index.ts'

describe('finding 1: stopWorker misclassifies a completed job when boss.stop() overhead crosses waitMs', () => {
  test('closes the pool with no warning or exit(1) when the job finishes before waitMs and registrar.stop() finishes after', async () => {
    const pool = new pg.Pool({ connectionString: databaseUrls().app })
    const origQuery = pool.query.bind(pool)
    pool.query = ((text: unknown, values?: unknown) => {
      if (typeof text === 'string' && text.includes('instance')) {
        return sleep(150).then(() => origQuery(text as never, values as never))
      }
      return origQuery(text as never, values as never)
    }) as typeof pool.query

    const reader = new pg.Pool({ connectionString: databaseUrls().app })
    const boss = await startJobRunner(pool, { supervise: true, schedule: true })
    const id = await boss.send('feedbackRetention', {})
    const started = Promise.withResolvers<void>()
    let finish = () => {}
    const finished = new Promise<void>((resolve) => {
      finish = resolve
    })
    await boss.work('feedbackRetention', async () => {
      const client = await pool.connect()
      started.resolve()
      await finished
      client.release()
    })
    onTestFinished(async () => {
      finish()
      await boss.stop({ graceful: false })
      await reader.query('delete from pgboss.job where id = $1', [id])
      await reader.end()
      if (!pool.ended) await pool.end()
    })
    await started.promise

    const lines: string[] = []
    const exits: number[] = []
    const logger = createLogger((_level, line) => lines.push(line))

    const stop = stopWorker(boss, pool, logger, {
      waitMs: 1_000,
      exit: (code) => exits.push(code),
    })
    await sleep(900)
    finish()
    await stop

    const state = (await reader.query('select state from pgboss.job where id = $1', [id])).rows[0]
      ?.state
    expect(state).toBe('completed')
    expect({ lines, exits, poolEnded: pool.ended }).toEqual({
      lines: [],
      exits: [],
      poolEnded: true,
    })
  })
})
