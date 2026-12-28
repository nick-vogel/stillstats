// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API and drive it by its controls. What
// happy-dom cannot show, and what checks it instead, is at the top of `app-test-kit.ts`.

import { appliedCopyOf, type CardType, type Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  alertOf,
  applyLayout,
  buttonLabelled,
  buttonNamed,
  buttonsNamed,
  click,
  earningDetailApi,
  editBarIn,
  editBarOrNullIn,
  editCardOf,
  editCardsIn,
  entitlementsOf,
  holdBoth,
  layoutButtonsIn,
  layoutDialog,
  layoutDialogOrNull,
  linkNamed,
  menuItemNamed,
  nameDialog,
  nameDialogOrNull,
  nameFieldIn,
  nameWithoutHiddenOf,
  openLayoutDialogFrom,
  openMenuFrom,
  press,
  pressWith,
  render,
  rowAfter,
  savePreferences,
  savesOf,
  setAppHooks,
  setViewport,
  sidebarLayoutItemIn,
  sidebarNavIn,
  sidebarToggleIn,
  startEditMode,
  subscribedToOneBlock,
  summaryGridIn,
  summaryUploadLinkIn,
  summaryWidthsIn,
  switchNamed,
  toastText,
  typeInto,
} from './app-test-kit.ts'
import { type FakeApi, fakeChannel, fakeGoogleUrl, installFakeApi, settle } from './fake-api.ts'
import { layoutDialogCloseText } from './layout-dialog.ts'
import { saveAsNewLayoutText } from './layout-edit.ts'
import { everythingSaved, revenueOnlySaved } from './layout-seeds.ts'
import { failedSaveNotice } from './preferences.ts'
import {
  audienceLinkText,
  retentionLinkText,
  videosLinkText,
  whatsNewLinkText,
  yearReportLinkText,
} from './sidebar.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
// A video's screen with a retention curve loads the video player as it opens, so the fake player
// stands in for the one module that talks to YouTube, and no test here asks YouTube for anything.
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

setAppHooks()

// The layout (stillstats#126): the metric set comes from the current layout's metric cards, and
// the nav's Audience and Retention from its switches, whichever built-in layout it came from.
describe('the current layout', () => {
  const linkTextsIn = (nav: HTMLElement | null) =>
    [...(nav?.querySelectorAll('a') ?? [])].map((each) => each.textContent)
  const headingsOf = (container: HTMLElement) =>
    [...container.querySelectorAll('.video-list thead th')].map(({ textContent }) =>
      (textContent ?? '').replace(/[↑↓]/g, ''),
    )

  test('a layout of the engaged views and revenue cards, with Audience on and Retention off, shows their columns on the list and Audience without Retention in the nav', async () => {
    const api = installFakeApi({
      layout: {
        version: 1,
        cards: [
          { type: 'engagedViews', width: 6 },
          { type: 'revenue', width: 6 },
        ],
        audience: true,
        retention: false,
      },
      viewsColumn: true,
      watchTimeColumn: true,
    })
    api.channels = [{ ...fakeChannel, revenueConsentedAt: '2026-10-01T00:00:00.000Z' }]
    api.entitlements = entitlementsOf(subscribedToOneBlock, {
      channelId: fakeChannel.id,
      tier: 'paid',
      canManage: true,
    })
    api.listRevenue = { currency: 'USD', reported: true }
    api.listHistory = { firstDay: '2026-10-03', newestDay: '2026-10-04' }
    const { container } = await render()

    // Views and watch hours stay out though their switches are on, and the stored history's
    // impressions and CTR, the average viewed and the subscribers gained with them: the layout holds
    // no card for them, as the engaged views card puts engaged views alone in the set
    // (stillstats#133).
    expect(headingsOf(container)).toEqual([
      'Video',
      'Format',
      'Published',
      'Engaged views',
      'Revenue',
      'RPM',
    ])
    expect(linkTextsIn(sidebarNavIn(container))).toEqual([
      videosLinkText,
      audienceLinkText,
      yearReportLinkText,
      whatsNewLinkText,
      'Thumbnail preview',
      'Get more views',
    ])
  })

  test.for([
    ['the channel summary', ''],
    ["a video's detail screen", 'videos/video-1'],
  ] as const)(
    '%s draws the numbers table with its views column for a layout of the views card and the numbers table alone, with no chart',
    async ([, address]) => {
      const api = installFakeApi({
        layout: {
          version: 1,
          cards: [
            { type: 'views', width: 4 },
            { type: 'numbersTable', width: 12 },
          ],
          audience: true,
          retention: true,
        },
      })
      api.summaryDays = api.days
      const { container } = await render(address)

      expect(
        [...container.querySelectorAll('.numbers-table thead th')].map(({ textContent }) =>
          (textContent ?? '').replace(/[↑↓]/g, ''),
        ),
      ).toEqual(['Date', 'Views'])
      expect(container.querySelector('.metric-chart')).toBeNull()
    },
  )

  test('"Reset preferences" from Revenue only saves the Everything layout and brings Audience and Retention back', async () => {
    const api = installFakeApi(revenueOnlySaved)
    const { container } = await render('settings')
    expect(linkTextsIn(sidebarNavIn(container))).not.toContain(audienceLinkText)

    await click(buttonNamed(container, 'Reset preferences'))

    expect(api.preferences).toEqual(everythingSaved)
    expect(linkTextsIn(sidebarNavIn(container))).toEqual([
      videosLinkText,
      audienceLinkText,
      retentionLinkText,
      yearReportLinkText,
      whatsNewLinkText,
      'Thumbnail preview',
      'Get more views',
    ])
  })
})

