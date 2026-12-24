// @vitest-environment happy-dom
// Limits: the last test renders App in happy-dom against a fake API (`fake-api.ts`), which lays
// nothing out, so it counts the rows a video's placeholder holds above the charts and reads no
// height: the browser walk (`pnpm test:browser`) measures the charts' top in Chrome.
import type { ListedChannel } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { fakeChannel, installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'
import { rememberRevenueOf, revenueExpectedFor } from './reported-revenue.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
})

const consentedChannel = (id: string): ListedChannel => ({
  ...fakeChannel,
  id,
  revenueConsentedAt: '2026-10-01T00:00:00.000Z',
})

describe('whether the page expects the channel to report revenue (stillstats#366)', () => {
  test('before an answer, with its revenue consent, and while the channel list is read', () => {
    expect(revenueExpectedFor(null)).toBe(true)
    expect(revenueExpectedFor(consentedChannel('c-unanswered'))).toBe(true)
    expect(revenueExpectedFor({ ...fakeChannel, id: 'c-unconsented' })).toBe(false)
  })

  test('not once a summary reported none, and again once one reported some, which a window with none does not undo', () => {
    const channel = consentedChannel('c-answered')
    const expectedAfter = (...amounts: number[]) => {
      rememberRevenueOf(
        channel.id,
        amounts.map((estimatedRevenue) => ({ estimatedRevenue })),
      )
      return revenueExpectedFor(channel)
    }

    expect(expectedAfter(0, 0)).toBe(false)
    expect(expectedAfter(0, 1.5)).toBe(true)
    expect(expectedAfter(0, 0)).toBe(true)
  })

  test("a video opened after a summary that reported no revenue holds no currency note's place, as none lands", async () => {
    const api = installFakeApi()
    api.channels = [consentedChannel(fakeChannel.id)]
    rendered = await renderApp('')
    rendered.unmount()
    const reads = [1, 2].map(() => api.hold(`GET /api/channels/${fakeChannel.id}/videos/video-1`))
    rendered = await renderApp('videos/video-1')
    const { container } = rendered
    const notesIn = (sections: string) => container.querySelectorAll(`${sections} > .note`).length
    const cardsIn = (sections: string) =>
      container.querySelector(`${sections} > .cards`)?.childElementCount
    const held = { cards: cardsIn('.placeholders'), notes: notesIn('.placeholders') }

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

    expect(cardsIn('.video-detail-sections')).toBeGreaterThan(0)
    expect(notesIn('.video-detail-sections')).toBe(0)
    expect(held.cards).toBeGreaterThan(0)
    expect(held.notes).toBe(0)
  })
})
