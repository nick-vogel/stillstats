// Limits: the fake Stripe server releases a schedule and sends nothing by itself, so these tests
// choose when its event lands, and say nothing of how often Stripe's lands there. They commit, on
// connections of their own, so they have a database of their own.
import { randomUUID } from 'node:crypto'
import type { BlockRemovalPreviewAnswer } from '@creator-analytics/api-types'
import { openWebDatabase, type WebDatabase } from '@creator-analytics/database'
import { type MigrationDatabase, migrationDatabase } from '@creator-analytics/database/testing'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { entitlementsOf, seedChannel, signIn, userIdOf } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'
import {
  deliverStripeEvent,
  fakeStripeOf,
  scheduleReleasedEvent,
  seedStripeSubscription,
  subscriptionUpdatedEvent,
  testBilling,
} from '../test/stripe.ts'

const owner = { sub: '977790', email: 'keep-race@example.com', name: 'A Keeping Owner' }
const removalPath = '/api/me/block-removal'

let database: MigrationDatabase
beforeAll(async () => {
  database = await migrationDatabase('keep_block_race')
}, 60_000)
afterAll(async () => {
  await database?.drop()
})

/**
 * The database, with a control that runs `meanwhile` before the first raw statement of the next user
 * scope opened once Stripe has released a schedule: the scope that records a "Keep the block". A
 * read made with the query builder before it passes, so a check made by one is overtaken.
 */
function interposed(web: WebDatabase, released: () => boolean) {
  let meanwhile: (() => Promise<void>) | null = null
  const asUser: WebDatabase['asUser'] = (userId, work) =>
    web.asUser(userId, (tx) => {
      if (!meanwhile || !released()) return work(tx)
      const execute = tx.sql.execute.bind(tx.sql)
      const run = meanwhile
      meanwhile = null
      let ran = false
      tx.sql.execute = (async (...args: Parameters<typeof execute>) => {
        if (!ran) {
          ran = true
          await run()
        }
        return execute(...args)
      }) as typeof execute
      return work(tx)
    })
  return {
    web: { ...web, asUser },
    duringKeep(work: () => Promise<void>) {
      meanwhile = work
    },
    pending: () => meanwhile !== null,
  }
}

test('a "Keep the block" in flight leaves alone a removal made since on another connection (stillstats#57)', async () => {
  await database.asApp(async (pool) => {
    const jobs = { send: async () => randomUUID(), count: async () => 0 }
    const race = interposed(await openWebDatabase(pool, { jobs }), () =>
      stripe.scheduleRequests.some(({ action }) => action === 'release'),
    )
    const api = await startApi(race.web, { billing: testBilling })
    const stripe = fakeStripeOf(api)
    const browser = await signIn(api, owner)
    const userId = await userIdOf(race.web, owner.email)
    seedStripeSubscription(stripe, { userId, quantity: 2 })
    for (let n = 0; n < 6; n++) await seedChannel(api, browser, `UC-keep-race-${n}`)
    await deliverStripeEvent(api, subscriptionUpdatedEvent({ userId, quantity: 2 }))
    const previewed = await browser.fetch(removalPath)
    const preview = (await previewed.json()) as BlockRemovalPreviewAnswer
    expect(preview.channels).toHaveLength(6)
    const remove = async (leaving: string[]) => {
      const answer = await browser.postJson(removalPath, { blocks: 1, leaving })
      expect(answer.status).toBe(200)
      return stripe.scheduleRequests.findLast(({ action }) => action === 'update')?.schedule ?? ''
    }
    const released = await remove(preview.channels.slice(0, 2))
    const chosen = preview.channels.slice(4)
    race.duringKeep(async () => {
      const cleared = await deliverStripeEvent(api, scheduleReleasedEvent(released))
      expect(cleared.status).toBe(200)
      await remove(chosen)
    })

    expect((await browser.fetch(removalPath, { method: 'DELETE' })).status).toBe(200)

    expect(race.pending()).toBe(false)
    const answer = await entitlementsOf(browser)
    expect(answer.removal?.blocks).toBe(1)
    const leaving = answer.channels.filter(({ leavesAt }) => leavesAt !== null)
    expect(leaving.map(({ channelId }) => channelId).sort()).toEqual([...chosen].sort())
  })
}, 30_000)
