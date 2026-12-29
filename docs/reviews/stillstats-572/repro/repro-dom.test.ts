// @vitest-environment happy-dom
import { addDays, type ChannelDay } from '@creator-analytics/api-types'
import { act, createElement, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, test } from 'vitest'
import { settle } from '../../../../apps/web/src/fake-api.ts'
import { MetricCharts } from '../../../../apps/web/src/MetricCharts.tsx'
import { PreferencesContext } from '../../../../apps/web/src/preferences.ts'
import { defaultRoute } from '../../../../apps/web/src/route.ts'

let roots: { root: Root; host: HTMLElement }[] = []

afterEach(() => {
  for (const { root, host } of roots) {
    act(() => root.unmount())
    host.remove()
  }
  roots = []
})

function mount(element: ReturnType<typeof createElement>): HTMLElement {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  roots.push({ root, host })
  act(() => root.render(element))
  return host
}

function daysOf(count: number): ChannelDay[] {
  return Array.from({ length: count }, (_, index) => ({
    day: addDays('2026-01-01', index),
    engagedViews: 600 + index,
    views: 700 + index,
    estimatedMinutesWatched: 300,
    estimatedRevenue: 12.5,
    estimatedAdRevenue: 10,
    estimatedRedPartnerRevenue: 2.5,
  }))
}

function optionsButton(within: ParentNode): HTMLButtonElement | null {
  return (
    [...within.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
      button.getAttribute('aria-label')?.startsWith('Chart options, '),
    ) ?? null
  )
}

function sheet(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"]')
}

describe('repro for stillstats#572 MetricCharts sheet edge cases', () => {
  test('Finding 3: clearing days while the sheet is open closes it permanently instead of reopening when days return', async () => {
    let setDaysFn!: (days: ChannelDay[]) => void
    function Harness() {
      const [days, setDays] = useState<ChannelDay[]>(daysOf(200))
      setDaysFn = setDays
      return createElement(
        PreferencesContext,
        { value: { saved: {}, save: () => {}, settled: async () => {} } },
        createElement(MetricCharts, {
          days,
          total: {
            engagedViews: 1000,
            views: 1200,
            estimatedMinutesWatched: 300,
            currency: 'USD',
          },
          route: defaultRoute,
          navigate: () => {},
          shown: ['engagedViews'],
          grouped: true,
          summaryCharts: true,
          choice: {
            shown: ['engagedViews'],
            choose: () => {},
            charts: ['engagedViews', 'watchTime'],
          },
          phone: true,
        }),
      )
    }

    const host = mount(createElement(Harness))
    await act(async () => optionsButton(host)!.click())
    await settle()
    expect(sheet()).not.toBeNull()

    await act(async () => setDaysFn([]))
    await settle()
    expect(sheet()).toBeNull()

    await act(async () => setDaysFn(daysOf(200)))
    await settle()
    expect(sheet()).toBeNull()
  })

  test('Finding 4: MetricCharts on phone with no controls to show does not open an empty Chart options sheet', async () => {
    const host = mount(
      createElement(
        PreferencesContext,
        { value: { saved: {}, save: () => {}, settled: async () => {} } },
        createElement(MetricCharts, {
          days: daysOf(5),
          total: {
            engagedViews: 1000,
            views: 1200,
            estimatedMinutesWatched: 300,
            estimatedRevenue: 50,
            currency: 'USD',
          },
          route: defaultRoute,
          navigate: () => {},
          shown: ['rpm'],
          grouped: false,
          choice: undefined,
          phone: true,
        }),
      ),
    )

    const btn = optionsButton(host)
    if (btn) {
      await act(async () => btn.click())
      await settle()
      expect(sheet()?.querySelector('.options-sheet-body')?.childElementCount).toBeGreaterThan(0)
    }
  })
})
