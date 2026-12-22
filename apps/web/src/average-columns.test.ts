// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), and read the
// numbers table through its headings, cells and live region, the charts through their headings and
// their live regions after a key, and the cards through their numbers. The fake answers with the
// figures each test sets, as Google's documentation says Google answers, so no test shows a real
// channel's figures or how close a period's worked-out figure comes to YouTube's own: Nick reads his
// own channel on the deployed product before the flag turns on (stillstats#637). happy-dom lays
// nothing out, so the table's width at 1280px, its scroll at 375px and its placeholder's height are
// the browser walk's (`pnpm test:browser`); numbers-table.test.ts holds the columns as pure rules.

import { appliedCopyOf, type ChannelDay, type Layout } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { type FakeApi, installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'
import { daysOf, readingAt } from './summary-charts-fixture.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.mocked(track).mockClear()
  localStorage.clear()
})

const duration = 'Average view duration'
const viewed = 'Average viewed'

/** Everything as applied with `release_average_viewed` on: the Average viewed card in it. */
const everything = (): Layout => appliedCopyOf('everything', new Set())

/**
 * The fake API with `release_average_viewed` as given, `layout` saved, `days` to chart, and
 * YouTube's own Average viewed for the range by format. The fake's average view duration for the
 * range is 212 seconds, 3:32, in every format.
 */
function columnsApi(on: boolean, days: ChannelDay[], layout: Layout = everything()): FakeApi {
  const api = installFakeApi({ layout })
  api.clientSettings = { ...api.clientSettings, flags: { release_average_viewed: on } }
  api.summaryAverageViewPercentage = { all: 97.3, short: 118.9 }
  api.summaryDays = days
  return api
}

/** Two days that carry both figures, YouTube's own for each day. */
const figured = daysOf('2026-10-03', 2, (i) => ({
  averageViewDuration: i ? 190 : 70,
  averageViewPercentage: i ? 140 : 20,
}))

async function render(address = ''): Promise<HTMLElement> {
  rendered = await renderApp(address)
  return rendered.container
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click())
  await settle()
}

function tableIn(container: HTMLElement): HTMLTableElement {
  const table = container.querySelector<HTMLTableElement>('.numbers-table table')
  if (!table) throw new Error('No numbers table')
  return table
}