// The grid (stillstats#127): the channel summary draws the current layout's cards in its order, each
// at its stored width, and the built-in layouts draw the summary the "Get more views" fix left.
describe('the channel summary on the grid', () => {
  const fakeDays = [
    { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]

  /** A paid channel whose summary carries a stored history, so its impressions and CTR show. */
  function withHistory(api: FakeApi): FakeApi {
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
    ]
    api.summaryHistory = {
      impressions: 100,
      ctr: 0.1,
      firstDay: '2026-10-03',
      newestDay: '2026-10-03',
    }
    return api
  }

  test('Everything draws engaged views, watch hours and revenue a third each, views, subscribers gained and average view duration a third each, impressions, CTR and Subscribers a third each (stillstats#152), then "Get more views" a third wide and one row high, the charts and the numbers table', async () => {
    withHistory(installFakeApi(everythingSaved))
    const { container } = await render()

    expect(summaryWidthsIn(container)).toEqual([
      ['engagedViews', 4],
      ['watchTime', 4],
      ['revenue', 4],
      ['views', 4],
      ['subscribersGained', 4],
      ['averageViewDuration', 4],
      ['averageViewPercentage', 4],
      ['impressions', 4],
      ['ctr', 4],
      ['subscribers', 4],
      ['getMoreViews', 4],
      ['charts', 12],
      ['numbersTable', 12],
    ])
    const getMoreViews = summaryGridIn(container).find(({ type }) => type === 'getMoreViews')
    expect(getMoreViews?.rows).toBe(1)
    // The cards are the summary's own, with their labels, and the link the summary's one.
    const cards = [...container.querySelectorAll('.summary-grid .card dt')]
    expect(cards.map(({ textContent }) => textContent)).toEqual([
      'Engaged views',
      'Watch hours',
      'Estimated revenue',
      'Views',
      'Subscribers gained',
      'Average view duration',
      'Average viewed',
      'Impressions',
      'Impressions click-through rate',
      'Subscribers',
    ])
    expect(
      summaryUploadLinkIn(container).closest('[data-card-type]')?.getAttribute('data-card-type'),
    ).toBe('getMoreViews')
  })

  test('Revenue only draws the revenue card a third wide, "Get more views" a third wide in a row of its own under it, the charts and the numbers table', async () => {
    const api = earningDetailApi(revenueOnlySaved)
    api.summaryDays = api.days
    api.summaryRevenue = {
      estimatedRevenue: 5.48,
      estimatedAdRevenue: 2.74,
      estimatedRedPartnerRevenue: 0,
      currency: 'USD',
      noFormatRevenue: 0,
      everyFormatRevenue: 5.48,
    }
    const { container } = await render()
    const grid = summaryGridIn(container)

    expect(summaryWidthsIn(container)).toEqual([
      ['revenue', 4],
      ['getMoreViews', 4],
      ['charts', 12],
      ['numbersTable', 12],
    ])
    const [revenue, getMoreViews] = grid
    expect({ column: getMoreViews?.column, row: getMoreViews?.row }).toEqual({
      column: 1,
      row: (revenue?.row ?? 0) + (revenue?.rows ?? 0),
    })
  })

  test("a layout from the fake API in another order and at other widths draws in that order at those widths, and the list's columns follow its metric set", async () => {
    installFakeApi({
      layout: {
        version: 1,
        cards: [
          { type: 'numbersTable', width: 8 },
          { type: 'revenue', width: 5 },
          { type: 'getMoreViews', width: 3 },
          { type: 'charts', width: 12 },
          { type: 'engagedViews', width: 6 },
        ],
        audience: true,
        retention: true,
      },
    }).summaryDays = fakeDays
    const { container } = await render()

    expect(summaryWidthsIn(container)).toEqual([
      ['numbersTable', 8],
      ['revenue', 5],
      ['getMoreViews', 3],
      ['charts', 12],
      ['engagedViews', 6],
    ])
    const headings = [...container.querySelectorAll('.video-list thead th')].map(
      ({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, ''),
    )
    expect(headings).toContain('Engaged views')
    expect(headings).not.toContain('Watch hours')
  })

  test('the cards flow in order and wrap: a card starts a new row when it does not fit in the columns left, each row starting after the last row of the one before', async () => {
    installFakeApi({
      layout: {
        version: 1,
        cards: [
          { type: 'engagedViews', width: 6 },
          { type: 'watchTime', width: 4 },
          { type: 'revenue', width: 3 },
          { type: 'charts', width: 12 },
        ],
        audience: true,
        retention: true,
      },
    }).summaryDays = fakeDays
    const { container } = await render()
    const grid = summaryGridIn(container)
    const [engagedViews, watchTime, revenue] = grid
    if (!engagedViews || !watchTime || !revenue) throw new Error('No first three cards')

    expect(grid.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['engagedViews', 1, 1],
      ['watchTime', 7, 1],
      ['revenue', 1, rowAfter(engagedViews, watchTime)],
      ['charts', 1, rowAfter(revenue)],
    ])
  })

  test('a free channel, whose summary carries no history, draws every card of Everything, the impressions and CTR cards among them (stillstats#133)', async () => {
    installFakeApi(everythingSaved).summaryDays = fakeDays
    const { container } = await render()

    expect(summaryGridIn(container).map(({ type }) => type)).toEqual(
      everythingSaved.layout?.cards.map(({ type }) => type),
    )
  })

  test("while Everything's summary is read, its placeholder holds every card's place, the impressions and CTR cards' among them, at the landed grid's places (stillstats#133)", async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const summary = holdBoth(api, 'GET /api/channels/c-1/summary')
    const { container } = await render()
    const placesIn = () =>
      [
        ...(container
          .querySelector('.placeholders')
          ?.querySelectorAll<HTMLElement>('.summary-grid > [data-card-type]') ?? []),
      ].map((place) => [
        place.dataset.cardType,
        Number(place.style.getPropertyValue('--card-column')),
        Number(place.style.getPropertyValue('--card-row')),
      ])
    const places = placesIn()

    await act(async () => summary.release())
    await settle()

    expect(places.map(([type]) => type)).toEqual(
      everythingSaved.layout?.cards.map(({ type }) => type),
    )
    expect(places).toEqual(
      summaryGridIn(container).map(({ type, column, row }) => [type, column, row]),
    )
  })

  // A part holds a place only where the page expects it to draw
  // (stillstats#333), so the channel has revenue consent, and the layout's revenue card draws the
  // revenue chart and the numbers table's revenue columns. With no engaged views card the RPM chart
  // draws nowhere, so the charts place holds the one chart place of the saved revenue chart.
  test("while the summary is read, its placeholder holds the layout's places in its order, at the same widths, the charts and the numbers table each their own", async () => {
    const api = earningDetailApi({
      layout: {
        version: 1,
        cards: [
          { type: 'numbersTable', width: 8 },
          { type: 'revenue', width: 5 },
          { type: 'getMoreViews', width: 3 },
          { type: 'charts', width: 12 },
        ],
        audience: true,
        retention: true,
      },
      chartChoice: ['revenue'],
    })
    holdBoth(api, 'GET /api/channels/c-1/summary')
    const { container } = await render()
    const places = [
      ...(container
        .querySelector('.placeholders')
        ?.querySelectorAll<HTMLElement>('.summary-grid > [data-card-type]') ?? []),
    ]

    expect(
      places.map((place) => [
        place.dataset.cardType,
        Number(place.style.getPropertyValue('--card-width')),
        place.querySelector(
          '.placeholder-card, .placeholder-short-card, .placeholder-table, .placeholder-chart',
        )?.classList[1],
      ]),
    ).toEqual([
      ['numbersTable', 8, 'placeholder-table'],
      ['revenue', 5, 'placeholder-card'],
      ['getMoreViews', 3, 'placeholder-short-card'],
      ['charts', 12, 'placeholder-chart'],
    ])
    expect(places[0]?.querySelector('.placeholder-chart')).toBeNull()
    expect(places[3]?.querySelector('.placeholder-table')).toBeNull()
    expect(places[3]?.querySelectorAll('.placeholder-chart')).toHaveLength(1)
  })
})

