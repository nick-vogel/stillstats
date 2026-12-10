import type { ChannelDay, Preferences } from '@creator-analytics/api-types'
import {
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
} from '../../../../apps/web/src/fake-api.ts'

export const state: { rendered: RenderedApp | null } = { rendered: null }

/** The summary with `release_chart_toggles` as `flag`: no revenue consent, no revenue. */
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

/** A channel with revenue consent whose summary days carry revenue in dollars. */
export function consentedApi(saved: Preferences = {}, flag = true): FakeApi {
  const api = togglesApi(saved, flag)
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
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
    estimatedRevenue,
    estimatedAdRevenue: estimatedRevenue / 2,
    estimatedRedPartnerRevenue: 0,
  })
  api.summaryDays = api.summaryDays.map((day, index) => earned(day, index === 0 ? 3 : 2.48))
  return api
}

export async function render(address = ''): Promise<HTMLElement> {
  state.rendered = await renderApp(address)
  return state.rendered.container
}

const cellIn = (grid: Element, type: string) =>
  grid.querySelector('[data-card-type="' + type + '"]')

/** The charts card's and the numbers table's cells of the placeholder grid that hold nothing. */
export function emptyHeldCellsIn(container: HTMLElement): string[] | null {
  const grid = container.querySelector('.placeholders .summary-grid')
  if (!grid) return null
  return ['charts', 'numbersTable'].filter((type) => cellIn(grid, type)?.innerHTML === '')
}

/** The placeholder shapes the charts card's and the numbers table's held cells hold, in order. */
export function heldShapesIn(container: HTMLElement): Record<string, string[]> | null {
  const grid = container.querySelector('.placeholders .summary-grid')
  if (!grid) return null
  return Object.fromEntries(
    ['charts', 'numbersTable'].map((type) => [
      type,
      [...(cellIn(grid, type)?.querySelectorAll('.placeholder') ?? [])].map((each) =>
        each.className.replace('placeholder placeholder-', ''),
      ),
    ]),
  )
}
