// @vitest-environment happy-dom
// Limits: the tests that name a screen render App in happy-dom against a fake API (`fake-api.ts`), which lays
// nothing out, so they count a placeholder's rows and read its text, and measure no height: the
// browser walk (`pnpm test:browser`) measures the tops in Chrome.
import type { ListedChannel } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { Card } from './cards.ts'
import {
  type FakeApi,
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'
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

const noRevenue = {
  estimatedRevenue: 0,
  estimatedAdRevenue: 0,
  estimatedRedPartnerRevenue: 0,
  noFormatRevenue: 0,
  everyFormatRevenue: 0,
  currency: 'USD',
} as const

describe('whether the page expects the channel to report revenue (stillstats#366)', () => {
  test('before an answer, with its revenue consent, and while the channel list is read', () => {
    expect(revenueExpectedFor(null)).toBe(true)
    expect(revenueExpectedFor(consentedChannel('c-unanswered'))).toBe(true)
    expect(revenueExpectedFor({ ...fakeChannel, id: 'c-unconsented' })).toBe(false)
  })

  test('not once a summary reported none, and again once one reported some, which a window with none does not undo', () => {
    const channel = consentedChannel('c-answered')
    const none = { label: 'Estimated revenue', text: 'YouTube reports no revenue.', message: true }
    const some = { label: 'Estimated revenue', text: '$1.50' }
    const expectedAfter = (card: Card) => {
      rememberRevenueOf(channel.id, card)
      return revenueExpectedFor(channel)
    }

    expect(expectedAfter(none as Card)).toBe(false)
    expect(expectedAfter(some)).toBe(true)
    expect(expectedAfter(none as Card)).toBe(true)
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

/** The revenue card's place in the summary's placeholder, or its landed card. */
function revenuePlaceIn(container: HTMLElement): HTMLElement | null {
  return container.querySelector('.summary-grid > [data-card-type="revenue"]')
}

/** Loads the summary at `address` with its read held, then lands it: the revenue card's place both times. */
async function revenueHeldThenLanded(api: FakeApi, address = '') {
  rendered?.unmount()
  const read = api.hold(`GET /api/channels/${fakeChannel.id}/summary`)
  rendered = await renderApp(address)
  const { container } = rendered
  if (!container.querySelector('.placeholders')) throw new Error('No placeholder on view')
  const place = revenuePlaceIn(container)
  const held = {
    text: place?.textContent,
    // A press or the Tab key reaches no button of the place.
    reachable: [...(place?.querySelectorAll('button') ?? [])].some(
      (each) => !each.closest('[inert]'),
    ),
  }
  const heldChangeLines = place?.querySelectorAll('.card-change').length
  await act(async () => read.release())
  await settle()
  if (container.querySelector('.placeholders')) throw new Error('The summary never landed')
  return { held, heldChangeLines, landed: revenuePlaceIn(container)?.textContent }
}

describe("the place of the revenue card's sentence on the summary (stillstats#309)", () => {
  test('on a channel without revenue consent, the place holds the sentence and the button that land, which nothing can press yet', async () => {
    const { held, landed } = await revenueHeldThenLanded(installFakeApi())

    expect(landed).toBe('Estimated revenueRevenue needs your consent.Give revenue consent')
    expect(held).toEqual({ text: landed, reachable: false })
  })

  test("once a summary landed with no revenue in range, the next window's place holds that sentence", async () => {
    const api = installFakeApi()
    api.channels = [consentedChannel(fakeChannel.id)]
    api.summaryRevenue = noRevenue
    await revenueHeldThenLanded(api, '?window=last7')

    const { held, landed } = await revenueHeldThenLanded(api, '?window=last90')

    expect(landed).toMatch(/^Estimated revenueYouTube reports no revenue for this date range\./)
    expect(held.text).toBe(landed)
  })

  test('on a channel outside the YouTube Partner Program, once a summary said so, the place holds that sentence', async () => {
    const api = installFakeApi()
    api.channels = [consentedChannel(fakeChannel.id)]
    api.summaryRevenue = { refusal: 'not_monetized' }
    await revenueHeldThenLanded(api, '?window=last7')

    const { held, landed } = await revenueHeldThenLanded(api, '?window=last90')

    expect(landed).toMatch(/^Estimated revenueThis channel is not in the YouTube Partner Program/)
    expect(held.text).toBe(landed)
  })

  test.each([
    { landedWith: true, now: false },
    { landedWith: true, now: true },
    { landedWith: false, now: true },
    { landedWith: false, now: false },
  ])(
    'the place holds a change line only while the change switch is on: on when the card landed $landedWith, on now $now (stillstats#817)',
    async ({ landedWith, now }) => {
      const api = installFakeApi()
      api.channels = [consentedChannel(fakeChannel.id)]
      api.summaryRevenue = noRevenue
      // A landed card holds the empty line only where the answer carries an earlier range.
      api.summaryEarlier = {
        from: '2026-08-10',
        to: '2026-09-06',
        totals: {
          engagedViews: 1000,
          views: 1200,
          estimatedMinutesWatched: 600,
          subscribersGained: 40,
          averageViewDuration: 200,
          revenue: { estimatedRevenue: 0, currency: 'USD' },
        },
      }
      api.preferences = { ...api.preferences, compareToEarlierRange: landedWith }
      await revenueHeldThenLanded(api, '?window=last7')
      api.preferences = { ...api.preferences, compareToEarlierRange: now }

      const { held, heldChangeLines, landed } = await revenueHeldThenLanded(api, '?window=last90')

      expect(landed).toMatch(/^Estimated revenueYouTube reports no revenue for this date range\./)
      expect(held.text).toBe(landed)
      expect(heldChangeLines).toBe(now ? 1 : 0)
    },
  )
})
