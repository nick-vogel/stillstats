// Adversarial repro for stillstats#392, finding 3: the request timing writer under the API
// server's own logger and reporter.
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-392/repro/vitest.config.ts --root . writer-log
import { describe, expect } from 'vitest'
import { createRequestTimingWriter } from '../../../../apps/api/src/request-timing.ts'
import type { WebDatabase } from '../../../../packages/database/src/index.ts'
import { test } from '../../../../packages/database/test/harness.ts'
import { createLogger, errorTrackingReporter } from '../../../../packages/reporter/src/index.ts'

describe('the request timing writer, attacked (stillstats#392)', () => {
  test.for([50, 1000])(
    'a flush of %i rows that Postgres refuses writes one error line, as the server builds its logger and reporter',
    async (rowCount, { web }) => {
      const lines: { level: string; line: string }[] = []
      // As apps/api/src/server.ts builds them: the reporter writes each report to the same logger.
      const logger = createLogger((level, line) => lines.push({ level, line }))
      const reporter = errorTrackingReporter(logger)
      // The real insert, refused by Postgres: the admin scope holds no insert policy on the table.
      const refusing: Pick<WebDatabase, 'asAnonymous'> = {
        asAnonymous: (work) => web.asAdmin('break-writer', work as never),
      }
      const writer = createRequestTimingWriter({
        database: refusing,
        reporter,
        logger,
        flushIntervalMs: 3_600_000,
        batchSize: 5_000,
        maxBuffered: 5_000,
      })
      try {
        for (let i = 0; i < rowCount; i++) {
          writer.record({
            finishedAt: new Date('2026-12-10T12:00:00.000Z'),
            method: 'GET',
            route: '/api/channels/:channelId/videos',
            status: 200,
            totalMs: 142.3 + i,
            reads: [
              { name: 'uploads', cache: 'hit', googleMs: 0, databaseMs: 3.5 },
              { name: 'videoMetrics', cache: 'miss', googleMs: 120.1, databaseMs: 4.2 },
            ],
          })
        }
        await writer.settled()
      } finally {
        await writer.close()
      }

      const errorLines = lines.filter(({ level }) => level === 'error')
      console.log(
        `rows=${rowCount} error lines=${errorLines.length} bytes each=${errorLines.map(({ line }) => Buffer.byteLength(line)).join(',')}`,
      )
      expect(errorLines.map(({ line }) => JSON.parse(line))).toEqual([
        expect.objectContaining({
          message: 'Request timings could not be saved',
          context: { timingRows: String(rowCount) },
        }),
      ])
    },
  )
})
