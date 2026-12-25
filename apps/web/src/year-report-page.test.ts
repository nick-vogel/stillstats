// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against the fake API (`fake-api.ts`), which answers
// the Year report by the shared rules for its years and days, so none sees YouTube's own totals:
// apps/api/src/year-report.test.ts holds those reads against the fake Google. happy-dom lays
// nothing out, so they read each bar's place as the page sets it and not as Chrome draws it, and it
// prints nothing, so `window.print` is stubbed and none sees the printed page. The browser walk
// (`pnpm test:browser`) measures the page at 1280, 728 and 390 pixels and prints it, and Nick listens
// to it with VoiceOver on staging before the flag's flip (stillstats#675).

import type {
  ListedChannel,
  YearReportMetric,
  YearRevenue,
  YearTotals,
} from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  type FakeApi,
  fakeChannel,
  type Held,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'
import { loadingText } from './loading.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

const reportRoute = `GET /api/channels/${fakeChannel.id}/year-report`
const saveChoiceRoute = `PUT /api/channels/${fakeChannel.id}/year-report-metrics`
const otherChannel: ListedChannel = { ...fakeChannel, id: 'c-2', title: 'Second channel' }

let rendered: RenderedApp | null = null

beforeEach(() => {
  vi.mocked(track).mockClear()
})

// A choice's saves wait for the one before, in a queue that outlives the page, so a test that fails
// with a save held would hold up every later test's.
const heldSaves: Held[] = []

function holdSave(api: FakeApi): Held {
  const held = api.hold(saveChoiceRoute)
  heldSaves.push(held)
  return held
}

afterEach(() => {
  rendered?.unmount()
  rendered = null
  for (const { release } of heldSaves.splice(0)) release()
})

async function render(address: string): Promise<RenderedApp> {
  rendered = await renderApp(address)
  return rendered
}

function dollars(estimatedRevenue: number): YearRevenue {
  return { currency: 'USD', estimatedRevenue }
}

/** A year's totals: engaged views, watch hours and revenue, the rest alike in every year. */
function totals(engagedViews: number, hours: number, revenue: YearRevenue): YearTotals {
  return {
    views: 9000,
    engagedViews,
    estimatedMinutesWatched: hours * 60,
    averageViewDuration: 180,
    averageViewPercentage: 42.5,
    likes: 90,
    comments: 9,
    shares: 3,
    subscribersGained: 60,
    subscribersLost: 6,
    revenue,
  }
}

/**
 * The fake API with `release_year_report` set, whatever the suite's flags say, and a channel started
 * on 12 May 2023, processed to 28 December 2026.
 */
function apiWithFlag(on: boolean): FakeApi {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_year_report: on },
  }
  api.creationDay = '2023-05-12'
  api.lastProcessedDay = '2026-12-28'
  api.yearTotals = {
    2026: totals(5000, 1000, dollars(1250)),
    2025: totals(4000, 800, dollars(1000)),
    2024: totals(1000, 100, dollars(250)),
    2023: totals(500, 50, dollars(125)),
  }
  return api
}

/** Refuses the revenue of every year, as for a channel with none to show. */
function refuseRevenue(api: FakeApi, refusal: 'consent_missing' | 'not_monetized'): void {
  for (const each of Object.values(api.yearTotals)) {
    if (each !== 'refused') each.revenue = { refusal }
  }
}

