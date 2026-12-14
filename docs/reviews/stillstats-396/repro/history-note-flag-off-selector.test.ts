// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { installFakeApi, type RenderedApp, renderApp } from '../../../../apps/web/src/fake-api.ts'
import { longDateOf } from '../../../../apps/web/src/processing.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

function flagOffHistorySelector(): string {
  const source = readFileSync(resolve(process.cwd(), 'apps/web/src/app.test.ts'), 'utf8')
  const match = source.match(
    /'off, under the cards',\s*false,\s*async \(container: HTMLElement\) =>\s*\[\.\.\.container\.querySelectorAll\('([^']+)'\)\]/,
  )
  if (!match?.[1]) {
    throw new Error("Could not locate 'off, under the cards' selector in apps/web/src/app.test.ts")
  }
  return match[1]
}

test('the flag-off history-note row selector does not match the processed note when history stops on 2026-10-03', async () => {
  const selector = flagOffHistorySelector()
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_summary_rhythm: false },
  }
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
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]
  api.summaryHistory = {
    impressions: 100,
    ctr: 0.1,
    firstDay: '2026-10-03',
    newestDay: '2026-10-03',
  }

  rendered = await renderApp()
  const notes = [...rendered.container.querySelectorAll(selector)].map(
    ({ textContent }) => textContent,
  )

  expect(notes.some((note) => note?.includes(longDateOf('2026-10-03')))).toBe(true)
  expect(notes.some((note) => note?.includes(longDateOf('2026-10-04')))).toBe(false)
})
