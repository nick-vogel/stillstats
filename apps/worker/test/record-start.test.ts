// Limits: these run the record inside the test's transaction. That the worker's entry process
// calls it once its jobs run is in CI's smoke run of the images.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { type WorkerDatabase, workerStart } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { recordingReporter } from '@creator-analytics/reporter'
import { describe, expect } from 'vitest'
import { recordStart } from '../src/record-start.ts'

const readStarts = (worker: WorkerDatabase) =>
  worker.asSystem((scope) =>
    scope.sql
      .select({ version: workerStart.version, startedAt: workerStart.startedAt })
      .from(workerStart),
  )

describe("the worker's record of its start", () => {
  test('holds the version it runs and the time', async ({ worker, clock }) => {
    const startedAt = new Date('2026-12-27T12:00:00.000Z')
    clock.set(startedAt)
    const reporter = recordingReporter()

    await recordStart(worker, '2026.12.27', reporter)

    expect(await readStarts(worker)).toEqual([{ version: '2026.12.27', startedAt }])
    expect(reporter.reports).toEqual([])
  })

  test('is left out by a build that holds no release', async ({ worker }) => {
    const reporter = recordingReporter()
    await recordStart(worker, '2026.12.27', reporter)

    await recordStart(worker, null, reporter)

    expect(await readStarts(worker)).toMatchObject([{ version: '2026.12.27' }])
    expect(reporter.reports).toEqual([])
  })

  test('reports a write that fails and lets the worker run on', async ({ worker }) => {
    const reporter = recordingReporter()
    const failure = new Error('connection terminated')
    const down: WorkerDatabase = { ...worker, asSystem: () => Promise.reject(failure) }

    await recordStart(down, '2026.12.27', reporter)

    expect(reporter.reports).toMatchObject([{ error: failure }])
  })
})

// The rollback skips its check of the worker when the version it goes back to is from before the
// record. It tells by this file, so a rename would skip the check for every later version.
test('the file the rollback workflow looks for in a version is the one that records a start', () => {
  const root = new URL('../../../', import.meta.url)
  const workflow = readFileSync(new URL('.github/workflows/rollback.yml', root), 'utf8')
  const [, path = 'none'] = workflow.match(/"\$VERSION:([^"]+)"/) ?? []

  expect(existsSync(new URL(path, root))).toBe(true)
  expect(fileURLToPath(new URL(path, root))).toBe(
    fileURLToPath(new URL('../src/record-start.ts', import.meta.url)),
  )
})
