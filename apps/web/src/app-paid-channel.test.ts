// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API and drive it by its controls. What
// happy-dom cannot show, and what checks it instead, is at the top of `app-test-kit.ts`.

import siteShell from 'virtual:site-shell'
import {
  appliedCopyOf,
  type ChartCard,
  type Layout,
  type Preferences,
  type VideoRow,
} from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  addCardFrom,
  applyLayout,
  buttonLabelled,
  buttonNamed,
  buttonsNamed,
  chartLabels,
  choose,
  chooseFormat,
  click,
  comparedVideos,
  editBarIn,
  entitlementsOf,
  headingNamed,
  holdBoth,
  linkNamed,
  pickBoxOf,
  press,
  pressWith,
  render,
  rendered,
  renderSignedOut,
  savePreferences,
  savesOf,
  selectNamed,
  setAppHooks,
  sidebarIn,
  sidebarLink,
  startEditMode,
  storedCurveOf,
  subscribedToOneBlock,
  summaryGridIn,
  summaryWidthsIn,
  switchNamed,
  toastText,
} from './app-test-kit.ts'
import {
  type FakeApi,
  fakeChannel,
  fakeCheckoutUrl,
  fakePortalUrl,
  fakePrices,
  fakeVideo,
  installFakeApi,
  settle,
} from './fake-api.ts'
import { failedSaveNotice } from './preferences.ts'
import { longDateOf } from './processing.ts'
import { comparisonText } from './retention-comparison.ts'
import {
  type ScreenTimingEntry,
  type ScreenTimingEntryType,
  startScreenTiming,
} from './screen-timing.ts'
import { preferencesResetNotice } from './settings.ts'
import { audienceLinkText, retentionLinkText, videosLinkText } from './sidebar.ts'
import { manageSubscriptionText, subscribeTexts } from './subscribe.ts'
import {
  chartIn,
  earlierOver,
  readingAt,
  daysOf as summaryDaysOf,
} from './summary-charts-fixture.ts'
import { openToggletips } from './toggletip-presses.ts'
import { planTexts, upgradeFeatures, upgradeText } from './upgrade.ts'
import { upgradeLinkText } from './upgrade-prompt.ts'
import { pageSizeLabel, visibilitySwitchLabel } from './video-list.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
// A video's screen with a retention curve loads the video player as it opens, so the fake player
// stands in for the one module that talks to YouTube, and no test here asks YouTube for anything.
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

setAppHooks()

