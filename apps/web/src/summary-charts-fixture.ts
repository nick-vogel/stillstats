// Test only: the channel summary's days, its earlier range and its flags, and a chart's reading
// through its slider, whose live region reads the hover card at a point and needs no layout, for
// the tests that render App's charts in happy-dom. No production file imports it.
import {
  addDays,
  type ChannelDay,
  type ChannelSummaryEarlier,
  type Preferences,
} from '@creator-analytics/api-types'
import { act } from 'react'
import { type FakeApi, installFakeApi } from './fake-api.ts'

/** Every flag the earlier line needs: the card comparison and the chart grouping and layout. */
export const chartFlags = {
  release_card_comparison: true,
  release_summary_rhythm: true,
  release_chart_grouping: true,
  release_chart_toggles: true,
}

/** `count` days from `from`, each with one engaged view unless `numbers` gives a day its own. */
export function daysOf(
  from: string,
  count: number,
  numbers: (index: number) => Partial<ChannelDay> = () => ({}),
): ChannelDay[] {
  return Array.from({ length: count }, (_, index) => ({
    day: addDays(from, index),
    engagedViews: 1,
    views: 2,
    estimatedMinutesWatched: 60,
    ...numbers(index),
  }))
}

/** The earlier range over `daily`, its first day to its last, with totals the cards compare. */
export function earlierOver(daily: ChannelDay[]): ChannelSummaryEarlier {
  return {
    from: daily[0]?.day ?? '',
    to: daily.at(-1)?.day ?? '',
    totals: {
      engagedViews: 1000,
      views: 1200,
      estimatedMinutesWatched: 600,
      subscribersGained: 40,
      averageViewDuration: 200,
      revenue: { refusal: 'consent_missing' },
    },
    daily,
  }
}

/** The fake API answering `days` and the earlier range's `earlierDays`, with `flags` on. */
export function earlierApi(
  days: ChannelDay[],
  earlierDays: ChannelDay[],
  flags: Record<string, boolean> = chartFlags,
  saved: Preferences = {},
): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = { ...api.clientSettings, flags: { ...api.clientSettings.flags, ...flags } }
  api.summaryDays = days
  api.summaryEarlier = earlierOver(earlierDays)
  return api
}

/** The landed chart headed `heading`. */
export function chartIn(container: HTMLElement, heading: string): HTMLElement {
  const chart = [...container.querySelectorAll<HTMLElement>('.metric-chart')].find(
    (each) => each.querySelector('h2')?.textContent === heading,
  )
  if (!chart) throw new Error(`No chart headed ${heading}`)
  return chart
}

/**
 * What the chart headed `heading` reads at its point `index`, 0 the first, -1 the last: its
 * hover card's values, as its slider's live region announces them after a key step.
 */
export async function readingAt(container: HTMLElement, heading: string, index: number) {
  const chart = chartIn(container, heading)
  const plot = chart.querySelector<HTMLElement>('.chart-plot')
  if (!plot) throw new Error(`No plot in the chart headed ${heading}`)
  const key = (name: string) =>
    act(async () => {
      plot.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
    })
  await act(async () => plot.focus())
  // A step from the other end first, so the live region reads this render's card even when the
  // cursor is already at the point.
  if (index < 0) {
    await key('Home')
    await key('End')
  } else {
    await key('End')
    await key('Home')
    for (let step = 0; step < index; step += 1) await key('ArrowRight')
  }
  return chart.querySelector('p.visually-hidden[aria-live="polite"] > span')?.textContent
}