/** What the edit mode bar's live region says. */
function editAnnouncementIn(container: HTMLElement): string | null {
  return editBarIn(container).querySelector('[aria-live="polite"]')?.textContent ?? null
}

// stillstats#163: a charts or numbers table card that draws nothing leaves no blank row over the card
// after it. Limits: happy-dom lays nothing out, so this reads the row the grid gives each card; the
// browser walk's "the summary's gaps" step measures the gap.
describe('a card that draws nothing takes no row of the summary (stillstats#163)', () => {
  /** Each card of the grid that `selector` finds, by its type and the row it starts at. */
  const rowsIn = (container: HTMLElement, selector: string) =>
    [...container.querySelectorAll<HTMLElement>(`${selector} > *`)].map((card) => [
      card.dataset.cardType,
      Number(card.style.getPropertyValue('--card-row')),
    ])
  const { from: _from, ...revenueOnly } = appliedCopyOf('revenue_only')
  const cardsOf = (first: CardType): Preferences => ({
    layout: {
      ...revenueOnly,
      cards: [
        { type: first, width: 4 },
        { type: 'charts', width: 12 },
        { type: 'numbersTable', width: 12 },
        { type: 'getMoreViews', width: 4 },
      ],
    },
  })

  test.each([
    // Without revenue consent the days carry no revenue, so neither part draws.
    [
      'revenue',
      [
        ['revenue', 1],
        ['getMoreViews', 2],
      ],
    ],
    // Subscribers gained has a chart and no column in the numbers table.
    [
      'subscribersGained',
      [
        ['subscribersGained', 1],
        ['charts', 2],
        ['getMoreViews', 3],
      ],
    ],
  ] as const)(
    'with the %s card, the charts and the numbers table, "Get more views" sits right under the last card that draws, held and landed',
    async (first, rows) => {
      const api = installFakeApi(cardsOf(first))
      api.summaryDays = api.days.map((day) => ({ ...day, subscribersGained: 3 }))
      const summary = api.hold('GET /api/channels/c-1/summary')
      const { container } = await render()
      const held = rowsIn(container, '.placeholders .summary-grid')

      await act(async () => summary.release())
      await settle()

      expect(rowsIn(container, '.summary-grid')).toEqual(rows)
      expect(held).toEqual(rows)
    },
  )

  test('edit mode places the cards that draw nothing too, so a creator can move or remove them', async () => {
    installFakeApi(cardsOf('revenue'))
    const { container } = await render()

    await startEditMode(container)

    expect(rowsIn(container, '.summary-grid').map(([type]) => type)).toEqual([
      'revenue',
      'charts',
      'numbersTable',
      'getMoreViews',
    ])
  })
})

