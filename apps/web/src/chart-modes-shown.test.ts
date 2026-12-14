// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`) that answers the
// days a test gives it whatever the window, so a test's days stand for the range the API resolves.
// They read the "Show numbers as" control and the "Group by" control through their accessible
// names, the charts through their headings, and a chart's points through its slider, whose live
// region needs no layout. happy-dom lays nothing out, so no test shows that the charts card holds
// still as the summary lands with the control hidden or shown: the browser walk (`pnpm
// test:browser`) measures the toolbar and the charts card against the placeholder in Chrome at
// 1440px and 375px. Nick checks the look at /app with the flag on in staging.

import type { ChannelDay, Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { type FakeApi, installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'
import { daysOf, readingAt } from './summary-charts-fixture.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
  localStorage.clear()
})

function setViewport(viewport: { width: number; height: number }): void {
  ;(
    window as unknown as { happyDOM: { setViewport(size: typeof viewport): void } }
  ).happyDOM.setViewport(viewport)
}

async function render(address: string): Promise<HTMLElement> {
  rendered = await renderApp(address)
  return rendered.container
}

/**
 * The fake API for a paid channel with revenue consent and its stored history, with `flags` on and
 * `days` of 10 engaged views, $1 of revenue, 100 impressions at 5% and an average view duration.
 */
function paidApi(flags: Record<string, boolean>, saved: Preferences = {}, days = 21): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = { ...api.clientSettings, flags: { ...api.clientSettings.flags, ...flags } }
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-09-01T00:00:00.000Z',
  }))
  const summaryDays: ChannelDay[] = daysOf('2026-09-02', days, () => ({
    engagedViews: 10,
    estimatedRevenue: 1,
    estimatedAdRevenue: 1,
    estimatedRedPartnerRevenue: 0,
    impressions: 100,
    ctr: 0.05,
    averageViewDuration: 120,
  }))
  api.summaryDays = summaryDays
  api.summaryRevenue = {
    estimatedRevenue: days,
    estimatedAdRevenue: days,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: days,
  }
  api.summaryHistory = {
    impressions: days * 100,
    ctr: 0.05,
    firstDay: summaryDays[0]?.day ?? '',
    newestDay: summaryDays.at(-1)?.day ?? '',
  }
  return api
}

/** Whether the "Show numbers as" control shows. */
function modesShownIn(container: HTMLElement): boolean {
  return container.querySelector('fieldset[aria-label="Show numbers as"]') !== null
}

/** Whether the "Group by" control shows. */
function groupingShownIn(container: HTMLElement): boolean {
  return [...container.querySelectorAll<HTMLElement>('[role="radiogroup"]')].some(
    (each) =>
      document.getElementById(each.getAttribute('aria-labelledby') ?? '')?.textContent ===
      'Group by',
  )
}

function headingsIn(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent)
}

async function pressToggle(container: HTMLElement, name: string): Promise<void> {
  const toggle = [
    ...container.querySelectorAll<HTMLButtonElement>('.summary-grid button.card-choose'),
  ].find(({ textContent }) => textContent === name)
  if (!toggle) throw new Error(`No toggle named ${name}`)
  await act(async () => toggle.click())
  await settle()
}

const togglesAndGrouping = { release_chart_toggles: true, release_chart_grouping: true }

