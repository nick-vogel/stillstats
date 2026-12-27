// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), which lays nothing
// out, so they count the placeholder's places and what lands and read no height: the browser walk
// (`pnpm test:browser`) measures the tops in Chrome. Each test loads the modules afresh, as a page
// load does: the page remembers what a channel's answers told it (`stored-history.ts`,
// `reported-revenue.ts`), so after another test's answer the entitlements would decide nothing.
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { FakeApi, RenderedApp } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

let rendered: RenderedApp | null = null
let fakes: typeof import('./fake-api.ts')

beforeEach(async () => {
  vi.resetModules()
  fakes = await import('./fake-api.ts')
})

afterEach(() => {
  rendered?.unmount()
  rendered = null
})

/** Loads `address` with `route`'s read held, and reads the page before and after it lands. */
async function heldThenLanded<Read>(
  api: FakeApi,
  address: string,
  route: `GET ${string}`,
  readOf: (container: HTMLElement) => Read,
): Promise<{ held: Read; landed: Read }> {
  // StrictMode sends the read twice.
  const reads = [api.hold(route), api.hold(route)]
  rendered = await fakes.renderApp(address)
  const { container } = rendered
  if (!container.querySelector('.placeholders')) throw new Error('No placeholder on view')
  const held = readOf(container)
  await act(async () => {
    for (const read of reads) read.release()
  })
  await fakes.settle()
  if (container.querySelector('.placeholders')) throw new Error('The read never landed')
  return { held, landed: readOf(container) }
}

// At the default, a desktop width, since a phone's charts have no heading toggles.
test('on a free channel, the toggle row holds only the toggles that land, neither impressions nor CTR among them (stillstats#364)', async () => {
  const api = fakes.installFakeApi()
  api.summaryDays = ['2026-10-03', '2026-10-04'].map((day) => ({
    day,
    engagedViews: 600,
    views: 700,
    estimatedMinutesWatched: 300,
    averageViewDuration: 100,
    averageViewPercentage: 40,
    subscribersGained: 5,
    subscribersLost: 1,
  }))
  expect(api.entitlements.channels.map(({ tier }) => tier)).toEqual(['free'])

  const { held, landed } = await heldThenLanded(
    api,
    '',
    'GET /api/channels/c-1/summary',
    (container) =>
      [...container.querySelectorAll('.metric-charts .chart-toggles .button')].map(
        ({ textContent }) => textContent,
      ),
  )

  expect(landed).toContain('Average view duration')
  expect(landed).not.toContain('Impressions')
  expect(held).toEqual(landed)
})

test("on a paid channel with revenue, a video's placeholder holds the cards and the rows that land over the charts, the currency note among them (stillstats#366)", async () => {
  const revenue = {
    estimatedRevenue: 3,
    estimatedAdRevenue: 1.5,
    estimatedRedPartnerRevenue: 0,
  }
  const api = fakes.installFakeApi()
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  api.entitlements = {
    ...api.entitlements,
    channels: api.entitlements.channels.map((channel) => ({ ...channel, tier: 'paid' })),
  }
  api.days = [
    {
      day: '2026-10-03',
      engagedViews: 600,
      views: 700,
      estimatedMinutesWatched: 300,
      ...revenue,
    },
  ]
  api.detailRevenue = { ...revenue, currency: 'USD' }
  api.trafficSources = [
    { type: 'YT_SEARCH', engagedViews: 600, views: 700, impressions: 3000, ctr: 0.021 },
  ]
  api.detailHistory = {
    impressions: 3000,
    ctr: 0.021,
    firstDay: '2026-10-03',
    newestDay: '2026-10-04',
  }

  /** The cards, and the rows from the cards to the charts: the cards, the note, the figures. */
  const aboveChartsIn = (container: HTMLElement) => {
    const cards = container.querySelector('.cards')
    const rows = [...(cards?.parentElement?.children ?? [])]
    const charts = rows.findIndex((row) => row.classList.contains('metric-charts'))
    if (!cards || charts === -1) throw new Error('No cards or no charts in the sections')
    return { cards: cards.childElementCount, rows: charts - rows.indexOf(cards) }
  }
  const { held, landed } = await heldThenLanded(
    api,
    'videos/video-1',
    'GET /api/channels/c-1/videos/video-1',
    aboveChartsIn,
  )

  expect(landed).toEqual({ cards: 5, rows: 3 })
  expect(held).toEqual(landed)
})