// Edit mode with the keyboard (stillstats#129): "Edit layout" in the layout dialog starts it on the
// channel summary, its bar holds "Add card", the Audience and Retention switches and "Done", and a
// focused card moves with the arrow keys and resizes with Shift and the arrow keys. The edits show
// on every screen at once, and "Done" saves them as the current layout.
describe('edit mode with the keyboard (stillstats#129)', () => {
  const fakeDays = [
    { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]
  const editRemoveButtonsIn = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLButtonElement>('.summary-grid button')].filter((each) =>
      each.getAttribute('aria-label')?.startsWith('Remove '),
    )

  test('"Edit layout" closes the dialog and starts edit mode, with the bar, a remove control on each card and focus on the first card; "Done" with no change ends it and saves nothing', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    expect(editBarOrNullIn(container)).toBeNull()
    expect(editCardsIn(container)).toEqual([])

    await startEditMode(container)

    expect(layoutDialogOrNull()).toBeNull()
    const bar = editBarIn(container)
    expect(buttonNamed(bar, 'Add card')).toBeTruthy()
    expect(switchNamed(bar, 'Audience').checked).toBe(true)
    expect(switchNamed(bar, 'Retention').checked).toBe(true)
    expect(buttonNamed(bar, 'Done')).toBeTruthy()
    expect(editCardsIn(container).map((card) => card.dataset.cardType)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'averageViewPercentage',
      'impressions',
      'ctr',
      'subscribers',
      'getMoreViews',
      'charts',
      'numbersTable',
    ])
    expect(editRemoveButtonsIn(container).map((each) => each.getAttribute('aria-label'))).toEqual([
      'Remove Engaged views',
      'Remove Watch hours',
      'Remove Estimated revenue',
      'Remove Views',
      'Remove Subscribers gained',
      'Remove Average view duration',
      'Remove Average viewed',
      'Remove Impressions',
      'Remove Impressions click-through rate',
      'Remove Subscribers',
      'Remove Get more views',
      'Remove Charts',
      'Remove Numbers table',
    ])
    expect(document.activeElement).toBe(editCardOf(container, 'engagedViews'))

    await click(buttonNamed(bar, 'Done'))

    expect(editBarOrNullIn(container)).toBeNull()
    expect(editCardsIn(container)).toEqual([])
    expect(editRemoveButtonsIn(container)).toEqual([])
    expect(savesOf(api)).toEqual([])
    expect(document.activeElement).toBe(sidebarLayoutItemIn(container))
  })

  test('the arrow keys move the focused card one place, earlier on the left and up arrows and later on the right and down arrows, never past either end, focus staying on it and each place announced with the width; "Done" saves the new order with the view', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    const order = () => editCardsIn(container).map((card) => card.dataset.cardType)

    await press('ArrowRight')
    expect(order().slice(0, 3)).toEqual(['watchTime', 'engagedViews', 'revenue'])
    expect(document.activeElement).toBe(editCardOf(container, 'engagedViews'))
    expect(editAnnouncementIn(container)).toBe(
      'Engaged views, place 2 of 13, 4 of 12 columns wide.',
    )
    expect(editCardOf(container, 'engagedViews').getAttribute('aria-label')).toBe(
      'Engaged views, place 2 of 13',
    )

    await press('ArrowDown')
    expect(order().slice(0, 3)).toEqual(['watchTime', 'revenue', 'engagedViews'])
    expect(document.activeElement).toBe(editCardOf(container, 'engagedViews'))
    expect(editAnnouncementIn(container)).toBe(
      'Engaged views, place 3 of 13, 4 of 12 columns wide.',
    )

    await press('ArrowUp')
    await press('ArrowLeft')
    expect(order().slice(0, 3)).toEqual(['engagedViews', 'watchTime', 'revenue'])
    expect(editAnnouncementIn(container)).toBe(
      'Engaged views, place 1 of 13, 4 of 12 columns wide.',
    )

    // The first card does not move earlier, and says its place again.
    await press('ArrowLeft')
    expect(order()[0]).toBe('engagedViews')
    expect(editAnnouncementIn(container)).toBe(
      'Engaged views, place 1 of 13, 4 of 12 columns wide.',
    )

    // The last card does not move later.
    await act(async () => editCardOf(container, 'numbersTable').focus())
    await press('ArrowRight')
    expect(order().at(-1)).toBe('numbersTable')
    expect(editAnnouncementIn(container)).toBe(
      'Numbers table, place 13 of 13, 12 of 12 columns wide.',
    )

    await act(async () => editCardOf(container, 'watchTime').focus())
    await press('ArrowLeft')
    await click(buttonNamed(editBarIn(container), 'Done'))

    const [first, second, ...rest] = everythingSaved.layout?.cards ?? []
    expect(savesOf(api)).toEqual([
      {
        layout: { ...everythingSaved.layout, cards: [second, first, ...rest] },
        view: 'everything',
      },
    ])
    expect(summaryWidthsIn(container).slice(0, 2)).toEqual([
      ['watchTime', 4],
      ['engagedViews', 4],
    ])
  })

  test('Shift and the right or left arrow widen or narrow the focused card by one column, never below its minimum or past the full row, each width announced with the place', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    const widthOf = (type: string) =>
      Number(editCardOf(container, type).style.getPropertyValue('--card-width'))

    await act(async () => editCardOf(container, 'revenue').focus())
    await pressWith('ArrowLeft', { shiftKey: true })
    expect(widthOf('revenue')).toBe(3)
    expect(editAnnouncementIn(container)).toBe(
      'Estimated revenue, place 3 of 13, 3 of 12 columns wide.',
    )
    expect(document.activeElement).toBe(editCardOf(container, 'revenue'))

    // 3 columns is the revenue card's minimum.
    await pressWith('ArrowLeft', { shiftKey: true })
    expect(widthOf('revenue')).toBe(3)
    expect(editAnnouncementIn(container)).toBe(
      'Estimated revenue, place 3 of 13, 3 of 12 columns wide.',
    )

    await pressWith('ArrowRight', { shiftKey: true })
    expect(widthOf('revenue')).toBe(4)
    expect(editAnnouncementIn(container)).toBe(
      'Estimated revenue, place 3 of 13, 4 of 12 columns wide.',
    )

    // The charts are the full row already.
    await act(async () => editCardOf(container, 'charts').focus())
    await pressWith('ArrowRight', { shiftKey: true })
    expect(widthOf('charts')).toBe(12)
    expect(editAnnouncementIn(container)).toBe('Charts, place 12 of 13, 12 of 12 columns wide.')

    // Shift with the up or down arrow, and an arrow with another modifier, do nothing.
    await pressWith('ArrowLeft', { shiftKey: true })
    expect(widthOf('charts')).toBe(11)
    await pressWith('ArrowUp', { shiftKey: true })
    await pressWith('ArrowLeft', { altKey: true })
    expect(editCardsIn(container).map((card) => card.dataset.cardType)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'averageViewPercentage',
      'impressions',
      'ctr',
      'subscribers',
      'getMoreViews',
      'charts',
      'numbersTable',
    ])
    expect(widthOf('charts')).toBe(11)
  })

  // stillstats#189: a polite live region speaks only when its content changes, so a press that
  // changes nothing has to change the region too. Its text alone reads the same either way.
  // Limits: happy-dom has no screen reader; this reads the region's DOM changes, not speech.
  test.each([
    {
      end: 'the first card moved earlier',
      type: 'engagedViews',
      back: 'ArrowRight',
      shiftKey: false,
    },
    { end: 'a card narrowed at its minimum', type: 'revenue', back: null, shiftKey: true },
  ])('$end is announced again', async ({ type, back, shiftKey }) => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await act(async () => editCardOf(container, type).focus())
    // To the end: the first place by a move there and back, the 3 column minimum from 4 columns.
    if (back) await pressWith(back, { shiftKey })
    await pressWith('ArrowLeft', { shiftKey })
    const atEnd = summaryWidthsIn(container)
    const region = editBarIn(container).querySelector('[aria-live="polite"]')
    if (!region) throw new Error('No live region in the edit mode bar')
    expect(region.textContent).not.toBe('')
    let changes = 0
    const count = (records: MutationRecord[]) => {
      changes += records.length
    }
    const observer = new MutationObserver(count)
    observer.observe(region, { childList: true, characterData: true, subtree: true })

    await pressWith('ArrowLeft', { shiftKey })

    count(observer.takeRecords())
    observer.disconnect()
    expect(summaryWidthsIn(container)).toEqual(atEnd)
    expect(region.isConnected).toBe(true)
    expect(region.textContent).not.toBe('')
    expect(changes).toBeGreaterThan(0)
  })

  test('an arrow key pressed on a control inside a card moves nothing', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    const before = summaryWidthsIn(container)
    const control = editCardOf(container, 'charts').querySelector<HTMLElement>('button')
    if (!control) throw new Error('No control in the charts card')

    await act(async () => control.focus())
    await press('ArrowRight')
    await pressWith('ArrowRight', { shiftKey: true })

    expect(summaryWidthsIn(container)).toEqual(before)
    expect(editAnnouncementIn(container)).toBe('')
  })

  test('"Add card" lists the groups in order, each card type the layout holds disabled; a pick adds the card last at its width, with focus on it and the add announced, and reads the summary no second time', async () => {
    const api = installFakeApi(revenueOnlySaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    const summaryReads = () => api.requests.filter(({ path }) => path.endsWith('/summary')).length
    const readsBefore = summaryReads()

    await click(buttonNamed(editBarIn(container), 'Add card'))

    const menu = document.querySelector<HTMLElement>('[role="menu"]')
    if (!menu) throw new Error('No "Add card" menu open')
    const groups = [...menu.querySelectorAll<HTMLElement>('[role="group"]')].map((group) => ({
      label: (group.getAttribute('aria-labelledby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
        .trim(),
      cards: [...group.querySelectorAll<HTMLElement>('[role="menuitem"]')].map((item) => [
        item.textContent,
        item.getAttribute('aria-disabled') === 'true',
      ]),
    }))
    expect(groups).toEqual([
      {
        label: 'Metric cards',
        cards: [
          ['Engaged views', false],
          ['Watch hours', false],
          ['Estimated revenue', true],
          ['Views', false],
          ['Average view duration', false],
          ['Average viewed', false],
          ['Impressions', false],
          ['Impressions click-through rate', false],
        ],
      },
      {
        label: 'Subscribers',
        cards: [
          ['Subscribers', false],
          ['Subscribers gained', false],
        ],
      },
      { label: 'Charts', cards: [['Charts', true]] },
      { label: 'Numbers table', cards: [['Numbers table', true]] },
      { label: 'Get more views', cards: [['Get more views', true]] },
    ])

    const watchHours = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === 'Watch hours',
    )
    if (!watchHours) throw new Error('No Watch hours item')
    await click(watchHours)

    expect(summaryWidthsIn(container)).toEqual([
      ['revenue', 4],
      ['getMoreViews', 4],
      ['charts', 12],
      ['numbersTable', 12],
      ['watchTime', 4],
    ])
    expect(document.activeElement).toBe(editCardOf(container, 'watchTime'))
    expect(editAnnouncementIn(container)).toBe('Watch hours added, place 5 of 5.')
    expect(editCardOf(container, 'watchTime').querySelector('dt')?.textContent).toBe('Watch hours')
    expect(summaryReads()).toBe(readsBefore)
  })

  test('a card\'s remove control takes it out, with focus on the card now in its place, else the one before, else "Add card", each removal announced, and reads the summary no second time', async () => {
    const api = installFakeApi(revenueOnlySaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    const summaryReads = () => api.requests.filter(({ path }) => path.endsWith('/summary')).length
    const readsBefore = summaryReads()
    const remove = (name: string) => buttonLabelled(container, `Remove ${name}`)

    await click(remove('Get more views'))
    expect(summaryWidthsIn(container).map(([type]) => type)).toEqual([
      'revenue',
      'charts',
      'numbersTable',
    ])
    expect(document.activeElement).toBe(editCardOf(container, 'charts'))
    expect(editAnnouncementIn(container)).toBe('Get more views removed.')

    await click(remove('Numbers table'))
    expect(document.activeElement).toBe(editCardOf(container, 'charts'))
    expect(editAnnouncementIn(container)).toBe('Numbers table removed.')

    await click(remove('Estimated revenue'))
    await click(remove('Charts'))
    expect(editCardsIn(container)).toEqual([])
    expect(document.activeElement).toBe(buttonNamed(editBarIn(container), 'Add card'))
    expect(editAnnouncementIn(container)).toBe('Charts removed.')
    expect(summaryReads()).toBe(readsBefore)
  })

  test('on a free channel the impressions and CTR cards say no history is stored in edit mode as out of it (stillstats#133), and can be moved and removed', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    expect(summaryWidthsIn(container).map(([type]) => type)).toContain('impressions')

    await startEditMode(container)

    expect(editCardOf(container, 'impressions').querySelector('dt')?.textContent).toBe(
      'Impressions',
    )
    expect(editCardOf(container, 'impressions').textContent).toContain(
      'No stored history in this range',
    )
    const place = () => editCardOf(container, 'impressions').getAttribute('aria-label')
    expect(place()).toBe('Impressions, place 8 of 13')
    await act(async () => editCardOf(container, 'impressions').focus())
    await press('ArrowLeft')
    expect(place()).toBe('Impressions, place 7 of 13')
    await click(buttonLabelled(container, 'Remove Impressions'))
    await click(buttonNamed(editBarIn(container), 'Done'))

    expect(savesOf(api)).toEqual([
      {
        layout: {
          ...everythingSaved.layout,
          cards: everythingSaved.layout?.cards.filter(({ type }) => type !== 'impressions'),
        },
        view: 'everything',
      },
    ])
    expect(summaryWidthsIn(container).map(([type]) => type)).not.toContain('impressions')
    expect(summaryWidthsIn(container).map(([type]) => type)).toContain('ctr')
  })

  test('removing the revenue card takes the Revenue column off the list at once, and after "Done" the detail screen shows no revenue; adding it back in a second edit returns both', async () => {
    const api = earningDetailApi(everythingSaved)
    api.summaryDays = api.days
    api.listRevenue = { currency: 'USD', reported: true }
    const { container } = await render()
    const headings = () =>
      [...container.querySelectorAll('.video-list thead th')].map(({ textContent }) =>
        (textContent ?? '').replace(/[↑↓]/g, ''),
      )
    const detailLabels = () =>
      [...container.querySelectorAll('.cards > div dt')].map(({ textContent }) => textContent)
    expect(headings()).toContain('Revenue')

    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Estimated revenue'))

    expect(headings()).not.toContain('Revenue')
    expect(editBarOrNullIn(container)).not.toBeNull()

    await click(buttonNamed(editBarIn(container), 'Done'))
    await click(linkNamed(container, 'A video'))
    expect(detailLabels()).not.toContain('Estimated revenue')
    expect(detailLabels()).toContain('Engaged views')

    await click(linkNamed(container, 'Back to videos'))
    await startEditMode(container)
    await click(buttonNamed(editBarIn(container), 'Add card'))
    const revenue = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === 'Estimated revenue',
    )
    if (!revenue) throw new Error('No Estimated revenue item')
    await click(revenue)

    expect(headings()).toContain('Revenue')
    await click(buttonNamed(editBarIn(container), 'Done'))
    await click(linkNamed(container, 'A video'))
    expect(detailLabels()).toContain('Estimated revenue')
  })

  test('the Audience and Retention switches take each screen out of the nav at once and bring it back, and "Done" saves them', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    const navLinks = () =>
      [...(sidebarNavIn(container)?.querySelectorAll('a') ?? [])].map((each) => each.textContent)
    await startEditMode(container)

    await click(switchNamed(editBarIn(container), 'Audience'))
    expect(navLinks()).not.toContain(audienceLinkText)
    expect(navLinks()).toContain(retentionLinkText)
    await click(switchNamed(editBarIn(container), 'Audience'))
    expect(navLinks()).toContain(audienceLinkText)

    await click(switchNamed(editBarIn(container), 'Retention'))
    expect(navLinks()).not.toContain(retentionLinkText)
    expect(navLinks()).toContain(audienceLinkText)
    expect(savesOf(api)).toEqual([])

    await click(buttonNamed(editBarIn(container), 'Done'))

    expect(savesOf(api)).toEqual([
      { layout: { ...everythingSaved.layout, retention: false }, view: 'everything' },
    ])
    expect(navLinks()).not.toContain(retentionLinkText)
  })

  test('a whole edit, from "Edit layout" to "Done", sends no event', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    vi.mocked(track).mockClear()

    await startEditMode(container)
    await press('ArrowRight')
    await pressWith('ArrowLeft', { shiftKey: true })
    await click(buttonLabelled(container, 'Remove Numbers table'))
    await click(buttonNamed(editBarIn(container), 'Add card'))
    const numbersTable = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === 'Numbers table',
    )
    if (!numbersTable) throw new Error('No Numbers table item')
    await click(numbersTable)
    await click(switchNamed(editBarIn(container), 'Audience'))
    await click(switchNamed(editBarIn(container), 'Retention'))
    await click(buttonNamed(editBarIn(container), 'Done'))

    expect(savesOf(api)).toHaveLength(1)
    expect(vi.mocked(track)).not.toHaveBeenCalled()
  })

  test('leaving the channel screen during edit mode ends it and saves the draft, as "Done" does', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container, address } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))

    await click(linkNamed(container, 'A video'))

    expect(address()).toBe('videos/video-1')
    expect(editBarOrNullIn(container)).toBeNull()
    expect(savesOf(api)).toEqual([
      {
        layout: {
          ...everythingSaved.layout,
          cards: everythingSaved.layout?.cards.filter(({ type }) => type !== 'watchTime'),
        },
        view: 'everything',
      },
    ])
  })

  test('opening the Year report during edit mode ends it and saves the draft too (stillstats#677)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container, address } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))

    await click(linkNamed(container, yearReportLinkText))

    expect(address()).toBe('year-report')
    expect(editBarOrNullIn(container)).toBeNull()
    expect(savesOf(api)).toEqual([
      {
        layout: {
          ...everythingSaved.layout,
          cards: everythingSaved.layout?.cards.filter(({ type }) => type !== 'watchTime'),
        },
        view: 'everything',
      },
    ])
  })

  test('"Edit layout" waits for the preferences read, so the draft is the stored layout and "Done" with no change saves nothing over it', async () => {
    const api = installFakeApi(revenueOnlySaved)
    api.summaryDays = fakeDays
    const read = api.hold('GET /api/me/preferences')
    const { container } = await render()

    expect(buttonsNamed(await openLayoutDialogFrom(container), 'Edit layout')).toEqual([])
    await act(async () => read.release())
    await settle()
    await click(buttonNamed(layoutDialog(), 'Edit layout'))

    expect(editCardsIn(container).map((card) => card.dataset.cardType)).toEqual(
      revenueOnlySaved.layout?.cards.map(({ type }) => type),
    )
    await click(buttonNamed(editBarIn(container), 'Done'))
    expect(savesOf(api)).toEqual([])
    expect(api.preferences.layout).toEqual(revenueOnlySaved.layout)
  })

  test('a failed preferences read offers no "Edit layout", so no draft of the default layout is saved over the stored one', async () => {
    const api = installFakeApi(revenueOnlySaved)
    api.summaryDays = fakeDays
    api.failNext('GET /api/me/preferences')
    const { container } = await render()
    expect(alertOf(container)).toBe('Error: The API answered 500')

    expect(buttonsNamed(await openLayoutDialogFrom(container), 'Edit layout')).toEqual([])
    expect(savesOf(api)).toEqual([])
    expect(api.preferences.layout).toEqual(revenueOnlySaved.layout)
  })

  test('"Edit layout" pressed on Settings lands on the channel screen in edit mode', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container, address } = await render('settings')

    await startEditMode(container)

    expect(address()).not.toContain('settings')
    expect(editBarOrNullIn(container)).not.toBeNull()
    expect(document.activeElement).toBe(editCardOf(container, 'engagedViews'))
  })

  test('applying a layout from the dialog during edit mode drops the draft and saves the layout applied', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))

    await applyLayout(container, 'Revenue only')

    expect(editBarOrNullIn(container)).toBeNull()
    expect(savesOf(api)).toEqual([{ ...revenueOnlySaved, view: 'revenue' }])
    // Without revenue consent, the charts and the numbers table draw nothing (stillstats#163).
    expect(summaryWidthsIn(container).map(([type]) => type)).toEqual(['revenue', 'getMoreViews'])
  })

  test('a failed save of a layout applied from the dialog during edit mode brings edit mode back with the draft, which "Done" saves (stillstats#185)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))

    api.failNext(savePreferences)
    await applyLayout(container, 'Revenue only')

    expect(toastText()).toBe(failedSaveNotice)
    await click(buttonNamed(editBarIn(container), 'Done'))
    expect(api.preferences.layout).toEqual({
      ...everythingSaved.layout,
      cards: everythingSaved.layout?.cards.filter(({ type }) => type !== 'watchTime'),
    })
  })

  // The layout stored under edit mode moves while the creator edits nothing (stillstats#171).
  /** Presses "Done", or does nothing when edit mode ended by itself as the stored layout moved. */
  async function endEditMode(container: HTMLElement): Promise<void> {
    if (editBarOrNullIn(container)) await click(buttonNamed(editBarIn(container), 'Done'))
    expect(editBarOrNullIn(container)).toBeNull()
  }

  test('a "Reset preferences" that lands during edit mode stays: "Done" with no change saves nothing over it (stillstats#171)', async () => {
    const api = installFakeApi(revenueOnlySaved)
    api.summaryDays = fakeDays
    const { container } = await render('settings')
    const reset = api.hold('DELETE /api/me/preferences')
    await click(buttonNamed(container, 'Reset preferences'))
    await startEditMode(container)
    await act(async () => reset.release())
    await settle()
    expect(api.preferences.layout?.from).toEqual({ builtIn: 'everything' })

    await endEditMode(container)

    expect(savesOf(api)).toEqual([])
    expect(api.preferences.layout?.from).toEqual({ builtIn: 'everything' })
  })

  // Edits whose save is still out when "Reset preferences" is pressed, and edit mode started again
  // over them with nothing edited since.
  async function editedThenReset() {
    const api = installFakeApi(revenueOnlySaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(switchNamed(editBarIn(container), 'Audience'))
    const save = api.hold(savePreferences)
    await openMenuFrom(container)
    await click(menuItemNamed('Settings'))
    await click(buttonNamed(container, 'Reset preferences'))
    await startEditMode(container)
    return { api, container, save }
  }
  async function endEditModeBy(way: string, container: HTMLElement): Promise<void> {
    if (way === 'Done') await click(buttonNamed(editBarIn(container), way))
    else if (way === 'A video') await click(linkNamed(container, way))
    else {
      await openMenuFrom(container)
      await click(menuItemNamed(way))
    }
  }

  test.each(['Sign out', 'Done'])(
    '"%s" with no change, pressed while an earlier edit and the reset after it are still out, saves nothing over the reset (stillstats#171)',
    async (way) => {
      const { api, container, save } = await editedThenReset()

      await endEditModeBy(way, container)
      await act(async () => save.release())
      await settle()

      expect(savesOf(api)).toHaveLength(1)
      expect(api.preferences.layout?.from).toEqual({ builtIn: 'everything' })
    },
  )

  test.each(['Sign out', 'Done', 'A video'])(
    '"%s" with no change, once an earlier edit failed to save and the reset after it landed, saves nothing over the reset (stillstats#171)',
    async (way) => {
      const { api, container, save } = await editedThenReset()
      await act(async () => save.fail())
      await settle()

      await endEditModeBy(way, container)
      await settle()

      expect(savesOf(api)).toHaveLength(1)
      expect(api.preferences.layout?.from).toEqual({ builtIn: 'everything' })
    },
  )

  test('an apply that fails during edit mode stays undone: "Done" with no change does not save it (stillstats#171)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    const apply = api.hold(savePreferences)
    await applyLayout(container, 'Revenue only')
    await startEditMode(container)
    await act(async () => apply.fail())
    await settle()
    expect(toastText()).toBe(failedSaveNotice)

    await endEditMode(container)

    // The failed apply's own save alone.
    expect(savesOf(api)).toEqual([{ ...revenueOnlySaved, view: 'revenue' }])
    expect(api.preferences.layout).toEqual(everythingSaved.layout)
  })

  test('a window narrowed below 48rem during edit mode ends it and saves the draft', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))

    try {
      // happy-dom's media query list starts each listener as not matching, so it sends no change
      // on the first narrowing from a wide window: a resize to another wide size first brings each
      // listener in step with the window, as a browser's is from the start. happy-dom sends no resize
      // for the same size.
      await act(async () => setViewport({ width: 1025, height: 768 }))
      await act(async () => setViewport({ width: 375, height: 812 }))
      await settle()

      expect(editBarOrNullIn(container)).toBeNull()
      expect(savesOf(api)).toEqual([
        {
          layout: {
            ...everythingSaved.layout,
            cards: everythingSaved.layout?.cards.filter(({ type }) => type !== 'watchTime'),
          },
          view: 'everything',
        },
      ])
    } finally {
      setViewport({ width: 1024, height: 768 })
    }
  })

  test('the layout dialog holds "Edit layout" after the layouts from 48rem, and none below it, from the Menu', async () => {
    installFakeApi(everythingSaved)
    const { container } = await render()
    const wide = await openLayoutDialogFrom(container)
    expect([...wide.querySelectorAll('button')].map((each) => nameWithoutHiddenOf(each))).toEqual([
      'Everything',
      'Revenue only',
      'Edit layout',
      layoutDialogCloseText,
    ])
    await press('Escape')

    try {
      // The happy-dom step the narrowing test above explains.
      await act(async () => setViewport({ width: 1025, height: 768 }))
      await act(async () => setViewport({ width: 375, height: 812 }))
      await settle()

      const narrow = await openLayoutDialogFrom(container)
      expect(buttonsNamed(narrow, 'Edit layout')).toEqual([])
      expect(layoutButtonsIn(narrow)).toHaveLength(2)
    } finally {
      setViewport({ width: 1024, height: 768 })
    }
  })

  // Beside the open sidebar the grid has its 12 columns only from a wider window (the browser walk
  // measures them), and the sidebar is a column only on a window tall enough for it.
  test.each<{
    window: string
    size: { width: number; height: number }
    open: boolean
    offered: boolean
  }>([
    {
      window: '900px wide beside the open sidebar',
      size: { width: 900, height: 768 },
      open: true,
      offered: false,
    },
    {
      window: '900px wide beside the collapsed sidebar',
      size: { width: 900, height: 768 },
      open: false,
      offered: true,
    },
    {
      window: '900px wide and too short for the sidebar',
      size: { width: 900, height: 700 },
      open: true,
      offered: true,
    },
    {
      window: '960px wide beside the open sidebar',
      size: { width: 960, height: 768 },
      open: true,
      offered: true,
    },
  ])(
    'a window $window offers "Edit layout": $offered (stillstats#194)',
    async ({ size, open, offered }) => {
      installFakeApi({ ...everythingSaved, sidebarOpen: open })
      setViewport(size)
      try {
        const { container } = await render()
        const dialog = await openLayoutDialogFrom(container)

        expect(buttonsNamed(dialog, 'Edit layout')).toHaveLength(offered ? 1 : 0)
      } finally {
        setViewport({ width: 1024, height: 768 })
      }
    },
  )

  test('opening the sidebar on a 900px window during edit mode ends it and saves the draft (stillstats#194)', async () => {
    const api = installFakeApi({ ...everythingSaved, sidebarOpen: false })
    api.summaryDays = fakeDays
    setViewport({ width: 900, height: 768 })
    try {
      const { container } = await render()
      await startEditMode(container)
      await click(buttonLabelled(container, 'Remove Watch hours'))
      await click(sidebarToggleIn(container))
      await settle()

      expect(editBarOrNullIn(container)).toBeNull()
      expect(api.preferences.sidebarOpen).toBe(true)
      expect(api.preferences.layout?.cards).toEqual(
        everythingSaved.layout?.cards.filter(({ type }) => type !== 'watchTime'),
      )
    } finally {
      setViewport({ width: 1024, height: 768 })
    }
  })

  test('a failed save on "Done" leaves focus on "Done", so a keyboard user can press it again (stillstats#122)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    const save = api.hold(savePreferences)
    const done = buttonNamed(editBarIn(container), 'Done')

    done.focus()
    await click(done)
    // Chrome moves focus to the body once the focused button is disabled for the save, by the
    // focus fixup rule; happy-dom keeps it on the button, so the test moves it as Chrome does.
    expect(done.disabled).toBe(true)
    document.body.focus()
    expect(document.activeElement).toBe(document.body)
    await act(async () => save.fail())
    await settle()

    expect(toastText()).toBe(failedSaveNotice)
    expect(document.activeElement).toBe(buttonNamed(editBarIn(container), 'Done'))
  })

  test('a failed save on "Done" says so and keeps edit mode and the draft, and "Done" again saves the draft and ends edit mode', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    const chartsCard = () => container.querySelector('.summary-grid > [data-card-type="charts"]')
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    api.failNext(savePreferences)

    await click(buttonNamed(editBarIn(container), 'Done'))

    expect(toastText()).toBe(failedSaveNotice)
    expect(editBarOrNullIn(container)).not.toBeNull()
    expect(chartsCard()).toBeNull()

    await click(buttonNamed(editBarIn(container), 'Done'))

    expect(editBarOrNullIn(container)).toBeNull()
    expect(chartsCard()).toBeNull()
    const withoutCharts = [
      'engagedViews',
      'watchTime',
      'revenue',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'averageViewPercentage',
      'impressions',
      'ctr',
      'subscribers',
      'getMoreViews',
      'numbersTable',
    ]
    expect(
      savesOf(api).map((body) => (body as Preferences).layout?.cards.map(({ type }) => type)),
    ).toEqual([withoutCharts, withoutCharts])
  })

  test('"Continue to Google" for the revenue consent a card asks for in edit mode leaves the page with the draft saved (stillstats#172)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))
    // The page goes to Google here, so only what the server holds by now outlives it.
    let heldAtLeave: (string | undefined)[] | undefined
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {
      heldAtLeave = api.preferences.layout?.cards.map(({ type }) => type)
    })

    try {
      await click(buttonNamed(editCardOf(container, 'revenue'), 'Give revenue consent'))
      await click(buttonNamed(container, 'Continue to Google'))

      expect(assign.mock.calls).toEqual([[fakeGoogleUrl]])
      expect(heldAtLeave).toEqual(
        everythingSaved.layout?.cards
          .map(({ type }) => type)
          .filter((type) => type !== 'watchTime'),
      )
    } finally {
      assign.mockRestore()
    }
  })

  test('a failed save on "Continue to Google" from edit mode says so and keeps the page, edit mode and the draft (stillstats#172)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})

    try {
      await click(buttonNamed(editCardOf(container, 'revenue'), 'Give revenue consent'))
      api.failNext(savePreferences)
      await click(buttonNamed(container, 'Continue to Google'))

      expect(assign).not.toHaveBeenCalled()
      expect(toastText()).toBe(failedSaveNotice)
      expect(buttonsNamed(container, 'Continue to Google')).toEqual([])
      expect(editCardsIn(container).map((card) => card.dataset.cardType)).not.toContain('watchTime')
    } finally {
      assign.mockRestore()
    }
  })

  test('"Cancel" while "Continue to Google" waits for the draft\'s save keeps the page once it lands, and an edit undone after it is saved by "Done" (stillstats#172)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(switchNamed(editBarIn(container), 'Audience'))
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})

    try {
      await click(buttonNamed(editCardOf(container, 'revenue'), 'Give revenue consent'))
      const save = api.hold(savePreferences)
      await click(buttonNamed(container, 'Continue to Google'))
      await click(buttonNamed(container, 'Cancel'))
      await act(async () => save.release())
      await settle()

      expect(assign).not.toHaveBeenCalled()
      expect(api.preferences.layout?.audience).toBe(false)
      await click(switchNamed(editBarIn(container), 'Audience'))
      await click(buttonNamed(editBarIn(container), 'Done'))
      expect(api.preferences.layout).toEqual(everythingSaved.layout)
    } finally {
      assign.mockRestore()
    }
  })

  test('"Sign out" in edit mode saves the draft while the session still lasts, and sends no save after it (stillstats#173)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))
    await openMenuFrom(container)
    const before = api.requests.length

    await click(menuItemNamed('Sign out'))

    expect(buttonNamed(container, 'Sign in with Google')).toBeTruthy()
    const writes = api.requests.slice(before).filter(({ method }) => method !== 'GET')
    expect(writes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      savePreferences,
      'POST /api/auth/sign-out',
    ])
  })

  test.each(['fails', 'hangs'])(
    '"Sign out" in edit mode signs out when the save of the draft %s (stillstats#173)',
    async (how) => {
      const api = installFakeApi(everythingSaved)
      api.summaryDays = fakeDays
      const { container } = await render()
      await startEditMode(container)
      await click(buttonLabelled(container, 'Remove Watch hours'))
      await openMenuFrom(container)
      const before = api.requests.length
      if (how === 'fails') api.failNext(savePreferences)
      else api.hold(savePreferences)
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

      await click(menuItemNamed('Sign out'))
      if (how === 'hangs') await act(async () => vi.advanceTimersByTime(5000))
      await settle()

      expect(buttonNamed(container, 'Sign in with Google')).toBeTruthy()
      const writes = api.requests.slice(before).filter(({ method }) => method !== 'GET')
      expect(writes.map(({ method, path }) => `${method} ${path}`)).toEqual([
        savePreferences,
        'POST /api/auth/sign-out',
      ])
    },
  )

  test('a "Delete me" answered during edit mode sends no save after it (stillstats#173)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render('settings')
    const deletion = api.hold('DELETE /api/me')
    await click(buttonNamed(container, 'Delete me'))
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))

    await act(async () => deletion.release())
    await settle()

    expect(buttonNamed(container, 'Sign in with Google')).toBeTruthy()
    expect(savesOf(api)).toEqual([])
  })

  test('edit mode started again while the save of an earlier "Done" waits stays on when that save lands (stillstats#187)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    const save = api.hold(savePreferences)
    await click(buttonNamed(editBarIn(container), 'Done'))

    await click(linkNamed(container, 'A video'))
    expect(editBarOrNullIn(container)).toBeNull()
    await click(linkNamed(container, 'Back to videos'))
    await startEditMode(container)
    expect(editBarOrNullIn(container)).not.toBeNull()
    await act(async () => save.release())
    await settle()

    expect(editBarOrNullIn(container)).not.toBeNull()
  })

  test('edits whose save fails once edit mode started again are still saved by "Done" (stillstats#187)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    const save = api.hold(savePreferences)
    await click(buttonNamed(editBarIn(container), 'Done'))
    await click(linkNamed(container, 'A video'))
    await click(linkNamed(container, 'Back to videos'))
    await startEditMode(container)
    await act(async () => save.fail())
    await settle()
    expect(toastText()).toBe(failedSaveNotice)

    await click(buttonNamed(editBarIn(container), 'Done'))

    expect(api.preferences.layout?.cards.map(({ type }) => type)).toEqual(
      everythingSaved.layout?.cards.map(({ type }) => type).filter((type) => type !== 'charts'),
    )
  })

  test.each(['Done', 'Sign out'])(
    'an edit undone while its save from an earlier session is still out is saved by "%s" (stillstats#187)',
    async (way) => {
      const api = installFakeApi(everythingSaved)
      api.summaryDays = fakeDays
      const { container } = await render()
      await startEditMode(container)
      await click(switchNamed(editBarIn(container), 'Audience'))
      const save = api.hold(savePreferences)
      await click(linkNamed(container, 'A video'))
      await click(linkNamed(container, 'Back to videos'))
      await startEditMode(container)
      expect(switchNamed(editBarIn(container), 'Audience').checked).toBe(false)
      await click(switchNamed(editBarIn(container), 'Audience'))

      if (way === 'Done') await click(buttonNamed(editBarIn(container), way))
      else {
        await openMenuFrom(container)
        await click(menuItemNamed(way))
      }
      await act(async () => save.release())
      await settle()

      expect(savesOf(api)).toHaveLength(2)
      expect(api.preferences.layout).toEqual(everythingSaved.layout)
    },
  )

  test('a name typed for "Save as new layout" while the save of "Done" waits is not lost when that save lands (stillstats#187)', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    // Null with no name dialog open, as when "Save as new layout" waits for the save too.
    const typedName = () => {
      const dialog = nameDialogOrNull()
      return dialog && nameFieldIn(dialog).value
    }
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    const save = api.hold(savePreferences)
    await click(buttonNamed(editBarIn(container), 'Done'))

    await click(buttonNamed(editBarIn(container), saveAsNewLayoutText))
    if (nameDialogOrNull()) await typeInto(nameFieldIn(nameDialog()), 'Weekly check')
    const typed = typedName()
    await act(async () => save.release())
    await settle()

    expect(typedName()).toBe(typed)
  })
})
