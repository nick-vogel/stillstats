import type { ChannelDay, Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import {
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

export const state: { rendered: RenderedApp | null } = { rendered: null }

export function setViewport(viewport: { width: number; height: number }): void {
  ;(
    window as unknown as { happyDOM: { setViewport(size: typeof viewport): void } }
  ).happyDOM.setViewport(viewport)
}

const amounts = (estimatedRevenue: number) => ({
  estimatedRevenue,
  estimatedAdRevenue: estimatedRevenue / 2,
  estimatedRedPartnerRevenue: 0,
})

/** The summary with `release_chart_toggles` on: no revenue, no stored history. */
export function togglesApi(saved: Preferences = {}, flag = true): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_chart_toggles: flag },
  }
  api.summaryDays = [
    { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]
  return api
}

/** A paid channel with revenue consent: the summary draws all seven charts, the detail its four. */
export function paidApi(saved: Preferences = {}, flag = true): FakeApi {
  const api = togglesApi(saved, flag)
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  api.days = [
    {
      day: '2026-10-03',
      engagedViews: 600,
      views: 700,
      estimatedMinutesWatched: 300,
      ...amounts(3),
    },
    {
      day: '2026-10-04',
      engagedViews: 600,
      views: 800,
      estimatedMinutesWatched: 438,
      ...amounts(2.48),
    },
  ]
  api.detailRevenue = { ...amounts(5.48), currency: 'USD' }
  api.trafficSources = [
    { type: 'YT_SEARCH', engagedViews: 1000, views: 1200, impressions: 3000, ctr: 0.021 },
  ]
  api.detailHistory = {
    impressions: 3000,
    ctr: 0.021,
    firstDay: '2026-10-03',
    newestDay: '2026-10-04',
  }
  api.summaryRevenue = {
    estimatedRevenue: 5.48,
    estimatedAdRevenue: 2.74,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: 5.48,
  }
  const earned = (day: ChannelDay, estimatedRevenue: number): ChannelDay => ({
    ...day,
    ...amounts(estimatedRevenue),
    impressions: 100,
    ctr: 0.1,
  })
  api.summaryDays = api.summaryDays.map((day, index) => earned(day, index === 0 ? 3 : 2.48))
  api.summaryHistory = {
    impressions: 200,
    ctr: 0.1,
    firstDay: '2026-10-03',
    newestDay: '2026-10-04',
  }
  return api
}

export async function render(address = ''): Promise<HTMLElement> {
  state.rendered = await renderApp(address)
  return state.rendered.container
}

export function headingsIn(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent)
}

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

/** A press that waits for nothing: the click alone, as a second press before the save answers. */
export async function pressOnly(container: HTMLElement, name: string): Promise<void> {
  const toggle = toggleNamed(container, name)
  if (!toggle) throw new Error(`No toggle named ${name}`)
  await act(async () => toggle.click())
}

export async function press(container: HTMLElement, name: string): Promise<void> {
  await pressOnly(container, name)
  await settle()
}

export function savesOf(api: FakeApi): unknown[] {
  return api.requests
    .filter(({ method, path }) => `${method} ${path}` === 'PUT /api/me/preferences')
    .map(({ body }) => body)
}