/** What a screen reader reads in an element: its text less what `aria-hidden` takes out. */
function heardIn(element: Element): string {
  if (element.getAttribute('aria-hidden') === 'true') return ''
  const heard = element.cloneNode(true) as Element
  for (const hidden of heard.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
  return heard.textContent?.trim() ?? ''
}

/** Each card as it reads on sight: its label, its number or sentence, its change and its rows. */
function cardsIn(container: HTMLElement) {
  return [...container.querySelectorAll('.year-cards > .card')].map((card) => ({
    label: card.querySelector('dt')?.textContent,
    text: card.querySelector('.card-number, .card-message')?.textContent,
    change: card.querySelector('.card-change [aria-hidden]')?.textContent,
    rows: [...card.querySelectorAll('tbody tr')].map(
      (row) => `${row.querySelector('th')?.firstChild?.textContent}: ${row.lastChild?.textContent}`,
    ),
  }))
}

function yearSelect(container: HTMLElement): HTMLSelectElement {
  const select = container.querySelector<HTMLSelectElement>('.year-report .controls-bar select')
  if (!select) throw new Error('No Year select')
  return select
}

async function pick(container: HTMLElement, year: number): Promise<void> {
  const select = yearSelect(container)
  await act(async () => {
    select.value = String(year)
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await settle()
}

function navTexts(container: HTMLElement): string[] {
  return [...container.querySelectorAll('nav a')].map((link) => link.textContent?.trim() ?? '')
}

/** The Year report's own events, each as it was sent. */
function reportEvents() {
  return vi
    .mocked(track)
    .mock.calls.map(([event]) => event)
    .filter(({ name }) => name.startsWith('year_report'))
}

const cardsOf2026 = [
  {
    label: 'Estimated revenue',
    text: '$1,250.00',
    change: '+$250.00 (+25.0%)',
    rows: ['2026: $1,250.00', '2025: $1,000.00', '2024: $250.00', '2023: $125.00'],
  },
  {
    label: 'Engaged views',
    text: '5,000',
    change: '+1,000 (+25.0%)',
    rows: ['2026: 5,000', '2025: 4,000', '2024: 1,000', '2023: 500'],
  },
  {
    label: 'Watch hours',
    text: '1,000.0',
    change: '+200.0 (+25.0%)',
    rows: ['2026: 1,000.0', '2025: 800.0', '2024: 100.0', '2023: 50.0'],
  },
]

const cardsOf2025 = [
  {
    label: 'Estimated revenue',
    text: '$1,000.00',
    change: '+$750.00 (+300%)',
    rows: ['2025: $1,000.00', '2024: $250.00', '2023: $125.00'],
  },
  {
    label: 'Engaged views',
    text: '4,000',
    change: '+3,000 (+300%)',
    rows: ['2025: 4,000', '2024: 1,000', '2023: 500'],
  },
  {
    label: 'Watch hours',
    text: '800.0',
    change: '+700.0 (+700%)',
    rows: ['2025: 800.0', '2024: 100.0', '2023: 50.0'],
  },
]

describe('with release_year_report on (stillstats#677)', () => {
  test('the sidebar opens the page, which reads the report and the metrics alone and sends one event', async () => {
    const api = apiWithFlag(true)
    const { container, address } = await render('')
    const link = [...container.querySelectorAll<HTMLAnchorElement>('nav a')].find(
      ({ textContent }) => textContent?.trim() === 'Year report',
    )
    const before = api.requests.length
    await act(async () => link?.click())
    await settle()
    expect(address()).toBe('year-report')
    expect(container.querySelector('nav a[aria-current="page"]')?.textContent?.trim()).toBe(
      'Year report',
    )
    expect(cardsIn(container)).toEqual(cardsOf2026)
    // StrictMode sends each of a screen's first reads twice.
    expect(new Set(api.requests.slice(before).map(({ path }) => path))).toEqual(
      new Set([
        `/api/channels/${fakeChannel.id}/year-report`,
        `/api/channels/${fakeChannel.id}/year-report-metrics`,
      ]),
    )
    expect(reportEvents()).toEqual([{ name: 'year_report_opened' }])
  })

  test('a pick changes the heading at once and every card together, once the year lands', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    const { release } = api.hold(reportRoute)
    await pick(container, 2025)
    expect(container.querySelector('h1')?.textContent).toBe('2025')
    expect(yearSelect(container).value).toBe('2025')
    expect(cardsIn(container)).toEqual([])
    release()
    await settle()
    expect(cardsIn(container)).toEqual(cardsOf2025)
  })

  test('a pick keeps the focus on the select and sends how many years back, and nothing else', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    const select = yearSelect(container)
    select.focus()
    await pick(container, 2024)
    expect(document.activeElement).toBe(select)
    expect(reportEvents()).toEqual([
      { name: 'year_report_opened' },
      { name: 'year_report_year_changed', yearsBack: 2 },
    ])
  })

  test('the address keeps the year, for a reload and for Back', async () => {
    apiWithFlag(true)
    const { container, address } = await render('year-report?year=2025')
    expect(cardsIn(container)).toEqual(cardsOf2025)
    await pick(container, 2026)
    expect(address()).toBe('year-report?year=2026')
    expect(cardsIn(container)).toEqual(cardsOf2026)
    await act(async () => {
      window.history.back()
      await new Promise((resolve) => setTimeout(resolve))
    })
    await settle()
    expect(address()).toBe('year-report?year=2025')
    expect(cardsIn(container)).toEqual(cardsOf2025)
  })

  test('a screen reader hears each year with its total, which is selected, and the days one covers', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    const table = container.querySelectorAll('.year-cards table')[1]
    expect(table?.querySelector('caption')?.textContent).toBe('Engaged views by year')
    const rows = [...(table?.querySelectorAll('tbody tr') ?? [])]
    expect(rows.map((row) => [...row.children].map(heardIn).filter(Boolean))).toEqual([
      ['2026, selected year', '5,000'],
      ['2025', '4,000'],
      ['2024', '1,000'],
      ['2023, 231 of 362 days', '500'],
    ])
    expect(rows.every((row) => row.querySelector('th')?.scope === 'row')).toBe(true)
  })

  test('a year landing after a pick is announced, and the one the page opened on is not', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    const status = container.querySelector('.year-report [role="status"]')
    expect(status?.textContent).toBe('')
    await pick(container, 2025)
    expect(status?.textContent).toBe('2025. Compared to 2024.')
  })

  test('the line on how current the numbers are shows on the running year alone', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    expect(container.querySelector('.processed-line')?.textContent).toContain('2026')
    await pick(container, 2025)
    expect(container.querySelector('.processed-line')).toBeNull()
  })

  test('a refused earlier year costs its rows and the change against it, and no card', async () => {
    const api = apiWithFlag(true)
    api.yearTotals[2025] = 'refused'
    const { container } = await render('year-report')
    expect(cardsIn(container)).toEqual(
      cardsOf2026.map((card) => ({
        ...card,
        change: 'Unavailable',
        rows: card.rows.map((row) => (row.startsWith('2025') ? '2025: Unavailable' : row)),
      })),
    )
  })

  test('without revenue consent a chosen revenue card alone asks for it, and its button opens the consent', async () => {
    const api = apiWithFlag(true)
    refuseRevenue(api, 'consent_missing')
    api.yearReportChoices = {
      [fakeChannel.id]: ['estimatedRevenue', 'engagedViews', 'estimatedMinutesWatched'],
    }
    const { container } = await render('year-report')
    const [revenue, ...others] = cardsIn(container)
    expect(revenue).toMatchObject({ text: 'Revenue needs your consent.', rows: [] })
    expect(others).toEqual(cardsOf2026.slice(1))
    const button = container.querySelector<HTMLButtonElement>('.year-cards button')
    expect(button?.textContent).toBe('Give revenue consent')
    await act(async () => button?.click())
    await settle()
    expect(container.querySelector('.signed-in-view')?.hasAttribute('hidden')).toBe(true)
  })

  test('an older pick that lands last never replaces the newer one', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report?year=2024')
    const { release } = api.hold(reportRoute, { answerAt: 'request' })
    await pick(container, 2025)
    await pick(container, 2026)
    release()
    await settle()
    expect(cardsIn(container)).toEqual(cardsOf2026)
  })

  test("each year's bar starts at zero and is as long as its share of the largest", async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    const card = container.querySelectorAll('.year-cards > .card')[1]
    const bars = [...(card?.querySelectorAll<HTMLElement>('.year-bar') ?? [])]
    expect(bars.map(({ style }) => [style.insetInlineStart, style.width])).toEqual([
      ['0%', '100%'],
      ['0%', '80%'],
      ['0%', '20%'],
      ['0%', '10%'],
    ])
    expect(card?.querySelector('.year-zero')).toBeNull()
  })

  test('a year below zero marks where zero lies on its card alone', async () => {
    const api = apiWithFlag(true)
    api.yearTotals[2025] = totals(4000, 800, dollars(-1250))
    const { container } = await render('year-report')
    const zeros = [...container.querySelectorAll('.year-cards > .card')].map((card) =>
      [...card.querySelectorAll<HTMLElement>('.year-zero')].map(
        ({ style }) => style.insetInlineStart,
      ),
    )
    expect(zeros).toEqual([['50%', '50%', '50%', '50%'], [], []])
  })

  test('on sight, the heading says where a running year stops, the line under it what it is set against, and a part year its days', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    const head = container.querySelector('.year-head')
    expect(head?.querySelector('h1')?.textContent).toBe('2026 through Dec 28')
    expect(head?.querySelector('p:not(.year-print-only)')?.textContent).toContain(
      '2025 through Dec 28',
    )
    const days = container
      .querySelectorAll('.year-cards > .card')[1]
      ?.querySelectorAll('.year-days')
    expect([...(days ?? [])].map(({ textContent }) => textContent)).toEqual(['231 of 362 days'])
  })

  test('while the report is read a screen reader hears that it loads', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    const { release } = api.hold(reportRoute)
    await pick(container, 2025)
    const status = container.querySelector('.year-report [role="status"]')
    expect(status?.textContent).toBe(loadingText.channel)
    release()
    await settle()
    expect(status?.textContent).not.toBe(loadingText.channel)
  })

  test('a refused year refuses the page, and the select stays to leave it by', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    api.failNext(reportRoute, { status: 502, body: { refusal: 'google_failed' } })
    await pick(container, 2025)
    expect(container.querySelector('.year-report [role="alert"]')?.textContent).toBe(
      'YouTube did not answer. Try again in a few minutes.',
    )
    expect(cardsIn(container)).toEqual([])
    expect(container.querySelector('.year-head p:not(.year-print-only)')).toBeNull()
    await pick(container, 2026)
    expect(container.querySelector('.year-report [role="alert"]')).toBeNull()
    expect(cardsIn(container)).toEqual(cardsOf2026)
  })
})

