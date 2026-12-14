// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from 'vitest'
import {
  fakeVideo,
  installFakeApi,
  type RenderedApp,
  renderApp,
} from '../../../../apps/web/src/fake-api.ts'
import { revenueText } from '../../../../apps/web/src/revenue.ts'
import { click, openToggletips, pressOutside } from '../../../../apps/web/src/toggletip-presses.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
})

test('calling pressOutside twice in one test closes both toggletips without infinite focus recursion', async () => {
  const api = installFakeApi({ revenueColumn: true, revenueSources: true })
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_summary_rhythm: true },
  }
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  const amounts = (estimatedRevenue: number) => ({
    estimatedRevenue,
    estimatedAdRevenue: estimatedRevenue / 2,
    estimatedRedPartnerRevenue: 0,
  })
  api.summaryDays = [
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
  api.summaryRevenue = {
    ...amounts(5.48),
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: 5.48,
  }
  api.listRevenue = { currency: 'USD', reported: true }
  api.videos = [
    {
      ...fakeVideo,
      engagedViews: 1200,
      estimatedRevenue: 6,
      estimatedAdRevenue: 4,
      estimatedRedPartnerRevenue: 1,
    },
  ]

  rendered = await renderApp('?window=last28')
  const buttons = [
    ...rendered.container.querySelectorAll<HTMLButtonElement>(
      'thead button[aria-label="About other sources"]',
    ),
  ]
  expect(buttons).toHaveLength(2)

  for (const button of buttons) {
    await click(button)
    expect(openToggletips()).toEqual([
      { name: 'About other sources', texts: [revenueText.otherSourcesNote] },
    ])
    await pressOutside()
    expect(openToggletips()).toEqual([])
    expect(document.activeElement).toBe(button)
  }
})
