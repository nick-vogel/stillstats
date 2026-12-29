// @vitest-environment happy-dom
// Limits: App in happy-dom against the fake API, which works out each year's days by the shared rules
// and holds no YouTube number. It prints nothing: it reads the lines the page adds for paper.
import { afterEach, expect, test, vi } from 'vitest'
import { installFakeApi, type RenderedApp, renderApp } from '../../../../apps/web/src/fake-api.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
})

const totals = {
  views: 0,
  engagedViews: 0,
  estimatedMinutesWatched: 0,
  averageViewDuration: 0,
  averageViewPercentage: 0,
  likes: 0,
  comments: 0,
  shares: 0,
  subscribersGained: 0,
  subscribersLost: 0,
  revenue: { currency: 'USD' as const, estimatedRevenue: 0 },
}

async function openWith(creationDay: string) {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_year_report: true },
  }
  api.creationDay = creationDay
  api.lastProcessedDay = '2026-12-22'
  api.yearTotals = { 2026: totals, 2025: totals }
  rendered = await renderApp('year-report')
  return rendered.container
}

test.each([
  { creationDay: '2025-05-12', why: 'an older channel' },
  { creationDay: '2026-12-24', why: 'a channel created after the last processed day' },
])(
  'the sheet gives the last processed day as the day the data runs through: $why',
  async (each) => {
    const container = await openWith(each.creationDay)
    const onScreen = container.querySelector('.controls-bar')?.textContent
    const onPaper = container.querySelector('.year-print-only .note')?.textContent
    expect(onScreen).toContain('Data through December 22, 2026')
    expect(onPaper).toBe('Data through December 22, 2026')
  },
)
