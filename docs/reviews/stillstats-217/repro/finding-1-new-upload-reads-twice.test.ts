// Limits: this stands in for Google with packages/fake-google, so it counts the Analytics queries a
// load sends and never what they cost on Google's side or how long they take. Nick reading his own
// channel on the deployed product, the day after an upload, shows the real second wait.
//
// Pre-PR review 1, finding 1. Run from the repository root:
//   ./node_modules/.bin/vitest run --config docs/reviews/stillstats-217/repro/review-1.vitest.config.ts finding-1

import { describe, expect } from 'vitest'
import { channelsOf, connect, signIn } from '../../../../apps/api/test/flows.ts'
import { type StartedApi, startApi } from '../../../../apps/api/test/start-api.ts'
import { test } from '../../../../packages/database/test/harness.ts'
import type { FakeUpload } from '../../../../packages/fake-google/src/index.ts'

const youtubeChannelId = 'UC-review-217-twice'
const noonToday = new Date('2026-10-07T19:00:00Z')
const hourMs = 60 * 60 * 1000

function upload(n: number): FakeUpload {
  return {
    videoId: `twice-${n}`,
    title: `Twice ${n}`,
    publishedAt: new Date(Date.UTC(2026, 8, n, 15)).toISOString(),
    duration: 'PT2M',
  }
}

function setUploads(api: StartedApi, uploads: FakeUpload[]) {
  api.google.setChannel(youtubeChannelId, { createdAt: '2020-01-01T00:00:00Z', uploads })
}

/**
 * The Analytics queries of a first video list, and of the two video lists 7 hours later together,
 * the channel holding `uploadsLater` by then.
 */
async function analyticsQueriesOf(
  api: StartedApi,
  clock: { advance(ms: number): void },
  creator: { sub: string; email: string; name: string },
  uploadsLater: FakeUpload[],
) {
  const browser = await signIn(api, creator)
  api.google.pickChannel(youtubeChannelId)
  setUploads(api, [upload(1)])
  await connect(browser)
  const { channels } = await channelsOf(browser)
  const channelId = channels[0]?.id
  if (!channelId) throw new Error('expected a connected channel')
  const path = `/api/channels/${channelId}/videos?window=lifetime`

  const start = api.google.analyticsRequests.length
  expect((await browser.fetch(path)).status).toBe(200)
  const first = api.google.analyticsRequests.length - start

  setUploads(api, uploadsLater)
  clock.advance(7 * hourMs)
  const before = api.google.analyticsRequests.length
  expect((await browser.fetch(path)).status).toBe(200)
  await api.gateway.refreshesSettled()
  expect((await browser.fetch(path)).status).toBe(200)
  return { first, later: api.google.analyticsRequests.length - before }
}

describe('two video lists 7 hours after the first send the Analytics queries of one', () => {
  test('when the channel holds the same uploads', async ({ web, clock }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const creator = { sub: '3217101', email: 'review-217-same@example.com', name: 'Review Same' }

    const { first, later } = await analyticsQueriesOf(api, clock, creator, [upload(1)])

    expect(first).toBeGreaterThan(0)
    expect(later).toBe(first)
  })

  test('when the channel gained one upload in between', async ({ web, clock }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const creator = { sub: '3217102', email: 'review-217-new@example.com', name: 'Review New' }

    const { first, later } = await analyticsQueriesOf(api, clock, creator, [upload(1), upload(2)])

    expect(first).toBeGreaterThan(0)
    expect(later).toBe(first)
  })
})