describe('"Show numbers as" on the channel summary with release_chart_grouping on (stillstats#391)', () => {
  test.each([
    ['RPM and CTR', 'rpm,ctr'],
    ['average view duration', 'averageViewDuration'],
    ['RPM, average view duration and CTR', 'rpm,averageViewDuration,ctr'],
  ])(
    'with %s alone shown, it hides, and "Group by" stays, where with the flag off it shows, as RPM and CTR then draw a rate to date',
    async (_, cards) => {
      paidApi(togglesAndGrouping)
      const container = await render(`?window=lifetime&card=${cards}`)

      expect(modesShownIn(container)).toBe(false)
      expect(groupingShownIn(container)).toBe(true)
      rendered?.unmount()

      paidApi({ release_chart_toggles: true, release_chart_grouping: false })
      const flagOff = await render(`?window=lifetime&card=${cards}`)

      expect(modesShownIn(flagOff)).toBe(true)
    },
  )

  test('it shows again once a chart that adds its days up joins them, and hides when it leaves', async () => {
    paidApi(togglesAndGrouping)
    const container = await render('?window=lifetime&card=rpm')
    expect(modesShownIn(container)).toBe(false)

    await pressToggle(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Watch hours', 'RPM'])
    expect(modesShownIn(container)).toBe(true)

    await pressToggle(container, 'Watch hours')

    expect(modesShownIn(container)).toBe(false)
  })

  test('with every chart turned off, it hides beside the empty line', async () => {
    paidApi(togglesAndGrouping, { chartChoice: [] })
    const container = await render('?window=lifetime')

    expect(container.querySelector('.charts-empty')).not.toBeNull()
    expect(modesShownIn(container)).toBe(false)
  })

  test('with no grouping beside it, the toolbar holds nothing', async () => {
    paidApi(togglesAndGrouping, {}, 7)
    const container = await render('?window=lifetime&card=ctr')

    expect(modesShownIn(container)).toBe(false)
    expect(groupingShownIn(container)).toBe(false)
    expect(container.querySelector('.metric-charts-toolbar')).toBeNull()
  })

  test('with Running total saved, the rate charts hidden from it draw and are headed as daily, with no running total note, and take Running total back beside a sum', async () => {
    paidApi(togglesAndGrouping, { chartMode: 'aggregate' })
    const container = await render('?window=lifetime&group=week&card=rpm,averageViewDuration')

    expect(headingsIn(container)).toEqual(['RPM', 'Average view duration'])
    expect(container.querySelector('.metric-charts')?.textContent).not.toContain(
      'The running total adds the daily numbers',
    )

    await pressToggle(container, 'Estimated revenue')

    expect(headingsIn(container)).toEqual([
      'Estimated revenue',
      'RPM by week',
      'Average view duration by week',
    ])
    expect(
      container.querySelector('fieldset[aria-label="Show numbers as"] button[aria-pressed="true"]')
        ?.textContent,
    ).toBe('Running total')
    // Every day's $1 up to the last week's end.
    expect(await readingAt(container, 'Estimated revenue', -1)).toBe(
      'Estimated revenue $21.00, 2 of 7 days',
    )
  })

  test('at 375px with the toggles off, it hides over the one chart a card chose when that chart keeps its own line', async () => {
    setViewport({ width: 375, height: 812 })
    paidApi({ release_chart_grouping: true }, { chartChoice: ['rpm'], chartCard: 'rpm' })
    const rate = await render('?window=lifetime')
    expect(headingsIn(rate)).toEqual(['RPM'])
    expect(modesShownIn(rate)).toBe(false)
    rendered?.unmount()

    paidApi({ release_chart_grouping: true }, { chartChoice: ['revenue'], chartCard: 'revenue' })
    const sum = await render('?window=lifetime')

    expect(headingsIn(sum)).toEqual(['Estimated revenue'])
    expect(modesShownIn(sum)).toBe(true)
  })
})

describe('"Show numbers as" on a video\'s detail screen with release_chart_grouping on (stillstats#391)', () => {
  function videoApi(flags: Record<string, boolean>): FakeApi {
    const api = installFakeApi({})
    api.clientSettings = { ...api.clientSettings, flags: { ...api.clientSettings.flags, ...flags } }
    api.channels = api.channels.map((channel) => ({
      ...channel,
      revenueConsentedAt: '2026-10-01T00:00:00.000Z',
    }))
    const earning = (day: string) => ({
      day,
      engagedViews: 600,
      views: 700,
      estimatedMinutesWatched: 300,
      estimatedRevenue: 3,
      estimatedAdRevenue: 3,
      estimatedRedPartnerRevenue: 0,
    })
    api.days = [earning('2026-10-03'), earning('2026-10-04')]
    api.detailRevenue = {
      estimatedRevenue: 6,
      estimatedAdRevenue: 6,
      estimatedRedPartnerRevenue: 0,
      currency: 'USD',
    }
    return api
  }

  test('with the RPM chart alone shown, it hides, and beside the revenue chart it shows, where with the flag off it shows over RPM alone', async () => {
    videoApi(togglesAndGrouping)
    const rate = await render('videos/video-1?card=rpm')
    expect(headingsIn(rate)).toEqual(['RPM'])
    expect(modesShownIn(rate)).toBe(false)
    rendered?.unmount()

    videoApi(togglesAndGrouping)
    const sum = await render('videos/video-1?card=revenue,rpm')

    expect(headingsIn(sum)).toEqual(['Estimated revenue', 'RPM'])
    expect(modesShownIn(sum)).toBe(true)
    rendered?.unmount()

    videoApi({ release_chart_toggles: true, release_chart_grouping: false })
    const flagOff = await render('videos/video-1?card=rpm')

    expect(modesShownIn(flagOff)).toBe(true)
  })

  test('at 375px with the toggles off, it hides over the one chart a card chose when that chart keeps its own line', async () => {
    setViewport({ width: 375, height: 812 })
    videoApi({ release_chart_grouping: true })
    const rate = await render('videos/video-1?card=rpm')
    expect(headingsIn(rate)).toEqual(['RPM'])
    expect(modesShownIn(rate)).toBe(false)
    rendered?.unmount()

    videoApi({ release_chart_grouping: true })
    const sum = await render('videos/video-1?card=revenue')

    expect(headingsIn(sum)).toEqual(['Estimated revenue'])
    expect(modesShownIn(sum)).toBe(true)
  })
})