/** The labels of the cards on screen, in their order. */
function labelsIn(container: HTMLElement) {
  return cardsIn(container).map(({ label }) => label)
}

function metricsButton(container: HTMLElement): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>(
    '.year-report .controls-bar button[aria-label^="Metrics,"]',
  )
  if (!button) throw new Error('No Metrics button')
  return button
}

/** The open checklist, a panel or a sheet, or null. */
function checklist(): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find((dialog) =>
      dialog.querySelector('input[type="checkbox"]'),
    ) ?? null
  )
}

function boxes(): HTMLInputElement[] {
  return [...(checklist()?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? [])]
}

function boxNamed(name: string): HTMLInputElement {
  const box = boxes().find(({ labels }) => labels?.[0]?.textContent === name)
  if (!box) throw new Error(`No box "${name}"`)
  return box
}

function tickedNames(): (string | null | undefined)[] {
  return boxes()
    .filter(({ checked }) => checked)
    .map(({ labels }) => labels?.[0]?.textContent)
}

async function openChecklist(container: HTMLElement): Promise<void> {
  await act(async () => metricsButton(container).click())
  await settle()
  if (!checklist()) throw new Error('The Metrics button opened no checklist')
}

/** Ticks or unticks a metric's box, and lets nothing the API holds back land. */
async function toggle(name: string): Promise<void> {
  await act(async () => boxNamed(name).click())
  await settle()
}