describe("a paid channel's impressions and CTR history in the channel summary (creator-analytics#783)", () => {
  // The fake summary's days run 2026-10-02 to 2026-10-04, and the history holds the last two: 100
  // impressions at 10%, then 300 at 2%, a channel CTR of 4% over both.
  function paidApi(saved: Preferences = {}): FakeApi {
    const api = installFakeApi(saved)
    api.summaryDays = [
      { day: '2026-10-02', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
      {
        day: '2026-10-03',
        engagedViews: 600,
        views: 700,
        estimatedMinutesWatched: 300,
        impressions: 100,
        ctr: 0.1,
      },
      {
        day: '2026-10-04',
        engagedViews: 600,
        views: 800,
        estimatedMinutesWatched: 438,
        impressions: 300,
        ctr: 0.02,
      },
    ]
    api.summaryHistory = {
      impressions: 400,
      ctr: 0.04,
      firstDay: '2026-10-03',
      newestDay: '2026-10-04',
    }
    return api
  }

  /** Each card as its label, its number and its smaller line. */
  function cardsIn(container: HTMLElement) {
    return [...container.querySelectorAll('.summary-grid .card')].map((card) => ({
      label: card.querySelector('dt')?.textContent,
      text: card.querySelector('.card-number, .card-message')?.textContent,
      detail: card.querySelector('.card-detail')?.textContent,
    }))
  }

  /** The chart under the heading, and what its live region reads after a key on its plot. */
  function chartNamed(container: HTMLElement, heading: string) {
    const chart = [...container.querySelectorAll<HTMLElement>('.metric-chart')].find(
      (each) => each.querySelector('h2')?.textContent === heading,
    )
    const plot = chart?.querySelector<HTMLElement>('.chart-plot')
    if (!chart || !plot) throw new Error(`No ${heading} chart`)
    const readAfter = async (key: string) => {
      await act(async () => plot.focus())
      await act(async () => {
        plot.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      })
      return chart.querySelector('p.visually-hidden[aria-live="polite"] > span')?.textContent
    }
    return { chart, readAfter }
  }

  test("the cards show the history's impressions and channel CTR", async () => {
    paidApi()
    const { container } = await render()

    expect(cardsIn(container).slice(7, 9)).toMatchObject([
      { label: 'Impressions', text: '400' },
      { label: 'Impressions click-through rate', text: '4.0%' },
    ])
  })

  // The note on the history is in the impressions and CTR cards' toggletips (stillstats#255).
  test("in the impressions card's toggletip, the note on the history names its newest day, and the history start in a range that starts before it", async () => {
    paidApi()
    const { container } = await render()
    const button = container.querySelector<HTMLButtonElement>(
      '.summary-grid [data-card-type="impressions"] button[aria-label="About the stored history"]',
    )
    if (!button) throw new Error('No info button on the impressions card')
    await click(button)
    const notes = openToggletips().flatMap(({ texts }) => texts)

    expect(notes.some((note) => note?.includes(longDateOf('2026-10-04')))).toBe(true)
    expect(notes.some((note) => note?.includes(longDateOf('2026-10-03')))).toBe(true)
  })

  /** The paid channel with the saved chart choice `chartChoice`. */
  function paidApiWith(chartChoice: ChartCard[]): FakeApi {
    return paidApi({ chartChoice })
  }

  // In running total mode the CTR chart reads each day's own CTR under "Impressions click-through
  // rate by day" (stillstats#382).
  test("the impressions and CTR charts read each day daily, and the sum and the day's own CTR as a running total", async () => {
    paidApiWith(['impressions', 'ctr'])
    const { container } = await render()
    const daily = [
      await chartNamed(container, 'Impressions').readAfter('End'),
      await chartNamed(container, 'Impressions click-through rate').readAfter('End'),
    ]

    await click(buttonNamed(container, 'Running total'))
    const running = [
      await chartNamed(container, 'Impressions').readAfter('End'),
      await chartNamed(container, 'Impressions click-through rate by day').readAfter('End'),
    ]

    expect({ daily, running }).toEqual({
      daily: ['Impressions 300', 'CTR 2.0%'],
      running: ['Impressions 400', 'CTR 2.0%'],
    })
  })

  test('a range beginning in a gap does not mark the return of stored days as the history start', async () => {
    const api = paidApiWith(['impressions', 'ctr'])
    if (!api.summaryHistory) throw new Error('No stored history')
    api.summaryHistory.firstDay = '2026-10-01'
    const { container } = await render()

    expect(container.querySelectorAll('.metric-chart')).toHaveLength(2)
    expect(container.querySelector('.history-start-line')).toBeNull()
  })

  // The engaged views chart shows too, so the mark on the history charts alone means something.
  test('a range that starts before the history: the cards say how many of its days the history holds, only the history charts mark it, and a day before it reads no impressions', async () => {
    paidApiWith(['engagedViews', 'impressions', 'ctr'])
    const { container } = await render()

    expect(
      cardsIn(container)
        .slice(7, 9)
        .map(({ detail }) => detail),
    ).toEqual(['2 of 3 days', '2 of 3 days'])
    const marked = [...container.querySelectorAll('.metric-chart')].flatMap((chart) =>
      chart.querySelector('.history-start-line')
        ? [
            [
              chart.querySelector('h2')?.textContent,
              (chart.querySelector('.history-start-line') as HTMLElement).style.left,
            ],
          ]
        : [],
    )
    expect(marked).toEqual([
      ['Impressions', '50%'],
      ['Impressions click-through rate', '50%'],
    ])
    expect(await chartNamed(container, 'Impressions').readAfter('Home')).toBe('Impressions')
  })

  // A saved choice of the history charts alone draws nothing on a channel with no history, so the
  // summary shows its fallback, the first chart of the layout's cards, the engaged views chart with
  // its views line (stillstats#351, stillstats#481).
  test('a free channel, whose summary carries no history, shows the impressions and CTR cards saying none is stored, and no impressions or CTR chart even when they are the saved chart choice (stillstats#133)', async () => {
    const api = installFakeApi({ chartChoice: ['impressions', 'ctr'] })
    api.summaryDays = api.days
    const { container } = await render()

    expect(cardsIn(container).slice(7, 9)).toEqual([
      { label: 'Impressions', text: 'No stored history in this range', detail: undefined },
      {
        label: 'Impressions click-through rate',
        text: 'No stored history in this range',
        detail: undefined,
      },
    ])
    expect(
      [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent),
    ).toEqual(['Engaged views and views'])
  })
})

describe("a paid channel's impressions and CTR in the video list and on the video screen (creator-analytics#785)", () => {
  const ends = { firstDay: '2026-09-10', newestDay: '2026-10-04' }

  function paidList(): FakeApi {
    const api = installFakeApi()
    api.videos = [
      { ...fakeVideo, impressions: 12_340, ctr: 0.0456 },
      {
        ...fakeVideo,
        id: 'video-2',
        title: 'An older video',
        impressions: 100,
        ctr: 0.1,
        historyPartial: { days: 24, of: 28 },
      },
    ]
    api.listHistory = ends
    return api
  }

  /** The list's column headings, and each row's cells under them by heading. */
  function listIn(container: HTMLElement) {
    const headings = [...container.querySelectorAll('.video-list-rows thead th')].map(
      ({ textContent }) => textContent ?? '',
    )
    const rows = [...container.querySelectorAll('.video-list-rows tbody tr')].map((row) => {
      const cells = [...row.querySelectorAll('th, td')]
      return Object.fromEntries(
        headings.map((heading, index) => [heading, cells[index]?.textContent ?? '']),
      )
    })
    return { headings, rows }
  }

  function paragraphsIn(container: HTMLElement): string[] {
    return [...container.querySelectorAll('.video-list-rows > p')].map(
      ({ textContent }) => textContent ?? '',
    )
  }

  test("the list shows a paid channel's Impressions and CTR after Engaged views, and each row's numbers", async () => {
    paidList()
    const { container } = await render('?window=last28')
    const { headings, rows } = listIn(container)

    expect(headings.slice(3, 6)).toEqual(['Engaged views', 'Impressions', 'CTR'])
    expect(rows[0]).toMatchObject({ Impressions: '12,340', CTR: '4.6%' })
  })

  test('a row whose days start before the history carries the "N of M days" label in its Impressions and CTR cells', async () => {
    paidList()
    const { container } = await render('?window=last28')
    const { rows } = listIn(container)

    expect(rows[1]).toMatchObject({ Impressions: '10024 of 28 days', CTR: '10.0%24 of 28 days' })
    expect(rows[0]?.Impressions).not.toContain('days')
  })

  test("a free channel's list shows no Impressions or CTR column and no history note", async () => {
    installFakeApi()
    const { container } = await render('?window=last28')

    expect(listIn(container).headings).not.toContain('Impressions')
    expect(listIn(container).headings).not.toContain('CTR')
    expect(paragraphsIn(container).some((text) => text.includes('click-through rate'))).toBe(false)
  })

  test('in a window after publish, a full newest average names its 10 uploads under the engaged views sentence', async () => {
    const api = paidList()
    api.newestHistoryAverage = { format: 'all', count: 10, impressions: 4321.4, ctr: 0.052 }
    const { container } = await render('?window=first7')

    expect(paragraphsIn(container)).toContain(
      'Your 10 newest public uploads averaged 4,321 impressions at a 5.2% click-through rate in their first 7 days.',
    )
  })

  test('a thin newest average names its count', async () => {
    const api = paidList()
    api.newestHistoryAverage = { format: 'all', count: 3, impressions: 120, ctr: 0.05 }
    const { container } = await render('?window=first7')

    expect(paragraphsIn(container)).toContain(
      'Your 3 newest public uploads averaged 120 impressions at a 5.0% click-through rate in their first 7 days.',
    )
  })

  test('with no newest average, the list says nothing of one', async () => {
    paidList()
    const { container } = await render('?window=first7')

    expect(paragraphsIn(container).some((text) => text.includes('impressions at'))).toBe(false)
  })

  /**
   * The video screen's impressions and CTR (creator-analytics#1048): the table, its heading and
   * its notes in their row, where it sits beside the breakdowns grid, the video's own two cards in
   * the headline cards, and any heading, table, cards or paragraph in the traffic sources section,
   * which holds only its bars.
   */
  function sourceReachIn(container: HTMLElement) {
    const sectionHeaded = (heading: string) =>
      [...container.querySelectorAll('.video-detail-section')].find(
        (each) => each.querySelector('h2')?.textContent === heading,
      )
    const traffic = sectionHeaded('Traffic sources (engaged views)')
    const section = sectionHeaded('Impressions and click-through rate')
    const grid = container.querySelector('.video-detail-breakdowns')
    const headline = container.querySelector('.video-detail-sections > .cards')
    return {
      heading: section?.querySelector('h2')?.textContent,
      inGrid: section ? section.closest('.video-detail-breakdowns') !== null : undefined,
      afterGrid:
        section && grid
          ? (grid.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
          : undefined,
      bars: [...(traffic?.querySelectorAll('.bars-name') ?? [])].map(
        ({ textContent }) => textContent,
      ),
      leftInTraffic: [...(traffic?.querySelectorAll('h3, .traffic-reach, .cards, p') ?? [])].map(
        ({ textContent }) => textContent,
      ),
      rows: [...(section?.querySelectorAll('.traffic-reach tr') ?? [])].map((row) =>
        [...row.children].map(({ textContent }) => textContent),
      ),
      cardsInRow: section?.querySelectorAll('.cards').length,
      headline: [...(headline?.querySelectorAll(':scope > div') ?? [])].map((card) => ({
        label: card.querySelector('dt')?.textContent,
        text: card.querySelector('.card-number, .card-message')?.textContent,
        detail: card.querySelector('.card-detail')?.textContent,
      })),
      paragraphs: [...(section?.querySelectorAll(':scope > p') ?? [])].map(
        ({ textContent }) => textContent,
      ),
    }
  }

  test("the video screen shows each source's impressions and CTR and the newest uploads' average for it in a row of its own under the breakdowns, the video's own as the last two headline cards, and the history's newest day (creator-analytics#1048)", async () => {
    const api = installFakeApi()
    api.trafficSources = [
      { type: 'YT_SEARCH', engagedViews: 50, views: 60, impressions: 3000, ctr: 0.021 },
      { type: 'RELATED_VIDEO', engagedViews: 0, views: 0, impressions: 100, ctr: 0.04 },
    ]
    api.detailHistory = {
      impressions: 3100,
      ctr: 0.0216,
      ...ends,
      newestAverage: {
        format: 'video',
        count: 4,
        impressions: 2000,
        ctr: 0.03,
        trafficSources: [{ type: 'YT_SEARCH', impressions: 1800, ctr: 0.025 }],
      },
    }
    const { container } = await render('videos/video-1?window=first7')
    const reach = sourceReachIn(container)

    expect(reach).toMatchObject({
      heading: 'Impressions and click-through rate',
      inGrid: false,
      afterGrid: true,
      bars: ['YouTube search', 'Suggested videos'],
      leftInTraffic: [],
      cardsInRow: 0,
    })
    expect(reach.rows).toEqual([
      ['', 'Impressions', 'CTR', 'Newest uploads, impressions', 'Newest uploads, CTR'],
      ['YouTube search', '3,000', '2.1%', '1,800', '2.5%'],
      ['Suggested videos', '100', '4.0%', '', ''],
    ])
    expect(reach.headline).toEqual([
      expect.objectContaining({ label: 'Engaged views' }),
      expect.objectContaining({ label: 'Watch hours' }),
      { label: 'Impressions', text: '3,100', detail: undefined },
      { label: 'Impressions click-through rate', text: '2.2%', detail: undefined },
    ])
    expect(reach.paragraphs).toEqual([
      'The newest uploads columns average your 4 newest public videos in their first 7 days.',
      `Impressions and click-through rate are stored up to ${longDateOf('2026-10-04')}.`,
    ])
  })

  test("in a calendar window, the video screen's table has no newest average, and a range that starts before the history carries its label and the history start", async () => {
    const api = installFakeApi()
    api.trafficSources = [
      { type: 'YT_SEARCH', engagedViews: 50, views: 60, impressions: 3000, ctr: 0.021 },
    ]
    api.detailHistory = { impressions: 3000, ctr: 0.021, ...ends, partial: { days: 24, of: 28 } }
    const { container } = await render('videos/video-1?window=last28')

    expect(
      [...container.querySelectorAll('.traffic-reach thead th')].map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(['Impressions', 'CTR'])
    expect(sourceReachIn(container).headline.slice(2)).toEqual([
      { label: 'Impressions', text: '3,000', detail: '24 of 28 days' },
      { label: 'Impressions click-through rate', text: '2.1%', detail: '24 of 28 days' },
    ])
    expect(sourceReachIn(container)).toMatchObject({
      cardsInRow: 0,
      paragraphs: [
        `Impressions and click-through rate are stored up to ${longDateOf('2026-10-04')}. The history starts on ${longDateOf('2026-09-10')}.`,
      ],
    })
  })

  test("the video screen's impressions table lists its sources by impressions, most first, equal ones in the API's order and 0 last, while the bars keep the API's order (creator-analytics#1042)", async () => {
    const api = installFakeApi()
    api.trafficSources = [
      { type: 'YT_SEARCH', engagedViews: 50, views: 60, impressions: 100, ctr: 0.05 },
      { type: 'SUBSCRIBER', engagedViews: 40, views: 45, impressions: 0, ctr: null },
      { type: 'RELATED_VIDEO', engagedViews: 30, views: 35, impressions: 3000, ctr: 0.02 },
      { type: 'PLAYLIST', engagedViews: 20, views: 25, impressions: 100, ctr: 0.03 },
      { type: 'SHORTS', engagedViews: 0, views: 0, impressions: 500, ctr: 0.01 },
    ]
    api.detailHistory = { impressions: 3700, ctr: 0.0216, ...ends }
    const { container } = await render('videos/video-1?window=last28')
    const reach = sourceReachIn(container)

    expect(reach.rows.slice(1).map(([name]) => name)).toEqual([
      'Suggested videos',
      'Shorts',
      'YouTube search',
      'Playlists',
      'Browse features',
    ])
    expect(reach.bars).toEqual([
      'YouTube search',
      'Browse features',
      'Suggested videos',
      'Playlists',
      'Shorts',
    ])
  })

  test("with no impressions in the range, the video screen's CTR card says so in place of a rate (creator-analytics#1042)", async () => {
    const api = installFakeApi()
    api.trafficSources = [
      { type: 'YT_SEARCH', engagedViews: 50, views: 60, impressions: 0, ctr: null },
    ]
    api.detailHistory = { impressions: 0, ctr: null, ...ends }
    const { container } = await render('videos/video-1?window=last28')

    expect(sourceReachIn(container).headline.slice(2)).toEqual([
      { label: 'Impressions', text: '0', detail: undefined },
      {
        label: 'Impressions click-through rate',
        text: 'No impressions in this range',
        detail: undefined,
      },
    ])
  })

  test("a free channel's video screen shows no impressions in its traffic sources", async () => {
    const api = installFakeApi()
    api.trafficSources = [{ type: 'YT_SEARCH', engagedViews: 50, views: 60 }]
    const { container } = await render('videos/video-1')

    expect(container.querySelector('.bars-name')?.textContent).toBe('YouTube search')
    expect(container.querySelector('.traffic-reach')).toBeNull()
    expect(container.textContent).not.toContain('impressions')
  })
})

describe('a free channel shows only its own numbers, and the upgrade screen (creator-analytics#788, creator-analytics#915)', () => {
  type Who = 'owner' | 'member'

  /** A free channel on a product that offers Pro, seen by its owner or another member. */
  function freeApi(who: Who): FakeApi {
    const api = installFakeApi()
    const owner = who === 'owner'
    api.entitlements = entitlementsOf(
      { canSubscribe: owner },
      { channelId: fakeChannel.id, tier: 'free', owner, canSubscribe: owner },
    )
    api.summaryDays = api.days
    api.trafficSources = [{ type: 'YT_SEARCH', engagedViews: 50, views: 60 }]
    api.upgrade = {
      historyStart: '2026-08-09',
      newestDay: '2026-10-03',
      comparisons: [
        { window: 'first7', count: 2, availableOn: null },
        { window: 'first28', count: 1, availableOn: '2026-10-16' },
      ],
      prices: fakePrices,
    }
    return api
  }

  /** The paid channel of the same product, whose answers carry its history. */
  function paidApi(saved: Preferences = {}): FakeApi {
    const api = installFakeApi(saved)
    api.entitlements = entitlementsOf(
      { blocks: 1, slotsInUse: 1 },
      { channelId: fakeChannel.id, tier: 'paid' },
    )
    const ends = { firstDay: '2026-10-03', newestDay: '2026-10-04' }
    api.summaryDays = api.days.map((day) => ({ ...day, impressions: 100, ctr: 0.05 }))
    api.summaryHistory = { impressions: 200, ctr: 0.05, ...ends }
    api.videos = [{ ...fakeVideo, impressions: 300, ctr: 0.04 }]
    api.listHistory = ends
    api.trafficSources = [
      { type: 'YT_SEARCH', engagedViews: 50, views: 60, impressions: 3000, ctr: 0.021 },
    ]
    api.detailHistory = { impressions: 3000, ctr: 0.021, ...ends }
    return api
  }

  /**
   * Every impressions and CTR figure on the channel screen: the summary's cards, the charts'
   * headings, the numbers table's columns and the video list's columns.
   */
  function reachOn(container: HTMLElement) {
    const isReach = (text: string | null | undefined) =>
      text?.startsWith('Impressions') === true || text?.startsWith('CTR') === true
    return {
      cards: [...container.querySelectorAll('.summary-grid .card dt')]
        .map(({ textContent }) => textContent)
        .filter(isReach),
      charts: [...container.querySelectorAll('.metric-chart h2')]
        .map(({ textContent }) => textContent)
        .filter(isReach),
      table: [...container.querySelectorAll('.numbers-table thead th')]
        .map(({ textContent }) => textContent)
        .filter(isReach),
      list: [...container.querySelectorAll('.video-list-rows thead th')]
        .map(({ textContent }) => textContent)
        .filter(isReach),
    }
  }

  /** The sentences and notes above the video list's table. */
  function listParagraphsIn(container: HTMLElement): string[] {
    return [...container.querySelectorAll('.video-list-rows > p')].map(
      ({ textContent }) => textContent ?? '',
    )
  }

  const noReach = { cards: [], charts: [], table: [], list: [] }
  // A free channel's impressions and CTR cards say no history is stored, with no number
  // (stillstats#133).
  const unheldCards = {
    ...noReach,
    cards: ['Impressions', 'Impressions click-through rate'],
  }

  test.each(['owner', 'member'] as const)(
    'the %s of a free channel, with Pro offered, sees no impressions or CTR number, chart, numbers table column or list column, no "Sample" mark and no sample note; its impressions and CTR cards say no history is stored (creator-analytics#915, stillstats#133)',
    async (who) => {
      freeApi(who)
      const { container } = await render('?window=last28')

      expect(reachOn(container)).toEqual(unheldCards)
      expect(
        [...container.querySelectorAll('.summary-grid .card')]
          .slice(7, 9)
          .map((card) => card.querySelector('.card-number, .card-message')?.textContent),
      ).toEqual(['No stored history in this range', 'No stored history in this range'])
      expect(container.textContent).not.toMatch(/sample/i)
    },
  )

  test("in a window after publish, a free channel's list says nothing of a newest uploads' impressions average (creator-analytics#915)", async () => {
    freeApi('owner')
    const { container } = await render('?window=first7')

    expect(reachOn(container).list).toEqual([])
    expect(listParagraphsIn(container).some((text) => text.includes('impressions'))).toBe(false)
    expect(container.textContent).not.toMatch(/sample/i)
  })

  test("a free channel's video screen shows its traffic sources with no impressions or CTR table, and no sample note (creator-analytics#915)", async () => {
    freeApi('owner')
    const { container } = await render('videos/video-1?window=last28')

    expect(container.querySelector('.bars-name')?.textContent).toBe('YouTube search')
    expect(container.querySelector('.traffic-reach')).toBeNull()
    expect(container.textContent).not.toContain('Impressions')
    expect(container.textContent).not.toMatch(/sample/i)
  })

  // The impressions and CTR charts show as the saved chart choice.
  test("a Pro channel still sees its own impressions and CTR in the summary's cards, charts, numbers table and video list, with no sample mark", async () => {
    paidApi({ chartChoice: ['impressions', 'ctr'] })
    const { container } = await render('?window=last28')

    expect(reachOn(container)).toEqual({
      cards: ['Impressions', 'Impressions click-through rate'],
      charts: ['Impressions', 'Impressions click-through rate'],
      table: ['Impressions', 'CTR'],
      list: ['Impressions', 'CTR'],
    })
    expect(container.textContent).not.toMatch(/sample/i)
  })

  test("a Pro channel still sees its own impressions and CTR in a video's traffic sources", async () => {
    paidApi()
    const { container } = await render('videos/video-1?window=last28')

    expect(
      [...container.querySelectorAll('.traffic-reach tr')].map((row) =>
        [...row.children].map(({ textContent }) => textContent),
      ),
    ).toEqual([
      ['', 'Impressions', 'CTR'],
      ['YouTube search', '3,000', '2.1%'],
    ])
  })

  test('with Pro not offered, a free channel sees no impressions number, chart or column, as before, and its impressions and CTR cards say no history is stored (stillstats#133)', async () => {
    const api = freeApi('owner')
    api.entitlements = { ...api.entitlements, paidTierOffered: false }
    const { container } = await render('?window=last28')

    expect(reachOn(container)).toEqual(unheldCards)
    expect(container.querySelector('.summary-grid')?.textContent).toContain(
      'No stored history in this range',
    )
  })

  /** The sidebar's "Upgrade" item (creator-analytics#907), the owner's way to the upgrade screen. */
  function upgradeLinksIn(container: HTMLElement): HTMLAnchorElement[] {
    return [...(sidebarIn(container)?.querySelectorAll('a') ?? [])].filter(
      (each) => each.textContent === upgradeLinkText,
    )
  }

  /** Each feature card's heading, its lines and, under the Upload comparisons card, its count. */
  function featureCardsIn(container: HTMLElement) {
    return [...container.querySelectorAll('.upgrade-feature')].map((card) => ({
      title: card.querySelector('h2')?.textContent,
      lines: [...card.querySelectorAll(':scope > p')].map(({ textContent }) => textContent),
      counts: [...card.querySelectorAll('.upgrade-comparisons li')].map(
        ({ textContent }) => textContent,
      ),
      dashed: card.classList.contains('upgrade-feature-next'),
    }))
  }

  /** Each pricing card's name, badge, price, line under it and button, in order. */
  function pricingCardsIn(container: HTMLElement) {
    return [...container.querySelectorAll('.upgrade-plan')].map((card) => ({
      name: card.querySelector('h2')?.textContent,
      recommended: card.classList.contains('upgrade-plan-recommended'),
      badge: card.querySelector('.upgrade-badge')?.textContent ?? null,
      price: card.querySelector('.upgrade-price')?.textContent ?? null,
      detail: card.querySelector('.upgrade-plan-detail')?.textContent ?? null,
      button: card.querySelector('button')?.textContent,
      outline: card.querySelector('button')?.classList.contains('button-outline'),
    }))
  }

  // creator-analytics#913: the approved copy, word for word, creator-analytics#945's drafted
  // Repackaging view card, and creator-analytics#952's Retention comparison card and stillstats#66's
  // history card, each held to its place.
  test("the owner's \"Upgrade\" item opens the upgrade screen with its approved copy, the feature cards with the channel's own count, the two pricing cards at the configured prices, and a subscribe button sends checkout_started and goes to the user's Checkout", async () => {
    const api = freeApi('owner')
    const { container } = await render('?window=last90')
    const [action] = upgradeLinksIn(container)
    if (!action) throw new Error('No "Upgrade" item')
    const retentionCard = upgradeFeatures.find(({ key }) => key === 'retention')
    if (!retentionCard) throw new Error('No retention comparison card')
    const historyCard = upgradeFeatures.find(({ key }) => key === 'history')
    if (!historyCard) throw new Error('No history card')

    await click(action)

    expect(rendered?.address()).toBe('upgrade?window=last90')
    expect(container.querySelector('.upgrade-eyebrow')?.textContent).toBe('Stillstats Pro')
    expect(container.querySelector('h1')?.textContent).toBe('Upgrade to Pro')
    expect(container.querySelector('.upgrade-intro h1 + p')?.textContent).toBe(
      'Everything in the free tier, plus deeper analytics for this channel.',
    )
    expect(featureCardsIn(container)).toEqual([
      {
        title: 'Reach',
        lines: [
          'Impressions and click-through rate beside engaged views, in your summary, charts, video list and traffic sources.',
          "A video's sponsor report can include them too.",
        ],
        counts: [],
        dashed: false,
      },
      {
        title: 'Upload comparisons',
        lines: [
          'Each new upload beside the average of your own newest uploads at the same age, over its first 7 and first 28 days.',
        ],
        counts: [
          'Ready today: 2 of your uploads are ready for review.',
          'First 28 days: 1 of your uploads would count if you subscribed today. It needs 2, so it starts on October 16, 2026.',
        ],
        dashed: false,
      },
      {
        title: 'Repackaging view',
        lines: [
          'Sort your video list by click-through rate or impressions, for all traffic sources or just one, and hide videos under a minimum number of impressions.',
        ],
        counts: [],
        dashed: false,
      },
      { title: retentionCard.title, lines: retentionCard.lines, counts: [], dashed: false },
      { title: historyCard.title, lines: historyCard.lines, counts: [], dashed: false },
      {
        title: 'More on the way',
        lines: ['New Pro features arrive in your subscription.'],
        counts: [],
        dashed: true,
      },
    ])
    expect(pricingCardsIn(container)).toEqual([
      {
        name: 'Monthly',
        recommended: false,
        badge: null,
        price: '$7 a month',
        detail: 'Billed every month. Cancel any time.',
        button: 'Subscribe monthly',
        outline: true,
      },
      {
        name: 'Yearly',
        recommended: true,
        badge: 'Save $14',
        price: '$70 a year',
        detail: '$5.83 a month, billed annually.',
        button: 'Subscribe yearly',
        outline: false,
      },
    ])
    expect(
      [...container.querySelectorAll('.upgrade-prices-note')].map((note) => note.textContent),
    ).toEqual([upgradeText.pricesNote])
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    vi.mocked(track).mockClear()
    try {
      await click(buttonNamed(container, subscribeTexts.annual))

      expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'checkout_started', plan: 'annual' }]])
      expect(
        api.requests
          .filter(({ method }) => method === 'POST')
          .map(({ path, body }) => ({ path, body })),
      ).toEqual([{ path: '/api/me/checkout', body: { plan: 'annual' } }])
      expect(assign.mock.calls).toEqual([[fakeCheckoutUrl]])
    } finally {
      assign.mockRestore()
    }
  })

  test('the upgrade screen sends upgrade_screen_viewed once each time it opens, with no property', async () => {
    freeApi('owner')
    const { container } = await render('?window=last28')
    const viewed = () =>
      vi.mocked(track).mock.calls.filter(([event]) => event.name === 'upgrade_screen_viewed')
    vi.mocked(track).mockClear()

    const [action] = upgradeLinksIn(container)
    if (!action) throw new Error('No "Upgrade" item')
    await click(action)
    expect(viewed()).toEqual([[{ name: 'upgrade_screen_viewed' }]])

    await click(linkNamed(container, videosLinkText))
    const [again] = upgradeLinksIn(container)
    if (!again) throw new Error('No "Upgrade" item')
    await click(again)
    expect(viewed()).toHaveLength(2)
  })

  test("a member's upgrade screen shows the feature cards with the channel's count, and no pricing card or subscribe button", async () => {
    freeApi('member')
    const { container } = await render('upgrade')

    expect(featureCardsIn(container).map(({ title }) => title)).toEqual(
      upgradeFeatures.map(({ title }) => title),
    )
    expect(container.querySelectorAll('.upgrade-comparisons li')).toHaveLength(2)
    expect(pricingCardsIn(container)).toEqual([])
    expect(container.querySelector('.upgrade-prices-note')).toBeNull()
    expect(buttonsNamed(container, subscribeTexts.monthly)).toEqual([])
    expect(buttonsNamed(container, subscribeTexts.annual)).toEqual([])
  })

  test('with prices Stripe could not give, the pricing cards show their names, lines and buttons, and no amount and no badge', async () => {
    const api = freeApi('owner')
    if (api.upgrade) api.upgrade = { ...api.upgrade, prices: null }
    const { container } = await render('upgrade')

    expect(pricingCardsIn(container)).toEqual([
      {
        name: planTexts.monthly.name,
        recommended: false,
        badge: null,
        price: null,
        detail: planTexts.monthly.detail,
        button: subscribeTexts.monthly,
        outline: true,
      },
      {
        name: planTexts.annual.name,
        recommended: true,
        badge: null,
        price: null,
        detail: null,
        button: subscribeTexts.annual,
        outline: false,
      },
    ])
    expect(featureCardsIn(container)[1]?.counts).toEqual([
      'Ready today: 2 of your uploads are ready for review.',
      'First 28 days: 1 of your uploads would count if you subscribed today. It needs 2, so it starts on October 16, 2026.',
    ])
  })

  test('a refused upgrade answer still shows the feature cards, with no count, and the pricing cards with no amount', async () => {
    const api = freeApi('owner')
    delete api.upgrade
    const { container } = await render('upgrade')

    expect(container.querySelector('.upgrade [role="alert"]')).not.toBeNull()
    expect(featureCardsIn(container).map(({ counts }) => counts)).toEqual([[], [], [], [], [], []])
    expect(pricingCardsIn(container).map(({ name, price }) => ({ name, price }))).toEqual([
      { name: planTexts.monthly.name, price: null },
      { name: planTexts.annual.name, price: null },
    ])
  })

  // creator-analytics#913: no pricing card shows before the first answer, so none flashes with no
  // amount and none takes a press with no price on it.
  test('the pricing cards wait for the first upgrade answer, then show its prices', async () => {
    const api = freeApi('owner')
    const held = api.hold(`GET /api/channels/${fakeChannel.id}/upgrade`)
    const { container } = await render('upgrade')

    expect(container.querySelector('h1')?.textContent).toBe(upgradeText.heading)
    expect(pricingCardsIn(container)).toEqual([])
    expect(buttonsNamed(container, subscribeTexts.annual)).toEqual([])

    await act(async () => held.release())
    await settle()

    expect(pricingCardsIn(container).map(({ price }) => price)).toEqual([
      '$7 a month',
      '$70 a year',
    ])
  })

  // stillstats#758: nothing on the screen moves as its answer lands. The browser walk measures it.
  test.each([
    ['owner', 2],
    ['member', 0],
  ] as const)(
    "while the upgrade answer loads, the %s's screen holds %i busy pricing card places, and none once it lands",
    async (who, count) => {
      const api = freeApi(who)
      const held = api.hold(`GET /api/channels/${fakeChannel.id}/upgrade`)
      const { container } = await render('upgrade')
      const places = () =>
        container.querySelectorAll('.upgrade [aria-busy="true"] .upgrade-plan-place').length

      expect(places()).toBe(count)

      await act(async () => held.release())
      await settle()

      expect([places(), pricingCardsIn(container).length]).toEqual([0, count])
    },
  )

  test("a format change keeps the pricing cards' amounts while the new answer loads", async () => {
    const api = freeApi('owner')
    const { container } = await render('upgrade')
    const held = api.hold(`GET /api/channels/${fakeChannel.id}/upgrade`)

    await act(async () => {
      window.history.pushState(null, '', '/upgrade?format=video')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()

    expect(
      api.requests
        .filter(({ path }) => path.endsWith('/upgrade'))
        .at(-1)
        ?.query.get('format'),
    ).toBe('video')
    expect(pricingCardsIn(container).map(({ price, badge }) => ({ price, badge }))).toEqual([
      { price: '$7 a month', badge: null },
      { price: '$70 a year', badge: 'Save $14' },
    ])

    await act(async () => held.release())
    await settle()

    expect(pricingCardsIn(container).map(({ price }) => price)).toEqual([
      '$7 a month',
      '$70 a year',
    ])
  })

  test("with both comparisons under 2, the card shows no ready count and keeps each one's start date line", async () => {
    const api = freeApi('owner')
    if (api.upgrade) {
      api.upgrade = {
        ...api.upgrade,
        comparisons: [
          { window: 'first7', count: 1, availableOn: '2026-10-09' },
          { window: 'first28', count: 0, availableOn: null },
        ],
      }
    }
    const { container } = await render('upgrade')

    expect(featureCardsIn(container)[1]?.counts).toEqual([
      'First 7 days: 1 of your uploads would count if you subscribed today. It needs 2, so it starts on October 9, 2026.',
      'First 28 days: 0 of your uploads would count if you subscribed today. It needs 2, so it starts once 2 of your public uploads have had those days.',
    ])
  })
})

describe('an ended channel and the Customer Portal (creator-analytics#787)', () => {
  type Who = 'owner' | 'member'

  /** A channel whose subscription has ended, its history still stored, seen by its owner or not. */
  function endedApi(who: Who): FakeApi {
    const api = installFakeApi()
    const owner = who === 'owner'
    api.entitlements = entitlementsOf(
      { canSubscribe: owner },
      {
        channelId: fakeChannel.id,
        tier: 'free',
        owner,
        purgeDate: '2026-12-17',
        canSubscribe: owner,
      },
    )
    api.summaryDays = api.days.map((day) => ({ ...day, impressions: 100, ctr: 0.05 }))
    api.summaryHistory = {
      impressions: 200,
      ctr: 0.05,
      firstDay: '2026-10-03',
      newestDay: '2026-10-04',
      purgeDate: '2026-12-17',
    }
    return api
  }

  /** A paid channel, seen by its owner, who may manage it, or by another member, who may not. */
  function paidApi(who: Who): FakeApi {
    const api = installFakeApi()
    const owner = who === 'owner'
    api.entitlements = owner
      ? entitlementsOf(subscribedToOneBlock, {
          channelId: fakeChannel.id,
          tier: 'paid',
          canManage: true,
        })
      : entitlementsOf({}, { channelId: fakeChannel.id, tier: 'paid', owner, picked: false })
    return api
  }

  const purgeNote = `This channel is no longer on Pro. This history is deleted on ${longDateOf('2026-12-17')}.`

  function purgeNotesIn(container: HTMLElement) {
    return [...container.querySelectorAll('p.note')].filter(({ textContent }) =>
      textContent?.startsWith(purgeNote),
    )
  }

  function openSettingsLinksIn(container: HTMLElement): HTMLAnchorElement[] {
    return [...container.querySelectorAll('a')].filter(
      (each) => each.textContent === 'Open Settings',
    )
  }

  test('the owner of an ended channel sees its history cards, the note on its purge date and the "Open Settings" link, which opens Settings with its two subscribe buttons', async () => {
    endedApi('owner')
    const { container } = await render('?window=last28')

    expect(
      [...container.querySelectorAll('.summary-grid .card')].slice(7, 9).map((card) => ({
        label: card.querySelector('dt')?.textContent,
        text: card.querySelector('.card-number')?.textContent,
        detail: card.querySelector('.card-detail')?.textContent ?? null,
      })),
    ).toEqual([
      { label: 'Impressions', text: '200', detail: null },
      { label: 'Impressions click-through rate', text: '5.0%', detail: null },
    ])
    expect(purgeNotesIn(container)).toHaveLength(1)
    const [link] = openSettingsLinksIn(container)
    if (!link) throw new Error('No "Open Settings" link')
    expect(link.getAttribute('href')).toBe('/settings')

    await click(link)

    expect(rendered?.address()).toBe('settings')
    expect(
      [subscribeTexts.monthly, subscribeTexts.annual].flatMap((name) =>
        buttonsNamed(container, name).map(({ textContent }) => textContent),
      ),
    ).toEqual([subscribeTexts.monthly, subscribeTexts.annual])
  })

  test('the owner of an ended channel with a free granted slot keeps the "Open Settings" link, and no screen offers a purchase (stillstats#72)', async () => {
    const upgradeItemsIn = (container: HTMLElement) =>
      [...(sidebarIn(container)?.querySelectorAll('a') ?? [])].filter(
        ({ textContent }) => textContent === upgradeLinkText,
      ).length
    const api = endedApi('owner')
    const offered = await render('?window=last28')
    const offers = upgradeItemsIn(offered.container)
    offered.unmount()
    api.entitlements = {
      ...api.entitlements,
      grants: [{ blocks: 1, endsAt: null }],
      slotsInUse: 3,
    }

    const summary = await render('?window=last28')
    const links = openSettingsLinksIn(summary.container).length
    const granted = upgradeItemsIn(summary.container)
    summary.unmount()
    const upgrade = await render('upgrade')

    expect({ offers, links, granted }).toEqual({ offers: 1, links: 1, granted: 0 })
    expect(upgrade.container.querySelectorAll('.upgrade-feature').length).toBeGreaterThan(0)
    expect(upgrade.container.querySelectorAll('.upgrade-plan')).toHaveLength(0)
  })

  test('another member of an ended channel sees the note on its purge date and no "Open Settings" link', async () => {
    endedApi('member')
    const { container } = await render('?window=last28')

    expect(purgeNotesIn(container)).toHaveLength(1)
    expect(openSettingsLinksIn(container)).toEqual([])
  })

  test("the owner of an ended channel sees its list's own impressions and CTR columns, with no sample mark (creator-analytics#915)", async () => {
    const api = endedApi('owner')
    api.videos = [{ ...fakeVideo, impressions: 300, ctr: 0.04 }]
    api.listHistory = { firstDay: '2026-10-03', newestDay: '2026-10-04' }
    const { container } = await render('?window=last28')

    const columns = [...container.querySelectorAll('thead th')].map(
      ({ textContent }) => textContent,
    )
    expect(columns).toContain('Impressions')
    expect(container.textContent).not.toMatch(/sample/i)
  })

  test('a paid channel shows no note on a purge date', async () => {
    const api = paidApi('owner')
    api.summaryDays = api.days.map((day) => ({ ...day, impressions: 100, ctr: 0.05 }))
    api.summaryHistory = {
      impressions: 200,
      ctr: 0.05,
      firstDay: '2026-10-03',
      newestDay: '2026-10-04',
    }
    const { container } = await render('?window=last28')

    expect(container.textContent).not.toContain('no longer on Pro')
  })

  test('the owner of a paid channel sees "Manage subscription" on Settings, whose click sends customer_portal_opened with no property and goes to the user\'s Portal the API answered', async () => {
    const api = paidApi('owner')
    const { container } = await render('settings')
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    vi.mocked(track).mockClear()

    try {
      expect(buttonsNamed(container, subscribeTexts.monthly)).toEqual([])
      await click(buttonNamed(container, manageSubscriptionText))

      expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'customer_portal_opened' }]])
      expect(
        api.requests.filter(({ method }) => method === 'POST').map(({ path }) => path),
      ).toEqual(['/api/me/portal'])
      expect(assign.mock.calls).toEqual([[fakePortalUrl]])
    } finally {
      assign.mockRestore()
    }
  })

  test('a refused Portal sends no event and goes nowhere', async () => {
    const api = paidApi('owner')
    const { container } = await render('settings')
    api.failNext('POST /api/me/portal')
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    vi.mocked(track).mockClear()

    try {
      await click(buttonNamed(container, manageSubscriptionText))

      expect(vi.mocked(track).mock.calls).toEqual([])
      expect(assign).not.toHaveBeenCalled()
      expect(container.querySelector('[role="alert"]')).not.toBeNull()
    } finally {
      assign.mockRestore()
    }
  })

  test('another member of a paid channel sees no "Manage subscription"', async () => {
    paidApi('member')
    const { container } = await render('settings')

    expect(buttonsNamed(container, manageSubscriptionText)).toEqual([])
  })
})

