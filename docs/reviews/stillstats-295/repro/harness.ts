import { addDays, type ChannelDay, type Preferences } from '@creator-analytics/api-types'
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

/** `count` days from `first`, each carrying an average view duration, as the API answers them. */
export function timedDays(count: number, first = '2026-09-13'): ChannelDay[] {
  return Array.from({ length: count }, (_, i) => ({
    day: addDays(first, i),
    engagedViews: 10 + i,
    views: 20 + i,
    estimatedMinutesWatched: 60,
    averageViewDuration: 100 + i,
  }))
}

/**
 * The summary with `release_chart_toggles` and `release_chart_grouping` as given, on days that each
 * carry an average view duration.
 */
export function timedApi(
  saved: Preferences = {},
  { toggles = true, grouping = true, days = 28 } = {},
): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = {
    ...api.clientSettings,
    flags: {
      ...api.clientSettings.flags,
      release_chart_toggles: toggles,
      release_chart_grouping: grouping,
    },
  }
  api.summaryDays = timedDays(days)
  return api
}

export async function render(address = ''): Promise<HTMLElement> {
  state.rendered = await renderApp(address)
  return state.rendered.container
}

export function headingsIn(container: Element): (string | null)[] {
  return [...container.querySelectorAll('.metric-charts .metric-chart h2')].map(
    ({ textContent }) => textContent,
  )
}

export function toggleNamed(container: HTMLElement, name: string): HTMLButtonElement | null {
  return (
    [...container.querySelectorAll<HTMLButtonElement>('.summary-grid button.card-choose')].find(
      ({ textContent }) => textContent === name,
    ) ?? null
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

/** A press on the "Group by" control's segment named `name`. */
export async function group(container: HTMLElement, name: string): Promise<void> {
  const radio = [...container.querySelectorAll<HTMLElement>('[role="radio"]')].find(
    ({ textContent }) => textContent === name,
  )
  if (!radio) throw new Error(`No grouping named ${name}`)
  await act(async () => radio.click())
  await settle()
}

export function savesOf(api: FakeApi): unknown[] {
  return api.requests
    .filter(({ method, path }) => `${method} ${path}` === 'PUT /api/me/preferences')
    .map(({ body }) => body)
}
