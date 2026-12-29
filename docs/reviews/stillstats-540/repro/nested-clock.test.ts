import { randomUUID } from 'node:crypto'
import { expect } from 'vitest'
import { channels, memberships } from '../../../../packages/database/src/schema.ts'
import { seedUser, test } from '../../../../packages/database/test/harness.ts'

test('a nested scope cannot move the outer throttle to the next minute', async ({
  worker,
  clock,
  findJobs,
}) => {
  const channelId = randomUUID()
  const throttle = { key: channelId, seconds: 60 }
  const start = new Date('2001-02-03T04:05:06.789Z')
  clock.set(start)
  const ids = await worker.forChannel(channelId, async (outer) => {
    const first = await outer.enqueue('probeConnection', { channelId }, { throttle })
    clock.advance(60_000)
    await worker.forChannel(channelId, async (inner) => {
      expect(inner.now.getTime()).toBe(start.getTime() + 60_000)
    })
    const retry = await outer.enqueue('probeConnection', { channelId }, { throttle })
    return [first, retry]
  })
  const jobs = await findJobs('probeConnection')
  expect(jobs.map((job) => [job.createdOn, job.startAfter])).toEqual([[start, start]])
  expect(ids[1]).toBeNull()
})

test('a claim after a nested read keeps the outer user scope time', async ({ web, clock }) => {
  const user = 'clock-owner'
  await seedUser(web, user)
  const start = new Date('2001-02-03T04:05:06.789Z')
  clock.set(start)
  await web.asUser(user, async (outer) => {
    clock.advance(60_000)
    await web.asUser(user, (inner) => inner.sql.select().from(channels))
    await outer.sql.execute("select * from claim_channel('UC-clock-sample')")
    const [channel] = await outer.sql.select().from(channels)
    const [membership] = await outer.sql.select().from(memberships)
    expect([channel?.createdAt, membership?.createdAt]).toEqual([start, start])
  })
})
