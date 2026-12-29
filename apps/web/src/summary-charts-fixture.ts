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
import { click, type FakeApi, installFakeApi } from './fake-api.ts'

/** `count` days from `from`, each with one engaged view unless `numbers` gives a day its own. */
export function daysOf(
  from: string,
  count: number,
  numbers: (index: number, day: string) => Partial<ChannelDay> = () => ({}),
): ChannelDay[] {
  return Array.from({ length: count }, (_, index) => {
    const day = addDays(from, index)
    return { day, engagedViews: 1, views: 2, estimatedMinutesWatched: 60, ...numbers(index, day) }
  })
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
  flags: Record<string, boolean> = {},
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

/** The landed charts' headings, in order. */
export function headingsIn(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent)
}

/** The summary's or the detail's card toggle named `name`: a card's label, or the RPM line. */
export function toggleNamed(container: HTMLElement, name: string): HTMLButtonElement | null {
  return (
    [
      ...container.querySelectorAll<HTMLButtonElement>(
        '.summary-grid button.card-choose, .summary-grid button.card-choose-detail, .video-detail-sections > .cards button.card-choose, .video-detail-sections > .cards button.card-choose-detail',
      ),
    ].find(({ textContent }) => textContent === name || textContent?.startsWith(`${name}:`)) ?? null
  )
}

export function pressedIn(container: HTMLElement, name: string): string | null | undefined {
  return toggleNamed(container, name)?.getAttribute('aria-pressed')
}

/** Presses the card toggle named `name`. */
export async function press(container: HTMLElement, name: string): Promise<void> {
  const toggle = toggleNamed(container, name)
  if (!toggle) throw new Error(`No toggle named ${name}`)
  await click(toggle)
}

/** The charts card heading's toggles, by name and `aria-pressed`, in order. */
export function headingTogglesIn(container: HTMLElement): [string | null, string | null][] {
  return [
    ...container.querySelectorAll<HTMLButtonElement>('.metric-charts .chart-toggles button'),
  ].map((button) => [button.textContent, button.getAttribute('aria-pressed')])
}

/** The body of the last save of the preferences. */
export function lastSaveOf(api: FakeApi): unknown {
  return api.requests
    .filter(({ method, path }) => `${method} ${path}` === 'PUT /api/me/preferences')
    .at(-1)?.body
}

/** The "Group by" radio group, found by the label it is named by, or null when it is hidden. */
export function groupByIn(container: HTMLElement): HTMLElement | null {
  const groups = [...container.querySelectorAll<HTMLElement>('[role="radiogroup"]')]
  return (
    groups.find(
      (group) =>
        document.getElementById(group.getAttribute('aria-labelledby') ?? '')?.textContent ===
        'Group by',
    ) ?? null
  )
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