/** happy-dom's own window API, which sets the viewport its media queries read. */
function setViewport(width: number): void {
  ;(
    window as unknown as {
      happyDOM: { setViewport(size: { width: number; height: number }): void }
    }
  ).happyDOM.setViewport({ width, height: 812 })
}

/**
 * What decides where the retention section's two plots stand: the player's space before them, by
 * whether it is there and whether it is a Short's, and the kinds of row from the first plot to the
 * second, with the texts of those that wrap.
 */
function plotPlacesIn(container: HTMLElement) {
  const body = container.querySelector('.retention-body')
  const [space, pair] = body?.children ?? []
  const rows = [...(pair?.children ?? [])]
  const isPlot = (row: Element) => row.matches('.chart, .placeholder-chart')
  const [first, second] = rows.filter(isPlot)
  const kindOf = (row: Element) => {
    if (row.matches('.retention-chart-axis, .placeholder-axis')) return 'axis'
    if (row.matches('.retention-point')) return 'point row'
    if (row.matches('h3, .placeholder-retention-subheader')) return 'sub-header'
    if (row.matches('.retention-caption')) return row.textContent
    return row.className
  }
  return {
    space: space?.matches('.video-player, .video-player-place') ?? false,
    short: space?.matches('.video-player-short') ?? false,
    stacked: pair?.matches('.retention-pair') ?? false,
    before: first && rows.indexOf(first),
    between:
      first && second && rows.slice(rows.indexOf(first) + 1, rows.indexOf(second)).map(kindOf),
  }
}

describe("the retention section holds the player's space from the first paint (stillstats#747)", () => {
  const curve = [
    { elapsedVideoTimeRatio: 0.01, audienceWatchRatio: 1, relativeRetentionPerformance: 0.5 },
    { elapsedVideoTimeRatio: 1, audienceWatchRatio: 0.4, relativeRetentionPerformance: 0.5 },
  ]
  const detail = 'GET /api/channels/c-1/videos/video-1'

  afterEach(() => setViewport(1024))

  test.each([
    { width: 1280, format: 'video' as const, short: false },
    { width: 1280, format: 'short' as const, short: true },
    { width: 375, format: 'video' as const, short: false },
    { width: 375, format: 'short' as const, short: true },
  ])(
    'at $width wide, a $format lands with its player, its plots and every row between them where their places were',
    async ({ width, format, short }) => {
      setViewport(width)
      const api = fakes.installFakeApi()
      api.clientSettings = {
        ...api.clientSettings,
        flags: { ...api.clientSettings.flags, release_phone_retention: true },
      }
      api.videos = [{ ...fakes.fakeVideo, format }]
      api.retention = curve

      const { held, landed } = await heldThenLanded(api, 'videos/video-1', detail, plotPlacesIn)

      expect(rendered?.container.querySelector('.video-player')).not.toBeNull()
      expect(landed).toMatchObject({ space: true, short, stacked: true, before: 0 })
      expect(landed.between).toHaveLength(width === 375 ? 4 : 3)
      expect(held).toEqual(landed)
    },
  )

  test('a video with no curve keeps the space beside its text, with no player in it', async () => {
    const api = fakes.installFakeApi()
    api.videos = [fakes.fakeVideo]
    api.retention = []

    const spaceIn = (container: HTMLElement) => plotPlacesIn(container).space
    const { held, landed } = await heldThenLanded(api, 'videos/video-1', detail, spaceIn)

    expect(rendered?.container.querySelector('.retention-pair p')?.textContent).toContain(
      'does not have enough views yet',
    )
    expect(rendered?.container.querySelector('.video-player')).toBeNull()
    expect({ held, landed }).toEqual({ held: true, landed: true })
  })
})