function headingsIn(container: HTMLElement): string[] {
  return [...tableIn(container).querySelectorAll('thead tr:first-child th')].map(
    ({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, ''),
  )
}

/** The cells of the column headed `heading`, by row, and its total row's cell. */
function columnIn(container: HTMLElement, heading: string) {
  const column = headingsIn(container).indexOf(heading)
  if (column === -1) throw new Error(`No column headed ${heading}`)
  const cellsAt = (rows: Iterable<Element>) =>
    [...rows].map((row) => row.children[column]?.textContent)
  const table = tableIn(container)
  return {
    rows: cellsAt(table.querySelectorAll('tbody tr')),
    total: cellsAt(table.querySelectorAll('tfoot tr'))[0],
  }
}

function sortButtonIn(container: HTMLElement, heading: string): HTMLButtonElement {
  const button = [
    ...tableIn(container).querySelectorAll<HTMLButtonElement>('button.sortable-heading'),
  ].find(({ textContent }) => textContent?.replace(/[↑↓]/g, '') === heading)
  if (!button) throw new Error(`No sortable heading ${heading}`)
  return button
}

/** What a screen reader hears of the table's sort. */
function sortSpokenIn(container: HTMLElement): string | null | undefined {
  return container
    .querySelector('.metric-charts > p.visually-hidden[aria-live="polite"]')
    ?.textContent?.trim()
}

function cardNumberOf(container: HTMLElement, type: string): string | null | undefined {
  return container.querySelector(`.summary-grid > [data-card-type="${type}"] .card-number`)
    ?.textContent
}

describe('the average columns of the numbers table (stillstats#636, stillstats#591)', () => {
  test("with the flag on, each column shows only while its chart shows, at its chart's place, and with the flag off neither shows", async () => {
    columnsApi(true, figured)
    const headingsAt = async (address: string) => {
      const container = await render(address)
      const headings = headingsIn(container)
      rendered?.unmount()
      return headings
    }

    expect(
      await headingsAt('?card=engagedViews,averageViewDuration,averageViewPercentage'),
    ).toEqual(['Date', 'Engaged views', 'Watch hours', 'Views', duration, viewed])
    expect(await headingsAt('?card=averageViewPercentage')).toEqual([
      'Date',
      'Engaged views',
      'Watch hours',
      'Views',
      viewed,
    ])
    expect(await headingsAt('?card=averageViewDuration')).toEqual([
      'Date',
      'Engaged views',
      'Watch hours',
      'Views',
      duration,
    ])
    expect(await headingsAt('?card=engagedViews')).toEqual([
      'Date',
      'Engaged views',
      'Watch hours',
      'Views',
    ])

    columnsApi(false, figured)
    expect(
      await headingsAt('?card=engagedViews,averageViewDuration,averageViewPercentage'),
    ).toEqual(['Date', 'Engaged views', 'Watch hours', 'Views'])
  })

  test("the columns follow their cards' order, and a video's own numbers table shows neither", async () => {
    const [first, ...rest] = everything().cards
    const viewedFirst = rest.find(({ type }) => type === 'averageViewPercentage')
    if (!first || !viewedFirst) throw new Error('Everything holds no Average viewed card')
    const layout: Layout = {
      ...everything(),
      cards: [viewedFirst, first, ...rest.filter((card) => card !== viewedFirst)],
    }
    columnsApi(true, figured, layout)
    const container = await render('?card=engagedViews,averageViewDuration,averageViewPercentage')

    expect(headingsIn(container)).toEqual([
      'Date',
      viewed,
      'Engaged views',
      'Watch hours',
      'Views',
      duration,
    ])
    rendered?.unmount()

    const video = await render('videos/video-1?card=engagedViews,averageViewDuration')
    expect(headingsIn(video)).not.toContain(duration)
    expect(headingsIn(video)).not.toContain(viewed)
  })

  test("under Day each row is the chart's point, and the total row YouTube's own figure for the range, as the cards show it", async () => {
    columnsApi(true, figured)
    const container = await render('?card=averageViewDuration,averageViewPercentage')

    // Newest day first.
    expect(columnIn(container, duration)).toEqual({ rows: ['3:10', '1:10'], total: '3:32' })
    expect(columnIn(container, viewed)).toEqual({ rows: ['140%', '20%'], total: '97.3%' })
    expect([
      await readingAt(container, duration, 0),
      await readingAt(container, viewed, 0),
      cardNumberOf(container, 'averageViewDuration'),
      cardNumberOf(container, 'averageViewPercentage'),
    ]).toEqual(['Average view duration 1:10', 'Average viewed 20%', '3:32', '97.3%'])
  })

  test("under Week each row is the chart's point, where neither the rows nor a plain average give YouTube's own figure for the range", async () => {
    // Wednesday 2 September to Tuesday 29 September 2026: its first week holds Wednesday 2 to
    // Sunday 6, whose engaged views and views weigh its two figured days the other way round, so
    // that week reads 110% weighted by engaged views, 80% as a plain average and 32% weighted by
    // views, and 2:30 as watch time over engaged views, 2:10 as a plain average of the days'.
    const days = daysOf('2026-09-02', 28, (i) =>
      i === 0
        ? {
            engagedViews: 1,
            views: 900,
            estimatedMinutesWatched: 1,
            averageViewDuration: 70,
            averageViewPercentage: 20,
          }
        : i === 1
          ? {
              engagedViews: 3,
              views: 100,
              estimatedMinutesWatched: 9,
              averageViewDuration: 190,
              averageViewPercentage: 140,
            }
          : {
              engagedViews: 0,
              views: 0,
              estimatedMinutesWatched: 0,
              averageViewDuration: 0,
              averageViewPercentage: 0,
            },
    )
    columnsApi(true, days)
    const container = await render(
      '?window=last28&group=week&card=averageViewDuration,averageViewPercentage',
    )

    const [durations, percentages] = [columnIn(container, duration), columnIn(container, viewed)]
    // Newest week first: four weeks with no engaged views, then the first week.
    expect(durations).toEqual({ rows: ['0:00', '0:00', '0:00', '0:00', '2:30'], total: '3:32' })
    expect(percentages).toEqual({ rows: ['0%', '0%', '0%', '0%', '110%'], total: '97.3%' })
    expect([
      await readingAt(container, 'Average view duration', 0),
      await readingAt(container, 'Average viewed', 0),
      await readingAt(container, 'Average viewed', -1),
    ]).toEqual([
      'Average view duration 2:30, 5 of 7 days',
      'Average viewed 110%, 5 of 7 days',
      'Average viewed 0%, 2 of 7 days',
    ])
  })

  test('a format filter changes the card, the chart and the column together', async () => {
    const api = columnsApi(true, figured)
    api.summaryDaysByFormat = {
      short: daysOf('2026-10-03', 2, (i) => ({
        averageViewDuration: 40,
        averageViewPercentage: i ? 151.4 : 100.4,
      })),
    }
    const container = await render('?format=short&card=averageViewPercentage')

    expect(columnIn(container, viewed)).toEqual({ rows: ['151.4%', '100.4%'], total: '118.9%' })
    expect(cardNumberOf(container, 'averageViewPercentage')).toBe('118.9%')
    expect(await readingAt(container, viewed, -1)).toBe('Average viewed 151.4%')
  })

  test('Average viewed sorts by its number both ways, a figure past 100% in full, and the sort is spoken', async () => {
    columnsApi(
      true,
      daysOf('2026-10-03', 3, (i) => ({
        averageViewDuration: 60,
        averageViewPercentage: [9.5, 100.4, 99.8][i] as number,
      })),
    )
    const container = await render('?card=averageViewPercentage')

    await click(sortButtonIn(container, viewed))
    expect(columnIn(container, viewed).rows).toEqual(['100.4%', '99.8%', '9.5%'])
    expect(sortSpokenIn(container)).toBe('Average viewed, highest first')

    await click(sortButtonIn(container, viewed))
    expect(columnIn(container, viewed).rows).toEqual(['9.5%', '99.8%', '100.4%'])
    expect(sortSpokenIn(container)).toBe('Average viewed, lowest first')
  })

  test('average view duration sorts by its seconds both ways, and the sort is spoken', async () => {
    columnsApi(
      true,
      daysOf('2026-10-03', 3, (i) => ({
        averageViewDuration: [95, 3725, 600][i] as number,
        averageViewPercentage: 10,
      })),
    )
    const container = await render('?card=averageViewDuration')

    await click(sortButtonIn(container, duration))
    expect(columnIn(container, duration).rows).toEqual(['1:02:05', '10:00', '1:35'])
    expect(sortSpokenIn(container)).toBe('Average view duration, highest first')

    await click(sortButtonIn(container, duration))
    expect(columnIn(container, duration).rows).toEqual(['1:35', '10:00', '1:02:05'])
    expect(sortSpokenIn(container)).toBe('Average view duration, lowest first')
  })

  test('an answer without Average viewed, as from the previous API image, shows average view duration and no Average viewed column', async () => {
    const api = columnsApi(
      true,
      daysOf('2026-10-03', 2, () => ({ averageViewDuration: 75 })),
    )
    delete api.summaryAverageViewPercentage
    const container = await render('?card=averageViewDuration,averageViewPercentage')

    expect(headingsIn(container)).toEqual([
      'Date',
      'Engaged views',
      'Watch hours',
      'Views',
      duration,
    ])
    expect(columnIn(container, duration)).toEqual({ rows: ['1:15', '1:15'], total: '3:32' })
  })

  test('the columns follow the charts shown, so a layout without the charts card shows neither', async () => {
    const chosen = { chartChoice: ['averageViewDuration', 'averageViewPercentage'] as const }
    const withCharts = columnsApi(true, figured)
    withCharts.preferences = { ...withCharts.preferences, chartChoice: [...chosen.chartChoice] }
    const charted = await render()
    expect(headingsIn(charted).slice(-2)).toEqual([duration, viewed])
    rendered?.unmount()

    const layout = everything()
    const withoutCharts = columnsApi(true, figured, {
      ...layout,
      cards: layout.cards.filter(({ type }) => type !== 'charts'),
    })
    withoutCharts.preferences = {
      ...withoutCharts.preferences,
      chartChoice: [...chosen.chartChoice],
    }
    const uncharted = await render()
    expect(headingsIn(uncharted)).toEqual(['Date', 'Engaged views', 'Watch hours', 'Views'])
  })
})
