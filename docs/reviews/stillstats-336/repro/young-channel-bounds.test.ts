// @vitest-environment happy-dom
// stillstats#336 adversarial pass — Finding 1 repro (window switch with known channelBounds).
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-336/repro/vitest.config.ts --root . young-channel-bounds
import { addDays, type ChannelDay, type Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

let rendered: RenderedApp | null = null

afterEach(async () => {
  await rendered?.unmount()
  rendered = null
  localStorage.clear()
  vi.restoreAllMocks()
})

function daysOf(firstDay: string, count: number): ChannelDay[] {
  return Array.from({ length: count }, (_, i) => ({
    day: addDays(firstDay, i),
    engagedViews: 10 + i,
    views: 20 + i,
    estimatedMinutesWatched: 60,
  }))
}

function installYoungChannelApi(
  creationDay: string,
  lastProcessedDay: string,
  preferences: Preferences = {},
) {
  const api = installFakeApi(preferences)
  api.clientSettings = {
    ...api.clientSettings,
    flags: {
      ...api.clientSettings.flags,
      release_chart_grouping: true,
      release_chart_toggles: true,
    },
  }
  const totalDays =
    Math.round((Date.parse(lastProcessedDay) - Date.parse(creationDay)) / 86_400_000) + 1
  api.summaryDays = daysOf(creationDay, totalDays)

  const baseFetch = globalThis.fetch
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await baseFetch(input, init)
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.includes('/summary') || url.includes('/videos')) {
      const body = (await response.json()) as Record<string, unknown>
      return new Response(JSON.stringify({ ...body, creationDay, lastProcessedDay }), {
        status: response.status,
        headers: { 'content-type': 'application/json' },
      })
    }
    return response
  })
  return api
}

describe('Finding 1: young channel placeholder rows vs landed table rows when bounds are known', () => {
  test.each([
    {
      label: '148-day channel (2026-05-10..2026-10-04) on last365 under quarter',
      creationDay: '2026-05-10',
      lastProcessedDay: '2026-10-04',
      targetUrl: '/?window=last365&group=quarter',
    },
    {
      label: '148-day channel (2026-05-10..2026-10-04) on lifetime under quarter',
      creationDay: '2026-05-10',
      lastProcessedDay: '2026-10-04',
      targetUrl: '/?window=lifetime&group=quarter',
    },
    {
      label: '45-day channel (2026-08-21..2026-10-04) on last90 under month',
      creationDay: '2026-08-21',
      lastProcessedDay: '2026-10-04',
      targetUrl: '/?window=last90&group=month',
    },
    {
      label: '10-day channel (2026-09-25..2026-10-04) on last28 under week',
      creationDay: '2026-09-25',
      lastProcessedDay: '2026-10-04',
      targetUrl: '/?window=last28&group=week',
    },
  ])('$label', async ({ creationDay, lastProcessedDay, targetUrl }) => {
    const api = installYoungChannelApi(creationDay, lastProcessedDay)
    rendered = await renderApp('?window=last7')
    const read = api.hold(`GET /api/channels/${fakeChannel.id}/summary`)

    await act(async () => window.history.pushState(null, '', targetUrl))
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    await settle()

    const heldRows = Number(
      rendered.container
        .querySelector<HTMLElement>('.placeholders .placeholder-table')
        ?.style.getPropertyValue('--rows'),
    )
    await act(async () => read.release())
    await settle()

    const bodyRows = rendered.container.querySelectorAll(
      '[data-card-type="numbersTable"] .numbers-table tbody tr',
    ).length
    const landedRows = 1 + Math.min(bodyRows, 10) + 1
    const landedCaption = rendered.container.querySelector(
      '[data-card-type="numbersTable"] .numbers-table caption',
    )?.textContent

    expect({ heldRows, landedRows, landedCaption }).toEqual({
      heldRows: landedRows,
      landedRows,
      landedCaption,
    })
  })
})