describe('the timing of the budget screens (creator-analytics#1053)', () => {
  // A clock, a performance observer and a page the test drives, as main.tsx hands the browser's.
  let time = 0
  const observed = new Map<ScreenTimingEntryType, (entries: ScreenTimingEntry[]) => void>()
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' as const })
  let stop: () => void = () => {}

  beforeEach(() => {
    time = 0
    stop = startScreenTiming({
      now: () => time,
      observe: (type, onEntries) => {
        observed.set(type, onEntries)
        return () => observed.delete(type)
      },
      document: page,
    })
  })
  afterEach(() => stop())

  const entries = (type: ScreenTimingEntryType, list: ScreenTimingEntry[]) =>
    observed.get(type)?.(list)
  const input = () => page.dispatchEvent(new Event('pointerdown'))
  const timingEvents = () =>
    vi
      .mocked(track)
      .mock.calls.map(([event]) => event)
      .filter(({ name }) => name === 'web_vital' || name === 'answer_shown')

  /** Opens the channel screen from its address with the page load's events sent, and clears them. */
  async function onTheList(address = '') {
    const shown = await render(address)
    input()
    vi.mocked(track).mockClear()
    return shown
  }

  test.each([
    ['the channel screen', '', '/app/', 'last28', 'miss'],
    ["a video's detail", `videos/${fakeVideo.id}`, '/app/videos/:id', 'last28', 'miss'],
    ['Audience', 'audience', '/app/audience', 'last28', 'miss'],
    ['the retention comparison', 'retention', '/app/retention', 'lifetime', 'stored'],
  ])(
    'opening %s from its address sends its load, from navigation start, and its LCP',
    async (_, address, screen, window, cache) => {
      installFakeApi()
      entries('largest-contentful-paint', [{ startTime: 1180.4, duration: 0 }])
      time = 1625

      await render(address)
      input()

      expect(timingEvents()).toEqual([
        { name: 'answer_shown', screen, trigger: 'load', window, cache, ms: 1625 },
        { name: 'web_vital', metric: 'LCP', value: 1180, screen },
      ])
    },
  )

  test('the click that opens Audience counts in the channel screen INP, though its entry comes after', async () => {
    installFakeApi()
    const { container } = await onTheList()

    // A browser reports the click's entry only once the next screen has painted.
    time = 3010
    await click(sidebarLink(container, audienceLinkText))
    entries('event', [{ startTime: 3000, duration: 184, interactionId: 4 }])
    await click(sidebarLink(container, retentionLinkText))

    expect(timingEvents()).toEqual([
      expect.objectContaining({ name: 'answer_shown', screen: '/app/audience', trigger: 'load' }),
      { name: 'web_vital', metric: 'INP', value: 184, screen: '/app/' },
      expect.objectContaining({ name: 'answer_shown', screen: '/app/retention', trigger: 'load' }),
    ])
  })

  test.each([
    ['a format', 'filter', 'format', (c: HTMLElement) => chooseFormat(c, 'Shorts')],
    [
      'the visibility',
      'filter',
      'visibility',
      (c: HTMLElement) => click(switchNamed(c, visibilitySwitchLabel)),
    ],
    ['a sort', 'sort', undefined, (c: HTMLElement) => click(headingNamed(c, 'Engaged views'))],
    ['a page', 'page', undefined, (c: HTMLElement) => click(linkNamed(c, 'Next page'))],
    ['a page size', 'page', undefined, (c: HTMLElement) => choose(c, pageSizeLabel, '50')],
    ['the window', 'window', undefined, (c: HTMLElement) => choose(c, 'Date range', 'last90')],
  ])(
    '%s change on the channel screen sends its answer shown with its trigger',
    async (_, trigger, filter, change) => {
      const api = installFakeApi()
      api.pageCount = 2
      const { container } = await onTheList()

      await change(container)

      expect(timingEvents()).toEqual([
        {
          name: 'answer_shown',
          screen: '/app/',
          trigger,
          ...(filter ? { filter } : {}),
          window: trigger === 'window' ? 'last90' : 'last28',
          cache: 'miss',
          ms: 0,
        },
      ])
    },
  )

  test('a change measures from the input to its answer, and an answer from the cache is a hit', async () => {
    const api = installFakeApi()
    const { container } = await onTheList()
    api.fromCache = true
    const reads = holdBoth(api, `GET /api/channels/${fakeChannel.id}/videos`)

    time = 4000
    await chooseFormat(container, 'Videos')
    time = 4385
    reads.release()
    await settle()

    expect(timingEvents()).toEqual([
      {
        name: 'answer_shown',
        screen: '/app/',
        trigger: 'filter',
        filter: 'format',
        window: 'last28',
        cache: 'hit',
        ms: 385,
      },
    ])
  })

  test('Back to the filter just had sends its answer shown', async () => {
    installFakeApi()
    const { container } = await onTheList()
    await chooseFormat(container, 'Shorts')
    vi.mocked(track).mockClear()

    await act(async () => window.history.back())
    await settle()

    expect(timingEvents()).toEqual([
      expect.objectContaining({ screen: '/app/', trigger: 'filter', filter: 'format' }),
    ])
  })

  test.each([
    ["a video's detail", `videos/${fakeVideo.id}`, '/app/videos/:id'],
    ['Audience', 'audience', '/app/audience'],
  ])('a window change on %s sends its answer shown', async (_, address, screen) => {
    const api = installFakeApi()
    const { container } = await onTheList(address)
    api.fromCache = true

    await choose(container, 'Date range', 'last90')

    expect(timingEvents()).toEqual([
      { name: 'answer_shown', screen, trigger: 'window', window: 'last90', cache: 'hit', ms: 0 },
    ])
  })

  test("the retention comparison's picker change measures the picker's own read, and a pick sends nothing", async () => {
    const api = installFakeApi()
    const [first, second] = comparedVideos(2) as [VideoRow, VideoRow]
    api.videos = [first, second]
    api.retentionCurves = [storedCurveOf(first, 1), storedCurveOf(second, 0.8)]
    const { container } = await onTheList('retention')

    await click(pickBoxOf(container, 'Video 1'))
    api.fromCache = true
    await choose(container, comparisonText.sort, 'averageViewPercentage')

    expect(timingEvents()).toEqual([
      {
        name: 'answer_shown',
        screen: '/app/retention',
        trigger: 'sort',
        window: 'lifetime',
        cache: 'hit',
        ms: 0,
      },
    ])
  })

  test('no timing event carries a channel ID, a video ID, an account or an address', async () => {
    const api = installFakeApi()
    api.pageCount = 2
    const { container } = await render(`videos/${fakeVideo.id}?channel=${fakeChannel.id}`)
    entries('event', [{ startTime: 3000, duration: 96, interactionId: 2 }])
    await click(linkNamed(container, 'Back to videos'))
    await chooseFormat(container, 'Shorts')
    await click(linkNamed(container, 'Next page'))
    await click(sidebarLink(container, audienceLinkText))
    await click(sidebarLink(container, retentionLinkText))
    input()

    const sent = JSON.stringify(timingEvents())
    expect(timingEvents().length).toBeGreaterThan(5)
    for (const held of [fakeChannel.id, fakeChannel.youtubeChannelId, fakeVideo.id, 'Ada', '@']) {
      expect(sent).not.toContain(held)
    }
    expect(sent).not.toContain('?')
    const screens = new Set(timingEvents().map((event) => 'screen' in event && event.screen))
    expect([...screens].sort()).toEqual([
      '/app/',
      '/app/audience',
      '/app/retention',
      '/app/videos/:id',
    ])
  })
})

