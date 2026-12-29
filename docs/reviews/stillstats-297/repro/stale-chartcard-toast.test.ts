// @vitest-environment happy-dom
import { addDays, type ChannelDay, type Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, expect, test } from 'vitest'
import {
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

function toggleNamed(container: HTMLElement, name: string): HTMLButtonElement | null {
  return (
    [
      ...container.querySelectorAll<HTMLButtonElement>(
        '.summary-grid button.card-choose, .summary-grid button.card-choose-detail',
      ),
    ].find(({ textContent }) => textContent === name || textContent?.startsWith(`${name}:`)) ?? null
  )
}

function toastTexts(): string[] {
  return [
    ...document.querySelectorAll('[role="region"][aria-label="Notifications"] [role="status"]'),
  ]
    .map(({ textContent }) => textContent ?? '')
    .filter(Boolean)
}

test('rapid toggle from singleChartCards to summary-only chart leaves stale failed-save toast after final choice succeeds', async () => {
  const api = installFakeApi({} satisfies Preferences)
  api.summaryDays = Array.from(
    { length: 2 },
    (_, i): ChannelDay => ({
      day: addDays('2026-10-03', i),
      engagedViews: 600 + i * 100,
      views: 800 + i * 150,
      estimatedMinutesWatched: 300 + i * 60,
    }),
  )

  rendered = await renderApp('')
  const { container } = rendered

  // Save #1 writes { chartChoice: ['engagedViews', 'views'], chartCard: 'engagedViews' }.
  const save1 = api.hold('PUT /api/me/preferences')
  await act(async () => {
    toggleNamed(container, 'Views')?.click()
  })

  // Before Save #1 settles, Save #2 writes { chartChoice: ['views'] } (no chartCard).
  await act(async () => {
    toggleNamed(container, 'Engaged views')?.click()
  })

  // Save #1 fails, Save #2 succeeds.
  await act(async () => {
    save1.fail('status')
  })
  await settle()

  // The server holds the user's final choice, ['views'], and the UI shows it.
  expect(api.preferences.chartChoice).toEqual(['views'])
  expect(
    [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent),
  ).toEqual(['Views'])

  // Expected: no failed-save toast once the user's final chartChoice saved.
  // Actual: "Your change did not save. Try again." stays on screen because Save #2 omitted
  // the compatibility chartCard key, leaving { chartCard: 'engagedViews' } in failedSave.lost.
  expect(toastTexts()).toEqual([])
})
