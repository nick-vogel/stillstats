// Limits: seeds a connected channel through flows.ts against Postgres and fake-google with a
// controlled test clock; verifies that accessTokenExpiresAt tracks tx.now, not wall clock.
import { describe, expect } from 'vitest'
import { seedChannel, signIn } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { test } from '../../../../packages/database/test/harness.ts'

const creator = { sub: '9942101', email: 'repro-421-clock@example.com', name: 'Clock Repro' }

describe('Finding 2: seedChannel sets accessTokenExpiresAt relative to tx.now', () => {
  test('advancing a past fake clock by 1 hour expires the seeded token and triggers refresh', async ({
    web,
    clock,
  }) => {
    clock.set(new Date('2026-10-07T19:00:00Z'))
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    api.google.setChannel('UC-repro-421-clock', { uploads: [] })
    const channelId = await seedChannel(api, browser, 'UC-repro-421-clock')

    clock.advance(60 * 60 * 1000)
    api.google.failTokenEndpoint(503)

    const response = await browser.fetch(`/api/channels/${channelId}/videos`)
    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({ refusal: 'google_failed' })
  })

  test('a future fake clock does not start with an already-expired seeded token', async ({
    web,
    clock,
  }) => {
    clock.set(new Date('2027-06-01T12:00:00Z'))
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    api.google.setChannel('UC-repro-421-future', { uploads: [] })
    const channelId = await seedChannel(api, browser, 'UC-repro-421-future')

    api.google.failTokenEndpoint(503)

    const response = await browser.fetch(`/api/channels/${channelId}/videos`)
    expect(response.status).toBe(200)
  })
})