// stillstats#240: Safe Browsing flagged stillstats.com as deceptive while the signed-out screen was
// a bare sign-in page with no logo, no way home and no footer. Every address a signed-out visitor
// can open sits in the site's own header and footer, from the site's partials, so the site and the
// app keep one copy of each.
describe("the signed-out screen sits in the site's header and footer (stillstats#240)", () => {
  test.each([
    ['the channel screen', ''],
    ['the upgrade screen', 'upgrade'],
  ])(
    "on %s, the site's header and footer are the site's own, around the sign-in screen",
    async (_screen, address) => {
      const { container } = await renderSignedOut(installFakeApi(), address)

      const header = container.querySelector('header.site-header')
      const main = container.querySelector('main')
      const footer = container.querySelector('footer.site-footer')
      expect({
        header: header?.outerHTML,
        footer: footer?.outerHTML,
        order: [
          header?.compareDocumentPosition(main as Node),
          main?.compareDocumentPosition(footer as Node),
        ],
      }).toEqual({
        header: htmlOf(siteShell.header),
        footer: htmlOf(siteShell.footer),
        order: [Node.DOCUMENT_POSITION_FOLLOWING, Node.DOCUMENT_POSITION_FOLLOWING],
      })
    },
  )

  // The homepage's "Subscribe" opens the upgrade screen, so signed out there the screen says why the
  // visitor signs in, and what Pro costs, before the sign-in button (stillstats#240).
  test.each([
    ['the channel screen', '', 'Sign in to Stillstats', false],
    ['the upgrade screen', 'upgrade', 'Sign in to subscribe to Stillstats Pro', true],
  ])(
    'on %s, the heading says why the visitor signs in, and only the upgrade screen adds a line under it',
    async (_screen, address, heading, lede) => {
      const { container } = await renderSignedOut(installFakeApi(), address)

      const h1 = container.querySelector('main h1')
      const next = h1?.nextElementSibling
      expect({
        heading: h1?.textContent,
        lede: Boolean(next?.matches('p.signed-out-lede') && next.textContent),
        signInFollows: Boolean(
          buttonNamed(container, 'Sign in with Google').compareDocumentPosition(h1 as Node) &
            Node.DOCUMENT_POSITION_PRECEDING,
        ),
      }).toEqual({ heading, lede, signInFollows: true })
    },
  )

  test("the header's wordmark links home, and the footer holds the site's policy and page links", async () => {
    const { container } = await renderSignedOut(installFakeApi(), '')

    const footer = container.querySelector('footer.site-footer')
    expect({
      wordmark: container.querySelector('header.site-header a.wordmark')?.getAttribute('href'),
      links: [...(footer?.querySelectorAll('nav a') ?? [])].map((link) =>
        link.getAttribute('href'),
      ),
    }).toEqual({
      wordmark: '/',
      links: ['/principles', '/privacy', '/terms', '/tools/thumbnail-preview', '/releases/'],
    })
  })

  test("the header's Extensions menu opens, and a click on one of its links sends site_nav_clicked", async () => {
    const { container } = await renderSignedOut(installFakeApi(), '')
    const extensions = container.querySelector<HTMLButtonElement>(
      '.site-nav-extensions button[aria-controls]',
    )
    const menu = container.querySelector<HTMLElement>('#site-nav-extensions-menu')

    await click(extensions as HTMLButtonElement)
    const opened = { expanded: extensions?.getAttribute('aria-expanded'), hidden: menu?.hidden }
    const chrome = menu?.querySelector<HTMLAnchorElement>('a[data-nav-link="chrome-extension"]')
    chrome?.addEventListener('click', (event) => event.preventDefault())
    vi.mocked(track).mockClear()
    await click(chrome as HTMLAnchorElement)

    expect({ opened, sent: vi.mocked(track).mock.calls }).toEqual({
      opened: { expanded: 'true', hidden: false },
      sent: [[{ name: 'site_nav_clicked', link: 'chrome-extension' }]],
    })
  })
})