async function press(key: string): Promise<void> {
  await act(async () => {
    const target = document.activeElement ?? document.body
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
  await settle()
}

/** What the page says of a failed save, in the bar or in the open checklist. */
function failureIn(place: HTMLElement | null) {
  return place?.querySelector('[role="alert"]')?.textContent ?? null
}

async function switchTo(channel: string): Promise<void> {
  await act(async () => {
    window.history.pushState(null, '', `/year-report?channel=${channel}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
}

/** The bodies of the choice's saves so far, in the order they were sent. */
function savesOf(api: FakeApi) {
  return api.requests
    .filter(({ method, path }) => method === 'PUT' && path.endsWith('/year-report-metrics'))
    .map(({ body }) => (body as { metrics: YearReportMetric[] }).metrics)
}

const failedSaveText = 'Your change did not save. Try again.'
const defaultLabels = ['Estimated revenue', 'Engaged views', 'Watch hours']

describe('the metrics the page shows (stillstats#679)', () => {
  test.each([
    { channel: 'with revenue', refusal: null, labels: defaultLabels },
    {
      channel: 'with no revenue consent',
      refusal: 'consent_missing' as const,
      labels: ['Engaged views', 'Watch hours'],
    },
    {
      channel: 'outside the Partner Program',
      refusal: 'not_monetized' as const,
      labels: ['Engaged views', 'Watch hours'],
    },
  ])(
    'a channel $channel and no stored choice opens on its defaults, and stores nothing',
    async ({ refusal, labels }) => {
      const api = apiWithFlag(true)
      if (refusal) refuseRevenue(api, refusal)
      const { container } = await render('year-report')
      expect(labelsIn(container)).toEqual(labels)
      expect(metricsButton(container).textContent).toBe(`${labels.length} of 12`)
      expect(savesOf(api)).toEqual([])
      expect(api.yearReportChoices).toEqual({})
    },
  )

  test('a tick shows its card in its place at once, saves the choice and reads nothing', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    const before = api.requests.length
    const { release } = holdSave(api)
    await toggle('Views')
    const chosen = ['Estimated revenue', 'Engaged views', 'Watch hours', 'Views']
    expect(labelsIn(container)).toEqual(chosen)
    expect(tickedNames()).toEqual(chosen)
    expect(metricsButton(container).getAttribute('aria-label')).toBe('Metrics, 4 of 12')
    release()
    await settle()
    expect(labelsIn(container)).toEqual(chosen)
    expect(api.requests.slice(before).map(({ method, path }) => `${method} ${path}`)).toEqual([
      saveChoiceRoute,
    ])
    expect(savesOf(api)).toEqual([
      ['estimatedRevenue', 'engagedViews', 'estimatedMinutesWatched', 'views'],
    ])
  })

  test('the choice lasts through a reload and a change of year', async () => {
    apiWithFlag(true)
    const first = await render('year-report')
    await openChecklist(first.container)
    await toggle('Shares')
    await toggle('Engaged views')
    const chosen = ['Estimated revenue', 'Watch hours', 'Shares']
    first.unmount()
    const { container } = await render('year-report')
    expect(labelsIn(container)).toEqual(chosen)
    await pick(container, 2025)
    expect(labelsIn(container)).toEqual(chosen)
    expect(metricsButton(container).textContent).toBe('3 of 12')
  })

  test('another member of the channel opens on the choice stored for it', async () => {
    const api = apiWithFlag(true)
    api.yearReportChoices = { [fakeChannel.id]: ['views', 'subscribersGained'] }
    const { container } = await render('year-report')
    expect(labelsIn(container)).toEqual(['Views', 'Subscribers gained'])
  })

  test('the last ticked box cannot be unticked, until another is', async () => {
    const api = apiWithFlag(true)
    api.yearReportChoices = { [fakeChannel.id]: ['views', 'likes'] }
    const { container } = await render('year-report')
    await openChecklist(container)
    expect(boxes().filter(({ disabled }) => disabled)).toEqual([])
    await toggle('Likes')
    expect(boxNamed('Views').disabled).toBe(true)
    await toggle('Views')
    expect(labelsIn(container)).toEqual(['Views'])
    await toggle('Comments')
    expect(boxNamed('Views').disabled).toBe(false)
  })

  test('each tick and untick sends the metric and whether it is on, and nothing else', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    await toggle('Net subscribers')
    await toggle('Watch hours')
    expect(reportEvents()).toEqual([
      { name: 'year_report_opened' },
      { name: 'year_report_metric_toggled', metric: 'netSubscribers', on: true },
      { name: 'year_report_metric_toggled', metric: 'estimatedMinutesWatched', on: false },
    ])
  })

  test('a choice that could not be read shows why in place of the cards, and the next year reads it again', async () => {
    const api = apiWithFlag(true)
    api.channels = [fakeChannel, otherChannel]
    api.yearReportChoices = { [otherChannel.id]: ['views'] }
    // Switched to, not opened on, as StrictMode can send a screen's first reads twice.
    const { container } = await render('year-report')
    api.failNext(`GET /api/channels/${otherChannel.id}/year-report-metrics`)
    await switchTo(otherChannel.id)
    expect(failureIn(container)).toBe('Reading the year report failed: internal')
    expect(cardsIn(container)).toEqual([])
    expect(yearSelect(container).value).toBe('2026')
    const { release } = api.hold(`GET /api/channels/${otherChannel.id}/year-report-metrics`)
    await pick(container, 2025)
    expect(failureIn(container)).toBeNull()
    release()
    await settle()
    expect(labelsIn(container)).toEqual(['Views'])
  })
})

describe('RPM on the page (stillstats#698)', () => {
  const earned = (total: number, ads: number, premium: number): YearRevenue => ({
    currency: 'USD',
    estimatedRevenue: total,
    estimatedAdRevenue: ads,
    estimatedRedPartnerRevenue: premium,
  })

  /** Two years whose revenue is part memberships and Supers, with RPM chosen on the channel. */
  function apiWithRpm(): FakeApi {
    const api = apiWithFlag(true)
    api.creationDay = '2025-01-01'
    api.yearTotals = {
      2026: totals(200_000, 1000, earned(1000, 700, 100)),
      2025: totals(100_000, 800, earned(400, 160, 40)),
    }
    api.yearReportChoices = { [fakeChannel.id]: ['engagedViews', 'rpm'] }
    return api
  }

  const allRevenue = {
    label: 'RPM',
    text: '$5.00',
    change: '+$1.00 (+25.0%)',
    rows: ['2026: $5.00', '2025: $4.00'],
  }
  const adsAndPremium = {
    label: 'RPM',
    text: '$4.00',
    change: '+$2.00 (+100%)',
    rows: ['2026: $4.00', '2025: $2.00'],
  }
  const rpmBars = (container: HTMLElement) =>
    [
      ...(container
        .querySelectorAll('.year-cards > .card')[1]
        ?.querySelectorAll<HTMLElement>('.year-bar') ?? []),
    ].map(({ style }) => style.width)

  async function goTo(page: 'settings' | 'year-report'): Promise<void> {
    await act(async () => {
      window.history.pushState(null, '', `/${page}`)
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()
  }

  test('a tick shows its card after Watch hours, saves it by its name and sends its event', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    await toggle('Views')
    await toggle('RPM')
    expect(labelsIn(container)).toEqual([...defaultLabels, 'RPM', 'Views'])
    expect(savesOf(api).at(-1)).toEqual([
      'estimatedRevenue',
      'engagedViews',
      'estimatedMinutesWatched',
      'rpm',
      'views',
    ])
    expect(reportEvents().at(-1)).toEqual({
      name: 'year_report_metric_toggled',
      metric: 'rpm',
      on: true,
    })
  })

  test("follows the RPM switch on Settings in every year's figure, bar and change, off and on", async () => {
    apiWithRpm()
    const { container } = await render('year-report')
    expect(cardsIn(container)[1]).toEqual(allRevenue)
    expect(rpmBars(container)).toEqual(['100%', '80%'])
    await goTo('settings')
    const input = [...container.querySelectorAll<HTMLInputElement>('input[role="switch"]')].find(
      ({ labels }) =>
        labels?.[0]?.textContent?.includes('Count only ads and YouTube Premium in RPM'),
    )
    await act(async () => input?.click())
    await settle()
    await goTo('year-report')
    expect(cardsIn(container)[1]).toEqual(adsAndPremium)
    expect(rpmBars(container)).toEqual(['100%', '50%'])
  })

  test('opens on the saved switch, and never shows the other RPM first', async () => {
    const api = apiWithRpm()
    api.preferences = { rpmAdsAndPremiumOnly: true }
    const { release } = api.hold('GET /api/me/preferences')
    const { container } = await render('year-report')
    expect(cardsIn(container)).toEqual([])
    release()
    await settle()
    expect(cardsIn(container)[1]).toEqual(adsAndPremium)
  })

  test('without revenue consent its card asks for it as the revenue card does, with the button', async () => {
    const api = apiWithRpm()
    refuseRevenue(api, 'consent_missing')
    const { container } = await render('year-report')
    expect(cardsIn(container)[1]).toMatchObject({
      label: 'RPM',
      text: 'Revenue needs your consent.',
      rows: [],
    })
    const button = container.querySelector<HTMLButtonElement>('.year-cards button')
    expect(button?.textContent).toBe('Give revenue consent')
  })
})

describe("a metric choice's save (stillstats#679)", () => {
  test('a failed save puts the choice back and says so in the open checklist, until the next change', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    api.failNext(saveChoiceRoute)
    await toggle('Views')
    expect(labelsIn(container)).toEqual(defaultLabels)
    expect(tickedNames()).toEqual(defaultLabels)
    expect(failureIn(checklist())).toBe(failedSaveText)
    expect(document.querySelectorAll('.year-report [role="alert"]')).toHaveLength(0)
    const { release } = holdSave(api)
    await toggle('Views')
    expect(failureIn(checklist())).toBeNull()
    release()
    await settle()
    expect(failureIn(checklist())).toBeNull()
    expect(labelsIn(container)).toEqual([...defaultLabels, 'Views'])
  })

  test('a save that fails once the checklist is closed says so on the page', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    const { fail } = holdSave(api)
    await toggle('Views')
    await press('Escape')
    expect(checklist()).toBeNull()
    fail('network')
    await settle()
    expect(failureIn(container)).toBe(failedSaveText)
    expect(labelsIn(container)).toEqual(defaultLabels)
  })

  test('two fast ticks are saved one after the other, and the last stays', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    const first = holdSave(api)
    await toggle('Views')
    await toggle('Likes')
    const chosen = [...defaultLabels, 'Views', 'Likes']
    expect(labelsIn(container)).toEqual(chosen)
    expect(savesOf(api)).toHaveLength(1)
    const second = holdSave(api)
    first.release()
    await settle()
    expect(savesOf(api)).toHaveLength(2)
    expect(labelsIn(container)).toEqual(chosen)
    second.release()
    await settle()
    expect(labelsIn(container)).toEqual(chosen)
    expect(api.yearReportChoices[fakeChannel.id]).toEqual([
      'estimatedRevenue',
      'engagedViews',
      'estimatedMinutesWatched',
      'views',
      'likes',
    ])
  })

  test('a save that fails before a later one works leaves the later choice, and says nothing', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    const first = holdSave(api)
    await toggle('Views')
    await toggle('Likes')
    const second = holdSave(api)
    for (const land of [() => first.fail(), () => second.release()]) {
      land()
      await settle()
      expect(labelsIn(container)).toEqual([...defaultLabels, 'Views', 'Likes'])
      expect(failureIn(checklist())).toBeNull()
    }
  })

  test('a save that fails after an earlier one worked puts the earlier choice back', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    await toggle('Views')
    api.failNext(saveChoiceRoute)
    await toggle('Likes')
    expect(labelsIn(container)).toEqual([...defaultLabels, 'Views'])
    expect(failureIn(checklist())).toBe(failedSaveText)
  })

  test.each([
    { first: 'lands', labels: [...defaultLabels, 'Views'] },
    { first: 'fails too', labels: defaultLabels },
  ])(
    'of two fast ticks whose second save fails, the page keeps what the server took when the first $first',
    async ({ first, labels }) => {
      const api = apiWithFlag(true)
      const { container } = await render('year-report')
      await openChecklist(container)
      const earlier = holdSave(api)
      await toggle('Views')
      await toggle('Likes')
      const later = holdSave(api)
      if (first === 'lands') earlier.release()
      else earlier.fail()
      await settle()
      later.fail()
      await settle()
      expect(labelsIn(container)).toEqual(labels)
      expect(failureIn(checklist())).toBe(failedSaveText)
    },
  )

  test('a save that lands after a change of year keeps the choice', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    const { release } = holdSave(api)
    await toggle('Views')
    await press('Escape')
    await pick(container, 2025)
    expect(labelsIn(container)).toEqual([...defaultLabels, 'Views'])
    release()
    await settle()
    expect(labelsIn(container)).toEqual([...defaultLabels, 'Views'])
    expect(cardsIn(container)[1]?.text).toBe('4,000')
  })

  test.each([
    { answer: 'lands', labels: [...defaultLabels, 'Views'], failure: null },
    { answer: 'fails', labels: defaultLabels, failure: failedSaveText },
  ])(
    'a save that $answer after a channel switch changes its own channel alone',
    async ({ answer, labels, failure }) => {
      const api = apiWithFlag(true)
      api.channels = [fakeChannel, otherChannel]
      api.yearReportChoices = { [otherChannel.id]: ['likes'] }
      const { container } = await render('year-report')
      await openChecklist(container)
      const held = holdSave(api)
      await toggle('Views')
      await press('Escape')
      await switchTo(otherChannel.id)
      expect(labelsIn(container)).toEqual(['Likes'])
      if (answer === 'lands') held.release()
      else held.fail()
      await settle()
      expect(labelsIn(container)).toEqual(['Likes'])
      expect(failureIn(container)).toBeNull()
      expect(api.yearReportChoices[otherChannel.id]).toEqual(['likes'])
      await switchTo(fakeChannel.id)
      expect(labelsIn(container)).toEqual(labels)
      expect(failureIn(container)).toBe(failure)
    },
  )

  test("one channel's defaults never stand for another's while its report is read", async () => {
    const api = apiWithFlag(true)
    api.channels = [fakeChannel, otherChannel]
    const withRevenue = structuredClone(api.yearTotals)
    refuseRevenue(api, 'consent_missing')
    const { container } = await render('year-report')
    expect(labelsIn(container)).toEqual(['Engaged views', 'Watch hours'])
    api.yearTotals = withRevenue
    const { release } = api.hold(`GET /api/channels/${otherChannel.id}/year-report`)
    await switchTo(otherChannel.id)
    expect(container.querySelector('.year-cards[aria-busy]')?.children).toHaveLength(3)
    release()
    await settle()
    expect(labelsIn(container)).toEqual(defaultLabels)
  })

  test('the page opened again while a save is out waits for it', async () => {
    const api = apiWithFlag(true)
    const first = await render('year-report')
    await openChecklist(first.container)
    const { release } = holdSave(api)
    await toggle('Views')
    first.unmount()
    const { container } = await render('year-report')
    expect(cardsIn(container)).toEqual([])
    release()
    await settle()
    expect(labelsIn(container)).toEqual([...defaultLabels, 'Views'])
  })
})

describe('the Metrics checklist by keyboard (stillstats#679)', () => {
  const desk = { width: window.innerWidth, height: window.innerHeight }
  const viewport = (size: { width: number; height: number }) =>
    (window as unknown as { happyDOM: { setViewport(size: object): void } }).happyDOM.setViewport(
      size,
    )

  afterEach(() => {
    viewport(desk)
  })

  test.each([
    { place: 'panel', size: { width: 1280, height: 900 } },
    { place: 'sheet', size: { width: 390, height: 844 } },
    { place: 'sheet', size: { width: 1280, height: 500 } },
  ])(
    'at $size.width by $size.height the $place opens on its first box, and Escape gives focus back to the button',
    async ({ place, size }) => {
      viewport(size)
      apiWithFlag(true)
      const { container } = await render('year-report')
      const button = metricsButton(container)
      button.focus()
      await openChecklist(container)
      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(checklist()?.matches('[data-slot="year-metrics-sheet"]')).toBe(place === 'sheet')
      expect(document.activeElement).toBe(boxNamed('Estimated revenue'))
      await press('Escape')
      expect(checklist()).toBeNull()
      expect(document.activeElement).toBe(button)
    },
  )

  test("the sheet's Done closes it, with focus back on the button", async () => {
    viewport({ width: 390, height: 844 })
    apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    const done = [...(checklist()?.querySelectorAll('button') ?? [])].find(
      ({ textContent }) => textContent === 'Done',
    )
    await act(async () => done?.click())
    await settle()
    expect(checklist()).toBeNull()
    expect(document.activeElement).toBe(metricsButton(container))
  })

  const cross = async (...sizes: { width: number; height: number }[]) => {
    for (const size of sizes) await act(async () => viewport(size))
    await settle()
  }
  // happy-dom reports a media query's change only from the second size on, hence the 1441px step.
  const zoomIn = () => cross({ width: 1441, height: 900 }, { width: 720, height: 450 })

  test('the closed field keeps focus when the screen crosses the size that swaps panel and sheet', async () => {
    viewport({ width: 1440, height: 900 })
    apiWithFlag(true)
    const { container } = await render('year-report')
    await act(async () => metricsButton(container).focus())
    await zoomIn()
    expect(document.activeElement).toBe(metricsButton(container))
    await cross({ width: 1440, height: 900 })
    expect(document.activeElement).toBe(metricsButton(container))
  })

  test('the crossing leaves focus on another control where it is', async () => {
    viewport({ width: 1440, height: 900 })
    apiWithFlag(true)
    const { container } = await render('year-report')
    await act(async () => yearSelect(container).focus())
    await zoomIn()
    expect(document.activeElement).toBe(yearSelect(container))
  })

  test('a checklist the crossing closes gives focus back to the button', async () => {
    viewport({ width: 1440, height: 900 })
    apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    expect(document.activeElement).toBe(boxNamed('Estimated revenue'))
    await zoomIn()
    expect(checklist()).toBeNull()
    expect(document.activeElement).toBe(metricsButton(container))
  })
})

describe("the Views card's info button (stillstats#679)", () => {
  const infoButtons = (container: HTMLElement) => [
    ...container.querySelectorAll<HTMLButtonElement>('.year-cards button'),
  ]

  test('is on the Views card alone, opens its note on a press and never on a hover, and Escape closes it with focus back', async () => {
    const api = apiWithFlag(true)
    api.yearReportChoices = { [fakeChannel.id]: ['engagedViews', 'views', 'likes'] }
    const { container } = await render('year-report')
    const [button, ...others] = infoButtons(container)
    expect(others).toEqual([])
    expect(button?.closest('.card')?.querySelector('dt')?.textContent).toBe('Views')
    const name = button?.getAttribute('aria-label')
    const note = () => document.querySelector(`[role="dialog"][aria-label="${name}"]`)
    await act(async () => {
      for (const type of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'mousemove']) {
        button?.dispatchEvent(new MouseEvent(type, { bubbles: true }))
      }
    })
    await settle()
    expect(note()).toBeNull()
    await act(async () => button?.click())
    await settle()
    expect(note()?.textContent).toMatch(/2025.*Shorts.*2026.*every video/)
    await press('Escape')
    expect(note()).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  test('is gone from a year whose bars reach across neither date', async () => {
    const api = apiWithFlag(true)
    api.yearReportChoices = { [fakeChannel.id]: ['views'] }
    const { container } = await render('year-report')
    expect(infoButtons(container)).toHaveLength(1)
    await pick(container, 2024)
    expect(labelsIn(container)).toEqual(['Views'])
    expect(infoButtons(container)).toEqual([])
  })
})

/** The "Save as PDF" button, or null while the page shows none. */
function savePdfButton(container: HTMLElement): HTMLButtonElement | null {
  return (
    [...container.querySelectorAll<HTMLButtonElement>('.year-actions button')].find(
      ({ textContent }) => textContent === 'Save as PDF',
    ) ?? null
  )
}

/** The lines the page adds on paper alone, in their order. */
function printedLinesIn(container: HTMLElement) {
  return [...container.querySelectorAll('p.year-print-only, .year-print-only p')].map(
    ({ textContent }) => textContent,
  )
}

describe('Save as PDF (stillstats#680)', () => {
  // happy-dom has no print dialog, and no window.print.
  const print = vi.fn()

  beforeEach(() => {
    print.mockClear()
    vi.stubGlobal('print', print)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('sends how many metrics the page shows and nothing else, then opens the print dialog once', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    await openChecklist(container)
    await toggle('Likes')
    await press('Escape')
    vi.mocked(track).mockClear()
    await act(async () => savePdfButton(container)?.click())
    expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'year_report_saved', metrics: 4 }]])
    expect(print).toHaveBeenCalledTimes(1)
    expect(vi.mocked(track).mock.invocationCallOrder[0]).toBeLessThan(
      print.mock.invocationCallOrder[0] ?? 0,
    )
  })

  test('is gone while a year is read, and back once its cards land', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    expect(savePdfButton(container)).not.toBeNull()
    const { release } = api.hold(reportRoute)
    await pick(container, 2025)
    expect(savePdfButton(container)).toBeNull()
    release()
    await settle()
    expect(cardsIn(container)).toEqual(cardsOf2025)
    expect(savePdfButton(container)).not.toBeNull()
  })

  test('is gone from a refused year, and back on the next one that lands', async () => {
    const api = apiWithFlag(true)
    // A stored choice outlasts the refusal, where the defaults go with the report they hang on.
    api.yearReportChoices = { [fakeChannel.id]: ['views'] }
    const { container } = await render('year-report')
    api.failNext(reportRoute, { status: 502, body: { refusal: 'google_failed' } })
    await pick(container, 2025)
    expect(container.querySelector('.year-report [role="alert"]')).not.toBeNull()
    expect(savePdfButton(container)).toBeNull()
    await pick(container, 2026)
    expect(savePdfButton(container)).not.toBeNull()
  })

  test.each([
    { year: 2026, why: 'a running year stops at the last processed day', through: '2026-12-28' },
    { year: 2025, why: 'a past year is whole', through: '2025-12-31' },
  ])('the page printed names the channel and the last day of its data: $why', async (each) => {
    const api = apiWithFlag(true)
    api.channels = [{ ...fakeChannel, title: 'Sample channel', handle: '@sample' }]
    const { container } = await render(`year-report?year=${each.year}`)
    const day = new Date(`${each.through}T00:00:00Z`)
    const through = day.toLocaleDateString(undefined, { dateStyle: 'long', timeZone: 'UTC' })
    expect(printedLinesIn(container)).toEqual([
      'Sample channel (@sample)',
      `Data through ${through}`,
      'Metrics from YouTube, through Stillstats.',
    ])
  })
})

describe('with release_year_report off (stillstats#677)', () => {
  test('the sidebar has no item, and the address opens the video list and says so', async () => {
    const api = apiWithFlag(false)
    const entries = window.history.length
    const { container, address } = await render('year-report?year=2025&sort=-views')
    expect(window.history.length).toBe(entries)
    expect(address()).toBe('?sort=-views')
    expect(container.querySelector('.video-list')?.textContent).toContain('A video')
    expect(navTexts(container)).toContain('Videos')
    expect(navTexts(container)).not.toContain('Year report')
    expect(api.requests.filter(({ path }) => path.endsWith('/year-report'))).toEqual([])
    expect(reportEvents()).toEqual([])
  })
})
