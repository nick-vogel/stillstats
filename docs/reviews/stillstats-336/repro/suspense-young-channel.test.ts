// @vitest-environment happy-dom
// stillstats#336 adversarial pass — Finding 1 repro (Suspense chunk fallback with view.bounds).
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-336/repro/vitest.config.ts --root . suspense-young-channel
import { addDays, type ChannelDay } from '@creator-analytics/api-types'
import { act, createElement, use } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

const chunk = vi.hoisted(() => {
  let pending = true
  let promise: Promise<void> = Promise.resolve()
  let resolve: () => void = () => {}
  return {
    hold() {
      pending = true
      promise = new Promise<void>((done) => {
        resolve = done
      })
    },
    release() {
      pending = false
      resolve()
    },
    isPending: () => pending,
    promise: () => promise,
  }
})

vi.mock('../../../../apps/web/src/MetricCharts.tsx', async (loadReal) => {
  const real = await loadReal<typeof import('../../../../apps/web/src/MetricCharts.tsx')>()
  return {
    ...real,
    MetricCharts(props: Parameters<typeof real.MetricCharts>[0]) {
      if (chunk.isPending()) use(chunk.promise())
      return createElement(real.MetricCharts, props)
    },
  }
})

let rendered: RenderedApp | null = null

beforeEach(() => {
  chunk.hold()
})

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

describe('Finding 1: Suspense chunk fallback on young channel with view.bounds landed', () => {
  test('148-day channel (2026-05-10..2026-10-04) on last365 under quarter matches landed month rows', async () => {
    const api = installFakeApi({})
    api.clientSettings = {
      ...api.clientSettings,
      flags: {
        ...api.clientSettings.flags,
        release_chart_grouping: true,
        release_chart_toggles: true,
      },
    }
    api.summaryDays = daysOf('2026-05-10', 148)

    const baseFetch = globalThis.fetch
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await baseFetch(input, init)
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url.includes('/summary') || url.includes('/videos')) {
        const body = (await response.json()) as Record<string, unknown>
        return new Response(
          JSON.stringify({ ...body, creationDay: '2026-05-10', lastProcessedDay: '2026-10-04' }),
          { status: response.status, headers: { 'content-type': 'application/json' } },
        )
      }
      return response
    })

    rendered = await renderApp('?window=last365&group=quarter')

    const heldRows = Number(
      rendered.container
        .querySelector<HTMLElement>(
          '.summary-grid > [data-card-type="numbersTable"] .placeholder-table',
        )
        ?.style.getPropertyValue('--rows'),
    )

    await act(async () => chunk.release())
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