/** `html` as the DOM writes it back, so markup compares to markup whatever its quoting. */
function htmlOf(html: string): string {
  const template = document.createElement('template')
  template.innerHTML = html
  return template.innerHTML
}

// The Average viewed card (stillstats#634): YouTube's own average view percentage for the range,
// which Everything holds right after average view duration. The video list and a video's screen
// keep their own "Average viewed", by average view duration, and Retention keeps each video's own
// whatever the layout.
describe('the Average viewed card (stillstats#634)', () => {
  const averageViewed = 'Average viewed'
  /** Everything as applied, the Average viewed card in it. */
  const everythingWithCard = (): Layout => appliedCopyOf('everything')
  /** The fake API with this layout saved. */
  function averageViewedApi(layout: Layout = everythingWithCard()): FakeApi {
    const api = installFakeApi({ layout })
    api.summaryAverageViewPercentage = { all: 134.2, short: 118.9 }
    // Days to chart, so the cards whose chart draws are toggles.
    api.summaryDays = [
      { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
      { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
    ].map((day) => ({ ...day, averageViewDuration: 200, averageViewPercentage: 41.3 }))
    return api
  }
  const gridTypesIn = (container: HTMLElement) => summaryGridIn(container).map(({ type }) => type)
  /** A summary card's grid child by its type, or null with none. */
  const gridCardOf = (container: HTMLElement, type: string) =>
    container.querySelector<HTMLElement>(`.summary-grid > [data-card-type="${type}"]`)
  const cardNumberOf = (container: HTMLElement, type: string) =>
    gridCardOf(container, type)?.querySelector('.card-number')?.textContent ?? null
  /** The items "Add card" lists under "Metric cards", each its name and whether it is disabled. */
  async function metricCardItemsIn(trigger: HTMLElement) {
    await click(trigger)
    const group = document.querySelector<HTMLElement>('[role="menu"] [role="group"]')
    const items = [...(group?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].map(
      (item) => [item.textContent, item.getAttribute('aria-disabled') === 'true'],
    )
    await press('Escape')
    return items
  }
  const layoutTypesOf = (body: unknown) =>
    (body as Preferences).layout?.cards.map(({ type }) => type) ?? []

  test("Everything holds the card a third of the row wide right after average view duration, showing YouTube's figure for the range in full past 100%, and toggles the chart", async () => {
    const api = averageViewedApi()
    const { container } = await render()

    expect(summaryWidthsIn(container).slice(5, 8)).toEqual([
      ['averageViewDuration', 4],
      ['averageViewPercentage', 4],
      ['impressions', 4],
    ])
    const card = gridCardOf(container, 'averageViewPercentage')
    expect(card?.querySelector('dt')?.textContent).toBe(averageViewed)
    expect(cardNumberOf(container, 'averageViewPercentage')).toBe('134.2%')
    if (!card) throw new Error('Missing Average viewed card')
    await click(buttonNamed(card, averageViewed))
    expect(savesOf(api).at(-1)).toEqual({ chartChoice: ['engagedViews', 'averageViewPercentage'] })
    expect(await readingAt(container, averageViewed, 0)).toBe('Average viewed 41.3%')
    await click(buttonNamed(card, averageViewed))
    expect(savesOf(api).at(-1)).toEqual({ chartChoice: ['engagedViews'] })
  })

  test.for([
    ['every format', '?window=last28', '134.2%', '112.5%'],
    ['Shorts', '?window=last28&format=short', '118.9%', '151.4%'],
  ] as const)(
    'with %s chosen, the card and the restored chart show that format\'s figures, with no "Show numbers as"',
    async ([_format, address, shown, daily]) => {
      const api = averageViewedApi()
      api.preferences = { ...api.preferences, chartChoice: ['averageViewPercentage'] }
      api.summaryDays = summaryDaysOf('2026-10-03', 2, (i) => ({
        averageViewPercentage: i ? 0 : 112.5,
      }))
      api.summaryDaysByFormat = {
        short: summaryDaysOf('2026-10-03', 2, (i) => ({ averageViewPercentage: i ? 0 : 151.4 })),
      }
      const { container } = await render(address)
      expect(cardNumberOf(container, 'averageViewPercentage')).toBe(shown)
      expect(chartLabels(container, '.metric-chart')).toEqual([daily, '0%'])
      expect(await readingAt(container, averageViewed, 0)).toBe(`Average viewed ${daily}`)
      expect(await readingAt(container, averageViewed, -1)).toBe('Average viewed 0%')
      expect(container.querySelector('.metric-charts-modes')).toBeNull()
    },
  )

  test('in Running total both lines keep their weekly figures and the higher earlier line sets the scale', async () => {
    const api = averageViewedApi()
    const sample = (extra: number) => (i: number) => ({
      averageViewPercentage: (i === 0 ? 20 : 140) + extra,
      engagedViews: i === 0 ? 1 : i === 1 ? 3 : 0,
      views: i === 0 ? 900 : 100,
    })
    api.summaryDays = summaryDaysOf('2026-09-02', 28, sample(0))
    api.summaryEarlier = earlierOver(summaryDaysOf('2026-08-05', 28, sample(50)))
    const { container } = await render(
      '?window=last28&group=week&chart=aggregate&card=watchTime,averageViewPercentage',
    )
    const heading = 'Average viewed by week'
    expect(chartIn(container, heading).querySelector('.chart-label')?.textContent).toBe('160%')
    expect(await readingAt(container, heading, 0)).toBe(
      'Average viewed 110%, Previous 28 days 160%, 5 of 7 days',
    )
    expect(await readingAt(container, heading, -1)).toBe(
      'Average viewed 0%, Previous 28 days 0%, 2 of 7 days',
    )
  })

  test.for([
    ['every day carries the figure', false, ['Watch hours', 'Views', 'Average viewed'], 1],
    ['a day lacks the figure', true, ['Watch hours', 'Views'], 0],
  ] as const)(
    'each day must carry the figure, the Average viewed chart draws only then and the other chosen charts always (%s)',
    async ([_case, missing, headings, toggles]) => {
      const api = averageViewedApi()
      api.summaryDays = summaryDaysOf('2026-10-03', 2, (i) =>
        missing && i ? {} : { averageViewPercentage: 41 },
      )
      const { container } = await render('?card=watchTime,views,averageViewPercentage')
      expect([...container.querySelectorAll('.metric-chart h2')].map((h) => h.textContent)).toEqual(
        headings,
      )
      expect(
        gridCardOf(container, 'averageViewPercentage')?.querySelectorAll('[aria-pressed]'),
      ).toHaveLength(toggles)
    },
  )

  test('an answer without the figure, as from the previous API image, leaves the card out and draws the rest', async () => {
    const api = averageViewedApi()
    delete api.summaryAverageViewPercentage
    const { container } = await render()

    expect(gridTypesIn(container)).toEqual(
      everythingWithCard()
        .cards.map(({ type }) => type)
        .filter((type) => type !== 'averageViewPercentage'),
    )
  })

  test('"Add card" on Revenue only lists the card under "Metric cards"', async () => {
    averageViewedApi(appliedCopyOf('revenue_only'))
    const { container } = await render()
    await startEditMode(container)

    const items = await metricCardItemsIn(buttonNamed(editBarIn(container), 'Add card'))

    expect(items.filter(([name]) => name === averageViewed)).toEqual([[averageViewed, false]])
    expect(items.map(([name]) => name)).toContain('Average view duration')
  })

  test('a creator adds the card, moves it, resizes it and removes it, and each "Done" saves the layout as shown', async () => {
    const api = averageViewedApi(appliedCopyOf('revenue_only'))
    const { container } = await render()
    const revenueOnly = appliedCopyOf('revenue_only').cards

    await startEditMode(container)
    await addCardFrom(buttonNamed(editBarIn(container), 'Add card'), averageViewed)
    expect(cardNumberOf(container, 'averageViewPercentage')).toBe('134.2%')
    // Focus is on the added card, last: one place earlier, then one column wider.
    await pressWith('ArrowLeft')
    await pressWith('ArrowRight', { shiftKey: true })
    await click(buttonNamed(editBarIn(container), 'Done'))

    const [first, second, ...rest] = revenueOnly
    expect((savesOf(api).at(-1) as Preferences).layout?.cards).toEqual([
      first,
      second,
      rest[0],
      { type: 'averageViewPercentage', width: 5 },
      ...rest.slice(1),
    ])
    expect(summaryWidthsIn(container)).toContainEqual(['averageViewPercentage', 5])

    await startEditMode(container)
    await click(buttonLabelled(container, `Remove ${averageViewed}`))
    await click(buttonNamed(editBarIn(container), 'Done'))
    expect((savesOf(api).at(-1) as Preferences).layout?.cards).toEqual(revenueOnly)
    expect(gridTypesIn(container)).not.toContain('averageViewPercentage')
  })

  test('applying Everything saves it with the card', async () => {
    vi.stubGlobal('confirm', () => true)
    const api = averageViewedApi(appliedCopyOf('revenue_only'))
    const { container } = await render()

    await applyLayout(container, 'Everything')

    const saved = layoutTypesOf(savesOf(api).at(-1))
    expect(saved.slice(saved.indexOf('averageViewDuration'), saved.indexOf('ctr'))).toEqual([
      'averageViewDuration',
      'averageViewPercentage',
      'impressions',
    ])
    expect(gridTypesIn(container)).toContain('averageViewPercentage')
  })

  test('"Reset preferences" leaves Everything, with the card on the summary', async () => {
    vi.stubGlobal('confirm', () => true)
    averageViewedApi(appliedCopyOf('revenue_only'))
    const { container } = await render('settings')

    await click(buttonNamed(container, 'Reset preferences'))
    await click(sidebarLink(container, videosLinkText))

    expect(gridTypesIn(container)).toContain('averageViewDuration')
    expect(gridTypesIn(container)).toContain('averageViewPercentage')
  })

  // The server has saved a reset once its answer's status lands, so a body lost after it must not
  // leave the tab on the layout from before: the reset reads the preferences again, or with that
  // read failed too, takes Everything as the server's is. It never sends the reset twice.
  test.for([
    ['read again', false],
    ['read again with that read failed', true],
  ] as const)(
    'a reset whose answer loses its body is %s, and the next edit saves the reset Everything with the edit',
    async ([_case, readFails]) => {
      vi.stubGlobal('confirm', () => true)
      const api = averageViewedApi(appliedCopyOf('revenue_only'))
      const { container } = await render('settings')
      const send = fetch
      vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
        const response = await send(input, init)
        if (String(input) === '/api/me/preferences' && init?.method === 'DELETE' && response.ok) {
          response.json = async () => {
            throw new TypeError('The connection closed while the body was read')
          }
          if (readFails) api.failNext('GET /api/me/preferences')
        }
        return response
      })

      await click(buttonNamed(container, 'Reset preferences'))
      const reset = api.preferences.layout?.cards ?? []
      await click(sidebarLink(container, videosLinkText))
      await startEditMode(container)
      await click(buttonLabelled(container, 'Remove Charts'))
      await click(buttonNamed(editBarIn(container), 'Done'))

      expect(reset).toEqual(appliedCopyOf('everything').cards)
      expect(api.preferences.layout?.cards).toEqual(reset.filter(({ type }) => type !== 'charts'))
      expect(
        api.requests.filter(
          ({ method, path }) => method === 'DELETE' && path === '/api/me/preferences',
        ),
      ).toHaveLength(1)
    },
  )

  test.for([
    [
      'the average view duration card removed and the Average viewed card kept',
      'averageViewDuration',
      false,
    ],
    [
      'the Average viewed card removed and the average view duration card kept',
      'averageViewPercentage',
      true,
    ],
  ] as const)(
    'with %s, the video list and a video\'s screen show their "Average viewed" by average view duration alone, and Retention shows each video\'s own',
    async ([_layout, removed, shownByDuration]) => {
      const layout = everythingWithCard()
      averageViewedApi({
        ...layout,
        cards: layout.cards.filter(({ type }) => type !== removed),
      })
      const { container } = await render()
      const headings = [...container.querySelectorAll('.video-list thead th')].map(
        ({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, ''),
      )
      expect(headings.includes(averageViewed)).toBe(shownByDuration)

      await click(linkNamed(container, 'A video'))
      const figures = [...container.querySelectorAll('.figures-smaller dt')].map(
        ({ textContent }) => textContent,
      )
      expect(figures.includes(averageViewed)).toBe(shownByDuration)
      rendered?.unmount()

      // Retention shows each video's own, whatever the metric set.
      const retention = await render('retention?window=lifetime')
      expect(retention.container.querySelector('.comparison-video-numbers')?.textContent).toContain(
        `${averageViewed} 42.5%`,
      )
    },
  )
})

describe('Average viewed without a release flag (stillstats#638)', () => {
  const withViewed = (): FakeApi => {
    const api = installFakeApi({ layout: appliedCopyOf('everything') })
    api.summaryAverageViewPercentage = { all: 41.3 }
    api.summaryDays = summaryDaysOf('2026-10-03', 2, () => ({
      averageViewDuration: 200,
      averageViewPercentage: 41.3,
    }))
    return api
  }

  test('after a reset whose reply is lost and whose follow-up read fails, no alert shows and the reset toast shows', async () => {
    vi.stubGlobal('confirm', () => true)
    const api = installFakeApi({ layout: appliedCopyOf('revenue_only') })
    const { container } = await render('settings')
    const send = fetch
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await send(input, init)
      if (String(input) === '/api/me/preferences' && init?.method === 'DELETE' && response.ok) {
        response.json = async () => {
          throw new TypeError('The connection closed while the body was read')
        }
        api.failNext('GET /api/me/preferences')
      }
      return response
    })

    await click(buttonNamed(container, 'Reset preferences'))

    expect(container.querySelector('p[role="alert"]')).toBeNull()
    expect(toastText()).toBe(preferencesResetNotice)
  })

  test("when a reset's DELETE rejects with no status, the failure alert shows, no toast shows, and the preferences on screen stay as they were", async () => {
    vi.stubGlobal('confirm', () => true)
    const api = installFakeApi({ currency: 'EUR', layout: appliedCopyOf('revenue_only') })
    const { container } = await render('settings')

    api.failNext('DELETE /api/me/preferences', 'network')
    await click(buttonNamed(container, 'Reset preferences'))

    expect(container.querySelector('p[role="alert"]')?.textContent).toBe(
      'TypeError: Failed to fetch',
    )
    expect(toastText()).toBeNull()
    expect(selectNamed(container, 'Currency').value).toBe('EUR')
    expect(api.preferences).toEqual({ currency: 'EUR', layout: appliedCopyOf('revenue_only') })
    await click(sidebarLink(container, videosLinkText))
    expect(
      [...container.querySelectorAll<HTMLElement>('.summary-grid > [data-card-type]')].map(
        (each) => each.dataset.cardType,
      ),
    ).toEqual(['revenue', 'getMoreViews'])
  })

  test('a failed first read of the preferences shows the fallback layout with Average viewed', async () => {
    const api = withViewed()
    api.failNext('GET /api/me/preferences')
    const { container } = await render()

    const types = summaryGridIn(container).map(({ type }) => type)
    expect(types).toContain('averageViewPercentage')
    expect(
      container.querySelector(
        '.summary-grid > [data-card-type="averageViewPercentage"] .card-number',
      )?.textContent,
    ).toBe('41.3%')
  })

  test('with an address naming charts and Average viewed saved, a chart toggle whose save fails goes back on screen and in the address', async () => {
    const api = withViewed()
    api.preferences = {
      ...api.preferences,
      chartChoice: ['watchTime', 'averageViewPercentage'],
    }
    const { container, address } = await render('?card=watchTime')

    api.failNext(savePreferences)
    const views = container.querySelector<HTMLElement>('.summary-grid > [data-card-type="views"]')
    if (!views) throw new Error('Missing Views card')
    await click(buttonNamed(views, 'Views'))

    expect([...container.querySelectorAll('.metric-chart h2')].map((h) => h.textContent)).toEqual([
      'Watch hours',
      'Average viewed',
    ])
    expect(address()).toBe('')
    expect(document.body.textContent).toContain(failedSaveNotice)
  })

  test('an address that names only Average viewed opens that chart', async () => {
    const api = withViewed()
    api.preferences = { ...api.preferences, chartChoice: ['watchTime'] }
    const { container } = await render('?card=averageViewPercentage')

    expect([...container.querySelectorAll('.metric-chart h2')].map((h) => h.textContent)).toEqual([
      'Average viewed',
    ])
  })
})
