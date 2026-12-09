// @vitest-environment happy-dom

import { afterEach, describe, expect, test, vi } from 'vitest'
import { act } from '../../../../apps/web/node_modules/react/index.js'
import {
  type FakeApi,
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'
import { everythingSaved } from '../../../../apps/web/src/layout-seeds.ts'
import { failedSaveNotice } from '../../../../apps/web/src/preferences.ts'
import type {
  ChannelSummaryEarlier,
  EarlierTotals,
} from '../../../../packages/api-types/src/index.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

const bothFlags = { release_card_comparison: true, release_summary_rhythm: true }
const previous28 = { from: '2026-08-10', to: '2026-09-06' }
const summaryRead = `GET /api/channels/${fakeChannel.id}/summary`

function totalsOf(
  engagedViews: number,
  views: number,
  estimatedMinutesWatched: number,
  subscribersGained: number,
  estimatedRevenue: number,
): EarlierTotals {
  return {
    engagedViews,
    views,
    estimatedMinutesWatched,
    subscribersGained,
    averageViewDuration: 200,
    revenue: { estimatedRevenue, currency: 'USD' },
  }
}

function comparingApi(
  earlier: ChannelSummaryEarlier = { ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) },
): FakeApi {
  const api = installFakeApi(everythingSaved)
  api.clientSettings = { ...api.clientSettings, flags: bothFlags }
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  api.summaryDays = [
    {
      day: '2026-10-04',
      engagedViews: 1200,
      views: 1500,
      estimatedMinutesWatched: 738,
      estimatedRevenue: 5.48,
      estimatedAdRevenue: 4,
      estimatedRedPartnerRevenue: 0,
    },
  ]
  api.summaryRevenue = {
    estimatedRevenue: 5.48,
    estimatedAdRevenue: 4,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: 5.48,
  }
  api.summaryEarlier = earlier
  return api
}

function changeSwitch(): HTMLInputElement {
  const input = rendered?.container.querySelector<HTMLInputElement>(
    '.controls-bar input[role="switch"]',
  )
  if (!input) throw new Error('No switch in the controls bar')
  return input
}

function summaryReadsOf(api: FakeApi): number {
  return api.requests.filter(({ method, path }) => `${method} ${path}` === summaryRead).length
}

function engagedChange(): string | null {
  return (
    rendered?.container.querySelector(
      '.summary-grid > [data-card-type="engagedViews"] .card-change [aria-hidden="true"]',
    )?.textContent ?? null
  )
}

async function press(el: HTMLElement): Promise<void> {
  await act(async () => el.click())
  await settle()
}

describe('stillstats#279 adversarial repros', () => {
  test('Finding 1: failed PUT on turn-ON must not fire GET /summary or wipe the landed summary during an outage', async () => {
    const api = comparingApi()
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const readsBefore = summaryReadsOf(api)
    api.failNext('PUT /api/me/preferences')
    api.failNext(summaryRead)

    await press(changeSwitch())

    expect(changeSwitch().checked).toBe(false)
    expect(document.body.textContent).toContain(failedSaveNotice)
    expect(summaryReadsOf(api)).toBe(readsBefore)
    expect(rendered.container.querySelector('.summary-grid')).not.toBeNull()
    expect(rendered.container.querySelector('p[role="alert"]')).toBeNull()
  })

  test('Finding 2: rapid ON then OFF while PUT(true) is in flight must not fire GET /summary before PUT(false)', async () => {
    const api = comparingApi()
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const readsBefore = summaryReadsOf(api)

    const heldPutOn = api.hold('PUT /api/me/preferences')
    await press(changeSwitch())
    await press(changeSwitch())
    await act(async () => heldPutOn.release())
    await settle()

    expect(changeSwitch().checked).toBe(false)
    expect(summaryReadsOf(api)).toBe(readsBefore)
  })

  test('Finding 3: failed PUT on turn-OFF must keep valid change lines and not fire a redundant GET /summary', async () => {
    const api = comparingApi()
    rendered = await renderApp('?window=last28')
    expect(engagedChange()).toBe('+200 (+20.0%)')
    const readsBefore = summaryReadsOf(api)
    api.failNext('PUT /api/me/preferences')
    api.failNext(summaryRead)

    await press(changeSwitch())

    expect(changeSwitch().checked).toBe(true)
    expect(document.body.textContent).toContain(failedSaveNotice)
    expect(summaryReadsOf(api)).toBe(readsBefore)
    expect(rendered.container.querySelector('.summary-grid')).not.toBeNull()
    expect(engagedChange()).toBe('+200 (+20.0%)')
  })
})
