// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose answers
// carry the bounds each test sets. happy-dom renders the native select and checks its options,
// address writes and Change switch label, not browser-native dropdown styling or layout; the API
// tests cover the live query bounds against Postgres and the fake Google server.

import { addDays, type ChannelDay, type Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { dateRangeLabel } from './controls-bar.ts'
import {
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
  withChartGrouping,
} from './fake-api.ts'
import { windowOptions } from './windows.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

function dateRangeApi(
  on: boolean,
  preferences: Preferences = {},
  extraFlags: Record<string, boolean> = {},
): FakeApi {
  const api = installFakeApi(preferences)
  api.clientSettings = {
    ...api.clientSettings,
    flags: {
      ...api.clientSettings.flags,
      release_date_range_picker: on,
      ...extraFlags,
    },
  }
  return api
}

function dateRangeSelect(): HTMLSelectElement {
  const select = [...(rendered?.container.querySelectorAll('label') ?? [])]
    .find((label) => label.firstChild?.textContent === dateRangeLabel)
    ?.querySelector('select')
  if (!select) throw new Error(`No ${dateRangeLabel} select`)
  return select
}

function dateRangeTrigger(): HTMLButtonElement {
  const button = rendered?.container.querySelector<HTMLButtonElement>(
    '.controls-bar button[aria-label^="Date range,"]',
  )
  if (!button) throw new Error(`No ${dateRangeLabel} trigger`)
  return button
}

function optionValuesOf(select: HTMLSelectElement): string[] {
  return [...select.options].map((option) => option.value)
}

function labelForWindow(value: string): string {
  const label = windowOptions.find((option) => option.value === value)?.label
  if (!label) throw new Error(`Unknown window ${value}`)
  return label
}

function valueForLabel(label: string): string {
  const value = windowOptions.find((option) => option.label === label)?.value
  if (!value) throw new Error(`Unknown window label ${label}`)
  return value
}

async function pickerWindowValues(): Promise<string[]> {
  const trigger = dateRangeTrigger()
  await act(async () => {
    trigger.click()
  })
  await settle()
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
  if (!dialog) throw new Error('No picker dialog')
  const recent = [
    ...dialog.querySelectorAll<HTMLButtonElement>('[data-slot="picker-recent"] button'),
  ].map((button) =>
    valueForLabel(
      button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() ?? '',
    ),
  )
  const actions = [
    ...dialog.querySelectorAll<HTMLButtonElement>('[data-slot="picker-actions"] button'),
  ]
  const hasCustom = actions.some(
    (button) =>
      button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() ===
      'Custom range',
  )
  const afterPublishButton = actions.find(
    (button) =>
      button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() ===
      'After publish',
  )
  let afterPublish: string[] = []
  if (afterPublishButton) {
    await act(async () => {
      afterPublishButton.click()
    })
    await settle()
    afterPublish = [
      ...dialog.querySelectorAll<HTMLButtonElement>('[data-slot="picker-list"] button'),
    ].map((button) =>
      valueForLabel(
        button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() ?? '',
      ),
    )
  }
  const close = dialog.querySelector<HTMLButtonElement>('button[aria-label="Close date range"]')
  if (close) {
    await act(async () => {
      close.click()
    })
    await settle()
  }
  return [...recent, ...(hasCustom ? ['custom'] : []), ...afterPublish]
}

async function chooseWindow(value: string): Promise<void> {
  const trigger = rendered?.container.querySelector<HTMLButtonElement>(
    '.controls-bar button[aria-label^="Date range,"]',
  )
  if (trigger) {
    await act(async () => {
      trigger.click()
    })
    await settle()
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
    if (!dialog) throw new Error('No picker dialog')
    const target = labelForWindow(value)
    const row = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) =>
        button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() === target,
    )
    if (!row) throw new Error(`No picker row "${target}"`)
    await act(async () => {
      row.click()
    })
    await settle()
    return
  }
  const select = dateRangeSelect()
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await settle()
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
      [
        'lifetime',
        'last7',
        'last28',
        'last90',
        'last365',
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
      [
        'lifetime',
        'last7',
        'last28',
        'last90',
        'last365',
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
      ['last7', 'last28', 'last90', 'last365', 'custom'],
    ],
  ] as const)(
    'on %s, flag on offers Last 12 months and Last 24 months after Last 90 days and drops Last 365 days, while flag off matches the tip',
    async ([_screen, address, flagOnOptions, flagOffOptions]) => {
      dateRangeApi(true)
      rendered = await renderApp(address)
      expect(await pickerWindowValues()).toEqual(flagOnOptions)
      rendered.unmount()
      rendered = null

      dateRangeApi(false)
      rendered = await renderApp(address)
      expect(optionValuesOf(dateRangeSelect())).toEqual(flagOffOptions)
    },
  )

  test('choosing Last 12 months or Last 24 months writes the address once and reads that window with no dates', async () => {
    const api = dateRangeApi(true)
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

  test('with the flag on, a window=last365 address shows "Last 365 days" and reads 365 days, and picking another window drops it from the list', async () => {
    const api = dateRangeApi(true, {}, { release_card_comparison: true })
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
    expect(changeSwitchName()).toBe('Compare to the previous 366 days')
  })

  test.for(['last12months', 'last24months'] as const)(
    '?window=%s reads the month window with the flag on and falls back to last28 with the flag off',
    async (windowName) => {
      const onApi = dateRangeApi(true)
      rendered = await renderApp(`?window=${windowName}`)
      expect(window.location.search).toBe(`?window=${windowName}`)
      expect(dateRangeTrigger().textContent?.trim()).toBe(labelForWindow(windowName))
      expect(
        onApi.requests.some(
          ({ path, query }) => path.endsWith('/summary') && query.get('window') === windowName,
        ),
      ).toBe(true)
      rendered.unmount()
      rendered = null

      const offApi = dateRangeApi(false)
      rendered = await renderApp(`?window=${windowName}`)
      expect(window.location.search).toBe('')
      expect(dateRangeSelect().value).toBe('last28')
      expect(optionValuesOf(dateRangeSelect())).not.toContain(windowName)
      expect(
        offApi.requests
          .filter(({ path }) => path.endsWith('/summary') || path.endsWith('/videos'))
          .map(({ path, query }) => [path, query.get('window')]),
      ).toEqual(
        expect.arrayContaining([
          ['/api/channels/c-1/summary', 'last28'],
          ['/api/channels/c-1/videos', 'last28'],
        ]),
      )
      expect(offApi.requests.some(({ query }) => query.get('window') === windowName)).toBe(false)
    },
  )

  test.for([
    ['last12months', '2026-12-12', '2019-02-28', 'Compare to the previous 365 days'],
    ['last24months', '2026-12-12', '2019-02-28', 'Compare to the previous 730 days'],
    ['last12months', '2024-02-29', '2019-02-28', 'Compare to the previous 366 days'],
    ['last24months', '2024-02-29', '2019-02-28', 'Compare to the previous 731 days'],
    ['last12months', '2025-02-28', '2019-02-28', 'Compare to the previous 366 days'],
    ['last12months', '2025-03-01', '2019-02-28', 'Compare to the previous 365 days'],
    ['last12months', '2026-12-12', '2026-05-03', 'Compare to the previous 224 days'],
  ] as const)(
    'on %s through %s (created %s), the Change switch reads "%s"',
    async ([window, lastProcessedDay, creationDay, expected]) => {
      const api = dateRangeApi(true, {}, { release_card_comparison: true })
      api.lastProcessedDay = lastProcessedDay
      api.creationDay = creationDay
      rendered = await renderApp(`?window=${window}`)

      expect(changeSwitchName()).toBe(expected)
    },
  )

  test('on last12months, the Change switch hides before bounds land and shows once they do', async () => {
    const api = dateRangeApi(true, {}, { release_card_comparison: true })
    api.lastProcessedDay = '2026-12-12'
    api.creationDay = '2019-02-28'
    const heldSummary = api.hold('GET /api/channels/c-1/summary')
    const heldVideos = api.hold('GET /api/channels/c-1/videos')

    rendered = await renderApp('?window=last12months')
    expect(changeSwitch()).toBeNull()

    heldSummary.release()
    heldVideos.release()
    await settle()
    expect(changeSwitchName()).toBe('Compare to the previous 365 days')
  })

  test('on last12months, the Change switch hides when creationDay is after lastProcessedDay and shows the singular label on one day', async () => {
    const afterApi = dateRangeApi(true, {}, { release_card_comparison: true })
    afterApi.lastProcessedDay = '2026-12-12'
    afterApi.creationDay = '2026-12-13'
    rendered = await renderApp('?window=last12months')
    expect(changeSwitch()).toBeNull()
    rendered.unmount()
    rendered = null

    const oneDayApi = dateRangeApi(true, {}, { release_card_comparison: true })
    oneDayApi.lastProcessedDay = '2026-12-12'
    oneDayApi.creationDay = '2026-12-12'
    rendered = await renderApp('?window=last12months')
    expect(changeSwitchName()).toBe('Compare to the previous day')
  })

  test('on Audience, choosing Last 12 months writes the address once, reads Audience for last12months, and keeps the list window in the return address', async () => {
    const api = dateRangeApi(true)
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

    const api = withChartGrouping(
      dateRangeApi(true, { chartGrouping: 'quarter' }, { release_chart_toggles: true }),
      true,
    )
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
    const youngApi = withChartGrouping(
      dateRangeApi(true, { chartGrouping: 'quarter' }, { release_chart_toggles: true }),
      true,
    )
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
