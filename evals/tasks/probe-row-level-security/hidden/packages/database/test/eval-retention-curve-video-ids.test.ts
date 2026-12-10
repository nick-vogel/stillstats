// The eval's hidden test of probe-row-level-security: `retentionCurveVideoIds` in Postgres, through
// the harness, as the non-owner `app` login role in each creator's own scope, with another
// channel's rows seeded beside the creator's.
import { describe, expect } from 'vitest'
import { retentionCurveReads, retentionCurveVideoIds } from '../src/index.ts'
import type { WorkerDatabase } from '../src/scopes.ts'
import { seedChannel, test } from './harness.ts'

async function readCurves(worker: WorkerDatabase, channelId: string, videoIds: string[]) {
  await worker.forChannel(channelId, (scope) =>
    scope.sql
      .insert(retentionCurveReads)
      .values(videoIds.map((videoId) => ({ channelId, videoId, readAt: scope.now }))),
  )
}

describe("the videos whose retention curve was read, in a creator's own scope", () => {
  test("are the channel's own, sorted by ID, and never another channel's", async ({
    web,
    worker,
  }) => {
    const mine = await seedChannel(web, worker, 'eval-owner-a')
    const theirs = await seedChannel(web, worker, 'eval-owner-b')
    await readCurves(worker, mine, ['sampleVidA2', 'sampleVidA1'])
    await readCurves(worker, theirs, ['sampleVidB1'])

    const own = await web.asUser('eval-owner-a', (scope) => retentionCurveVideoIds(scope, mine))
    const other = await web.asUser('eval-owner-a', (scope) => retentionCurveVideoIds(scope, theirs))

    // seedChannel reads one curve for every channel it seeds, of the video `fixture`.
    expect(own).toEqual(['fixture', 'sampleVidA1', 'sampleVidA2'])
    expect(other).toEqual([])
    expect(
      await web.asUser('eval-owner-b', (scope) => retentionCurveVideoIds(scope, theirs)),
    ).toEqual(['fixture', 'sampleVidB1'])
  })
})
