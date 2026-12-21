// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose answers
// carry the bounds each test sets. happy-dom renders the Date range picker, checking its offered
// windows, address writes and Change switch label, not browser layout; the API tests cover the
// live query bounds against Postgres and the fake Google server.

import { addDays, type ChannelDay } from '@creator-analytics/api-types'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { dateRangeLabel } from './controls-bar.ts'
import {
  choosePickerWindow,
  dateRangeTriggerIn,
  installFakeApi,
  pickerWindowsIn,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

function dateRangeTrigger(): HTMLButtonElement {
  const button = rendered ? dateRangeTriggerIn(rendered.container) : null
  if (!button) throw new Error(`No ${dateRangeLabel} trigger`)
  return button
}

async function pickerWindowValues(): Promise<string[]> {
  if (!rendered) throw new Error('No rendered app')
  return pickerWindowsIn(rendered.container)
}

async function chooseWindow(value: string): Promise<void> {
  if (!rendered || !(await choosePickerWindow(rendered.container, value))) {
    throw new Error(`Could not choose ${value} in ${dateRangeLabel} picker`)
  }
}

function changeSwitch(): HTMLInputElement | null {
  return (
    rendered?.container.querySelector<HTMLInputElement>('.controls-bar input[role="switch"]') ??
    null
  )
}

function changeSwitchName(): string | null {
  return changeSwitch()?.closest('label')?.textContent?.trim() ?? null
}

function dailySeries(from: string, count: number): ChannelDay[] {
  return Array.from({ length: count }, (_, index) => ({
    day: addDays(from, index),
    engagedViews: 100,
    views: 150,
    estimatedMinutesWatched: 60,
  }))
}

describe('Last 12 months and Last 24 months in the date range control (stillstats#496)', () => {
  test.for([
    [
      'the channel screen',
      '?window=last28',
      [
        'last7',
        'last28',
        'last90',
        'last12months',
        'last24months',
        'lifetime',
        'custom',
        'first1',
        'first7',
        'first28',
        'first90',
        'first365',
      ],
    ],
    [
      "a video's detail screen",
      'videos/video-1?window=last28',
      [
        'last7',
        'last28',
        'last90',
        'last12months',
        'last24months',
        'lifetime',
        'custom',
        'first1',
        'first7',
        'first28',
        'first90',
        'first365',
      ],
    ],
    [
      'the Audience screen',
      'audience?window=last28',
      ['last7', 'last28', 'last90', 'last12months', 'last24months', 'custom'],
    ],
  ] as const)(
    'on %s, offers Last 12 months and Last 24 months after Last 90 days and drops Last 365 days',
    async ([_screen, address, expectedOptions]) => {
      installFakeApi()
      rendered = await renderApp(address)
      expect(await pickerWindowValues()).toEqual(expectedOptions)
    },
  )

  test('choosing Last 12 months or Last 24 months writes the address once and reads that window with no dates', async () => {
    const api = installFakeApi()
    rendered = await renderApp('?window=last28')
    const pushState = vi.spyOn(window.history, 'pushState')
    const replaceState = vi.spyOn(window.history, 'replaceState')

    await chooseWindow('last12months')

    expect(window.location.search).toBe('?window=last12months')
    expect(pushState).toHaveBeenCalledTimes(1)
    expect(replaceState).not.toHaveBeenCalled()
    expect(
      api.requests
        .filter(({ path }) => path.endsWith('/summary') || path.endsWith('/videos'))
        .slice(-2)
        .map(({ path, query }) => [path, query.get('window'), query.get('from'), query.get('to')]),
    ).toEqual(
      expect.arrayContaining([
        ['/api/channels/c-1/summary', 'last12months', null, null],
        ['/api/channels/c-1/videos', 'last12months', null, null],
      ]),
    )

    await chooseWindow('last24months')

    expect(window.location.search).toBe('?window=last24months')
    expect(pushState).toHaveBeenCalledTimes(2)
    expect(replaceState).not.toHaveBeenCalled()
  })

  test('a window=last365 address shows "Last 365 days" and reads 365 days, and picking another window drops it from the list', async () => {
    const api = installFakeApi()
    api.lastProcessedDay = '2024-02-29'
    rendered = await renderApp('?window=last365')

    expect(dateRangeTrigger().textContent?.trim()).toBe('Last 365 days')
    expect(await pickerWindowValues()).toContain('last365')
    expect(changeSwitchName()).toBe('Compare to the previous 365 days')
    expect(
      api.requests.some(
        ({ path, query }) => path.endsWith('/summary') && query.get('window') === 'last365',
      ),
    ).toBe(true)

    await chooseWindow('last12months')

    expect(dateRangeTrigger().textContent?.trim()).toBe('Last 12 months')
    expect(await pickerWindowValues()).not.toContain('last365')
    expect(changeSwitchName()).toBe('Compare to the previous 12 months')
  })

  test.for([
    ['last12months', 'Last 12 months'],
    ['last24months', 'Last 24 months'],
  ] as const)('?window=%s reads the month window', async ([windowName, expectedLabel]) => {
    const api = installFakeApi()
    rendered = await renderApp(`?window=${windowName}`)
    expect(window.location.search).toBe(`?window=${windowName}`)
    expect(dateRangeTrigger().textContent?.trim()).toBe(expectedLabel)
    expect(
      api.requests.some(
        ({ path, query }) => path.endsWith('/summary') && query.get('window') === windowName,
      ),
    ).toBe(true)
  })

  test.for([
    // The months before the selected start, whatever their day count (stillstats#533).
    ['last12months', '2026-12-12', '2019-02-28', 'Compare to the previous 12 months'],
    ['last24months', '2026-12-12', '2019-02-28', 'Compare to the previous 24 months'],
    ['last12months', '2024-02-29', '2019-02-28', 'Compare to the previous 12 months'],
    ['last24months', '2024-02-29', '2019-02-28', 'Compare to the previous 24 months'],
    ['last12months', '2025-02-28', '2019-02-28', 'Compare to the previous 12 months'],
    ['last12months', '2026-12-12', '2026-05-03', 'Compare to the previous 12 months'],
    ['last12months', '2026-12-12', '2026-12-12', 'Compare to the previous 12 months'],
  ] as const)(
    'on %s through %s (created %s), the Change switch reads "%s"',
    async ([window, lastProcessedDay, creationDay, expected]) => {
      const api = installFakeApi()
      api.lastProcessedDay = lastProcessedDay
      api.creationDay = creationDay
      rendered = await renderApp(`?window=${window}`)

      expect(changeSwitchName()).toBe(expected)
    },
  )

  test('on last12months, the Change switch hides before bounds land and shows once they do', async () => {
    const api = installFakeApi()
    api.lastProcessedDay = '2026-12-12'
    api.creationDay = '2019-02-28'
    const heldSummary = api.hold('GET /api/channels/c-1/summary')
    const heldVideos = api.hold('GET /api/channels/c-1/videos')

    rendered = await renderApp('?window=last12months')
    expect(changeSwitch()).toBeNull()

    heldSummary.release()
    heldVideos.release()
    await settle()
    expect(changeSwitchName()).toBe('Compare to the previous 12 months')
  })

  test('on last12months and last24months, a channel awaiting its first processed day has no Change switch (stillstats#533)', async () => {
    for (const window of ['last12months', 'last24months'] as const) {
      const afterApi = installFakeApi()
      afterApi.lastProcessedDay = '2026-12-12'
      afterApi.creationDay = '2026-12-13'
      rendered = await renderApp(`?window=${window}`)
      expect(rendered.container.querySelector('.controls-bar')).not.toBeNull()
      expect(changeSwitch()).toBeNull()
      rendered.unmount()
      rendered = null
    }
  })

  test('on Audience, choosing Last 12 months writes the address once, reads Audience for last12months, and keeps the list window in the return address', async () => {
    const api = installFakeApi()
    rendered = await renderApp('audience?window=last12months')
    const pushState = vi.spyOn(window.history, 'pushState')

    expect(
      api.requests.some(
        ({ path, query }) => path.endsWith('/audience') && query.get('window') === 'last12months',
      ),
    ).toBe(true)

    await chooseWindow('last24months')

    expect(window.location.search).toBe('?window=last24months&listWindow=last12months')
    expect(pushState).toHaveBeenCalledTimes(1)
    expect(
      api.requests.some(
        ({ path, query }) => path.endsWith('/audience') && query.get('window') === 'last24months',
      ),
    ).toBe(true)
  })

  test('grouping counts the resolved days of Last 12 months and retains the saved grouping after a shorter range forces a fallback', async () => {
    const placeholderGroupSegments = () => {
      const toolbar = rendered?.container.querySelector('.placeholder-metric-charts-toolbar')
      return [...(toolbar?.querySelectorAll('[data-slot="radio-group-item"]') ?? [])].map((item) =>
        item.textContent?.trim(),
      )
    }
    const groupButtons = () => {
      const group = [...(rendered?.container.querySelectorAll('[role="radiogroup"]') ?? [])].find(
        (each) =>
          document.getElementById(each.getAttribute('aria-labelledby') ?? '')?.textContent ===
          'Group by',
      )
      return [...(group?.querySelectorAll('[role="radio"]') ?? [])].map((radio) => [
        radio.textContent?.trim(),
        radio.getAttribute('aria-checked'),
      ])
    }

    const api = installFakeApi({ chartGrouping: 'quarter' })
    api.creationDay = '2019-02-28'
    api.lastProcessedDay = '2026-12-12'
    api.summaryDays = dailySeries('2026-12-06', 7)
    rendered = await renderApp('?window=last7')

    expect(groupButtons()).toEqual([])
    expect(api.preferences.chartGrouping).toBe('quarter')

    const held = api.hold('GET /api/channels/c-1/summary')
    await chooseWindow('last12months')
    expect(placeholderGroupSegments()).toEqual(['Day', 'Week', 'Month', 'Quarter'])

    api.summaryDays = dailySeries('2025-12-13', 365)
    held.release()
    await settle()
    expect(groupButtons()).toEqual([
      ['Day', 'false'],
      ['Week', 'false'],
      ['Month', 'false'],
      ['Quarter', 'true'],
    ])
    rendered.unmount()
    rendered = null

    // A young channel clips Last 12 months to its creation day (103 days: Month, not Quarter).
    const youngApi = installFakeApi({ chartGrouping: 'quarter' })
    youngApi.creationDay = '2026-09-01'
    youngApi.lastProcessedDay = '2026-12-12'
    youngApi.summaryDays = dailySeries('2026-12-06', 7)
    rendered = await renderApp('?window=last7')

    const heldYoung = youngApi.hold('GET /api/channels/c-1/summary')
    await chooseWindow('last12months')
    expect(placeholderGroupSegments()).toEqual(['Day', 'Week', 'Month'])
    heldYoung.release()
    await settle()
  })
})
