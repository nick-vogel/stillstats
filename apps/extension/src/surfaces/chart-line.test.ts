// @vitest-environment jsdom
// Limits: jsdom lays nothing out, so these tests give Studio's chart, its plot and its grid lines
// their places, and see where the line's points go inside them, not how the line looks. The chart is
// Studio's markup of 2026-12-28 with sample labels, without Studio's own line, which nothing here
// reads, and its hover card is Studio's of 2026-12-29 as `hover` makes it. No test sees Studio draw
// its chart anew on a resize, or its hover details through the line.
// Hand check (stillstats#866), with the flag on: in Chrome, on a real video, in the light and the
// dark theme, "7 days", "28 days", "90 days" and "Since published" each show the line under Studio's,
// day for day; Studio's hover details still open; and after a window resize the line still fits.
// Hand check (stillstats#917), with the flag on: on "7 days" and "365 days", Studio's hover card holds
// the day's engaged views under Studio's number, the same as the line's height there, and stays 10px
// above the day's dot, from the first hover on and from day to day; the last day or two, and "Since
// published", get no row.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { signedInReadKeptMs } from '../kept.ts'
import type { AskBackground, BackgroundRequest } from '../messages.ts'
import type { VideoDaysRead, VideosRead } from '../product-api.ts'
import { videoAnalyticsPage } from './analytics.ts'
import { lineClicks } from './line-clicks.ts'
import { giveUpAfterMs, reportThrough, watchPage } from './page-watcher.ts'
import { loadStudioPage, type StudioPage, savedStudioElement } from './saved-pages.ts'
import { answerWith, eventsIn, shownOn, videoOf } from './testing.ts'

const hubUrl = 'https://studio.youtube.com/video/ownvideo002/analytics/hub_overview'
/** 17:20 in New York, where the test's creator is, and 14:20 in Pacific Time. */
const now = Date.parse('2026-12-28T22:20:00Z')

const week = { scale: ['6', '4', '2', '0'], dates: ['Dec 21, 2026', 'Dec 27, 2026'] }

/** A chart as Studio draws it in the Views card, its scale labels from the top down. */
function drawChart({ scale, dates }: { scale: string[]; dates: string[] }): void {
  const holder = document.querySelector('.aplos-chart-container')
  if (!holder) throw new Error('the save has no chart holder')
  const tick = (label: string, line = '') =>
    `<g class="tick"><text class="label"><tspan>${label}</tspan></text><line class="tick-mark"></line><line class="gridline ${line}"></line></g>`
  holder.querySelector('svg')?.remove()
  holder.insertAdjacentHTML(
    'afterbegin',
    `<svg class="aplos-chart aplos-chart-svg" aria-hidden="true"><g class="aplos-draw-area">
      <g class="x axis"><text class="axis-title"></text>${dates.map((date) => tick(date)).join('')}</g>
      <g class="y axis"></g>
      <g class="y2 axis"><text class="axis-title"></text>${scale.map((label, index) => tick(label, `at-${index}-of-${scale.length - 1}`)).join('')}</g>
      <g class="dot-follow-layer"><g class="dot-follow-group"><line class="dot-follow-domain-line"></line></g></g>
      <rect class="mouseCapturePane"></rect></g></svg>`,
  )
}

/** Where the chart's holder is; its plot starts 20px in and 10px down, 600px by 150px. */
let holderAt: { left: number; top: number }
/** Where the line's own element lands: the holder's place, or that of an element around it. */
let hostAt: { left: number; top: number } | undefined
/** How far the key pushes the chart down, where the words it sits beside have no room for it. */
let keyPushes: number

function placeOf(element: Element): DOMRect {
  const at = (element.matches('[data-stillstats-surface]') && hostAt) || holderAt
  const { left } = at
  const top = at.top + (keyed() ? keyPushes : 0)
  const [, index, steps] = /at-(\d)-of-(\d)/.exec(element.getAttribute('class') ?? '') ?? []
  if (index) return new DOMRect(left + 20, top + 10 + (150 * Number(index)) / Number(steps), 600, 0)
  if (element.matches('.dot-follow-domain-line'))
    return new DOMRect(left + 20 + Number(element.getAttribute('x1')), top + 10, 0, 150)
  if (element.matches('ytcp-hover-card-view-model'))
    return new DOMRect(
      left,
      cardTop + liftOf(element),
      133,
      element.querySelector('[data-stillstats-surface]') ? 98 : 78,
    )
  if (element.matches('.mouseCapturePane')) return new DOMRect(left + 20, top + 10, 600, 150)
  return new DOMRect(left, top, 0, 0)
}

/** How far from the window's top the hovered day's dot is. */
let dotTop: number
/** How far from the window's top Studio put its hover card, 78px high, and 20px more with a row. */
let cardTop: number
/** How far the extension moves a card's body, by the margin of its element before the body. */
const liftOf = (body: Element) => {
  const first = body.closest('.aplos-hovercard-content')?.firstElementChild
  return first instanceof HTMLElement ? Number.parseFloat(first.style.marginTop) || 0 : 0
}
const cardBody = () => document.querySelector('.aplos-hovercard ytcp-hover-card-view-model')

/**
 * The pointer `share` of the way along the chart, as Studio of 2026-12-29 answers it: it takes the
 * card's content out and puts the same body back, with what the extension left in it, then measures
 * the card and places it 10px above the dot, or 10px from the window's top where it has no room.
 */
function hover(share: number): void {
  const around = document.querySelector('.aplos-chart-container')?.parentElement
  if (!around) throw new Error('the save has no chart holder')
  if (!around.querySelector('.aplos-hovercard'))
    around.insertAdjacentHTML(
      'beforeend',
      '<div class="aplos-hovercard"><div class="aplos-hovercard-content"></div></div>',
    )
  const content = around.querySelector('.aplos-hovercard-content')
  if (!content) throw new Error('no card')
  const kept = cardBody()?.parentElement
  content.replaceChildren()
  if (kept) content.append(kept)
  else
    content.innerHTML = `<div><ytcp-hover-card-view-model class="ytcpHoverCardViewModelHost">
    <div class="ytcpHoverCardViewModelHeader"><div class="ytcpHoverCardViewModelTitle"><span>A day</span></div></div>
    <ytcp-simple-metric-view-model><div class="ytcpSimpleMetricValue"><span>5</span></div></ytcp-simple-metric-view-model>
  </ytcp-hover-card-view-model></div>`
  cardTop = Math.max(10, dotTop - 10 - (cardBody()?.getBoundingClientRect().height ?? 0))
  around.querySelector('.dot-follow-domain-line')?.setAttribute('x1', String(600 * share))
}

let figure: () => VideosRead | Promise<VideosRead>
let flag: boolean
let days: VideoDaysRead | (() => Promise<VideoDaysRead>)
let asked: BackgroundRequest[]
let url: string
let watcher: { navigated(to: string): void; stop(): void }

const engaged = (...counts: number[]): VideoDaysRead => ({
  state: 'read',
  publishedAt: '2026-12-01T14:30:00Z',
  days: counts.map((engagedViews, index) => ({
    day: `2026-12-${String(21 + index).padStart(2, '0')}`,
    engagedViews,
  })),
})

async function showPage(page: StudioPage, chart = week): Promise<void> {
  loadStudioPage(page)
  drawChart(chart)
  asked = []
  url = hubUrl
  const ask = (async (request: BackgroundRequest) => {
    asked.push(request)
    if (request.type === 'read-videos') return figure()
    if (request.type === 'studio-chart-line') return flag
    if (request.type === 'read-video-days') return typeof days === 'function' ? days() : days
    return true
  }) as AskBackground
  watcher = watchPage({
    document,
    url: () => url,
    surfaces: [
      videoAnalyticsPage({
        ask,
        origin: 'https://stillstats.example',
        locale: 'en-GB',
        lineClicks: lineClicks(ask),
      }),
    ],
    report: reportThrough(ask),
  })
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)
}

const hosts = () => [...document.querySelectorAll('[data-stillstats-surface="analytics"]')]
const lines = () => hosts().filter((host) => host.closest('.aplos-chart-container'))
/** How far the hover card's bottom is above the day's dot, as Studio leaves it: 10px. */
const gap = () => dotTop - (cardBody()?.getBoundingClientRect().bottom ?? Number.NaN)
/** The row the extension has in Studio's hover card, as read, or undefined for none. */
const inCard = () => {
  const rows = hosts().filter((host) => host.closest('ytcp-hover-card-view-model'))
  expect(rows.length).toBeLessThan(2)
  return (
    rows[0] && [...(rows[0].shadowRoot?.querySelectorAll('span') ?? [])].map((s) => s.textContent)
  )
}
/** The card once the browser is about to paint it: before any timer. */
const cardAt = async (share: number) => {
  hover(share)
  await Promise.resolve()
  return inCard()
}
const path = () => lines()[0]?.shadowRoot?.querySelector('path')?.getAttribute('d')
const daysAsked = () => asked.filter(({ type }) => type === 'read-video-days')
/** Whether the words "engaged views" under Studio's number carry the line's key. */
const keyed = () => hosts().filter((host) => host.matches('[data-chart-line]')).length === 1
/** The chip that says the period, picked by the creator with nothing redrawn. */
const pick = (index: number) =>
  document.querySelectorAll('chip-bar-view-model button').forEach((chip, at) => {
    chip.setAttribute('aria-selected', String(at === index))
  })

const redrawSectionAs = (page: StudioPage) => {
  const section = '[data-target-id="video_overview_time_period_dependent_section_ownvideo002"]'
  document.querySelector(section)?.replaceWith(savedStudioElement(page, section))
}

/** The words of the chart's labels, each as the extension reads it. */
function readsOfLabels(): string[] {
  const text = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent')
  const read: string[] = []
  vi.spyOn(Node.prototype, 'textContent', 'get').mockImplementation(function (this: Node) {
    const words = text?.get?.call(this)
    if (this instanceof Element && this.closest('.tick')) read.push(words)
    return words
  })
  return read
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
  holderAt = { left: 100, top: 400 }
  hostAt = undefined
  keyPushes = 0
  dotTop = 388
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return placeOf(this)
  })
  figure = () => answerWith([videoOf('ownvideo002', 1234)])
  flag = true
  days = engaged(3, 6, 0, 2, 4)
})

afterEach(() => {
  watcher.stop()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test("the line runs over Studio's chart on its days and its scale, to the last processed day, with its key beside the figure", async () => {
  const labelsRead = readsOfLabels()
  await showPage('video-analytics-hub-7-days')

  expect(labelsRead).toContain('Dec 27, 2026')
  expect(daysAsked()).toEqual([
    {
      type: 'read-video-days',
      youtubeChannelId: 'UCsampleOwnChannel00001x',
      videoId: 'ownvideo002',
      window: 'last7',
    },
  ])
  expect(lines()).toHaveLength(1)
  expect(path()).toBe('M0.00,75.00L100.00,0.00L200.00,150.00L300.00,100.00L400.00,50.00')
  const picture = lines()[0]?.shadowRoot?.querySelector('svg')
  expect([picture?.style.left, picture?.style.top]).toEqual(['20px', '10px'])
  expect(picture?.getAttribute('aria-label')).toBeTruthy()
  expect(keyed()).toBe(true)
  expect(eventsIn(asked)).toEqual([shownOn('analytics', { fromCache: false })])
})

test('since publish, the line is a running total from the publish time', async () => {
  vi.stubEnv('TZ', 'America/New_York')
  days = {
    state: 'read',
    publishedAt: '2026-12-25T22:20:00Z',
    days: [
      { day: '2026-12-25', engagedViews: 30 },
      { day: '2026-12-26', engagedViews: 15 },
    ],
  }
  await showPage('video-analytics-hub-since-published', {
    scale: ['60', '40', '20', '0'],
    dates: ['Dec 25, 2026, 5:20 PM', 'Dec 28, 2026, 5:20 PM'],
  })

  // Pacific midnight is 9 h 40 min after the publish time, of the chart's 72 hours.
  expect(path()).toBe('M0.00,150.00L80.56,75.00L280.56,37.50')
  vi.unstubAllEnvs()
})

test("with the flag off, there is no line, no key, no read of the days and no read of the chart's labels", async () => {
  const labelsRead = readsOfLabels()
  flag = false
  await showPage('video-analytics-hub-7-days')

  expect(hosts()).toHaveLength(2)
  expect(keyed()).toBe(false)
  expect(daysAsked()).toEqual([])
  expect(labelsRead).toEqual([])
})

describe('no line, and the figure as it was, when', () => {
  test.each<[string, () => { scale: string[]; dates: string[] } | undefined]>([
    ['the scale cannot be read', () => ({ ...week, scale: ['a lot', '4', '2', '0'] })],
    [
      'the days are not the ones expected',
      () => ({ ...week, dates: ['Dec 1, 2026', 'Dec 7, 2026'] }),
    ],
    [
      'the days could not be read',
      () => {
        days = { state: 'failed' }
        return undefined
      },
    ],
    [
      'a day is above the scale',
      () => {
        days = engaged(3, 7)
        return undefined
      },
    ],
  ])('%s', async (_, change) => {
    await showPage('video-analytics-hub-7-days', change())

    expect(lines()).toEqual([])
    expect(keyed()).toBe(false)
    expect(hosts()).toHaveLength(2)
    expect(eventsIn(asked)).toEqual([shownOn('analytics', { fromCache: false })])
  })

  test('the period is one with no days to match, such as the first 24 hours', async () => {
    await showPage('video-analytics-hub-first-24-hours')

    expect(lines()).toEqual([])
    expect(daysAsked()).toEqual([])
  })
})

test('the figure shows while the days are still being read', async () => {
  let answer: (read: VideoDaysRead) => void = () => {}
  days = () =>
    new Promise((resolve) => {
      answer = resolve
    })
  await showPage('video-analytics-hub-7-days')
  expect(hosts()).toHaveLength(2)

  answer(engaged(3))
  await vi.advanceTimersByTimeAsync(1_000)
  expect(path()).toBe('M0.00,75.00h0')
})

describe('once the line is up', () => {
  async function showWithLine(): Promise<void> {
    await showPage('video-analytics-hub-7-days')
    expect(lines()).toHaveLength(1)
  }

  test('another period takes it down at once, and its own line comes when Studio has drawn its chart', async () => {
    await showWithLine()
    let answer: (read: VideoDaysRead) => void = () => {}
    days = () =>
      new Promise((resolve) => {
        answer = resolve
      })
    pick(1)
    await vi.advanceTimersByTimeAsync(300)
    expect(lines()).toEqual([])
    expect(keyed()).toBe(false)

    drawChart({ scale: ['60', '40', '20', '0'], dates: ['Nov 30, 2026', 'Dec 27, 2026'] })
    answer(engaged(60))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(lines()).toHaveLength(1)
    // 2026-12-21 is the 22nd of the chart's 28 days.
    expect(path()).toBe(`M${((600 * 21) / 27).toFixed(2)},0.00h0`)
  })

  test("another period takes it down while that period's figure is still being read", async () => {
    await showWithLine()
    figure = () => new Promise(() => {})
    pick(1)
    await vi.advanceTimersByTimeAsync(1_000)

    expect(lines()).toEqual([])
  })

  test("the last period's chart, still up under the new period, gets no line", async () => {
    await showWithLine()
    pick(1)
    await vi.advanceTimersByTimeAsync(1_000)

    expect(lines()).toEqual([])
  })

  test('Studio drawing its chart anew leaves one line, on the new chart', async () => {
    await showWithLine()
    drawChart({ ...week, scale: ['12', '8', '4', '0'] })
    await vi.advanceTimersByTimeAsync(1_000)

    expect(lines()).toHaveLength(1)
    expect(path()?.startsWith('M0.00,112.50L100.00,75.00')).toBe(true)
    expect(daysAsked()).toHaveLength(1)
  })

  test('a change of page that leaves the chart as it is keeps the same line', async () => {
    await showWithLine()
    const [line] = lines()
    document.body.append(document.createElement('div'))
    holderAt = { left: 100, top: 300 }
    await vi.advanceTimersByTimeAsync(1_000)

    expect(lines()).toEqual([line])
  })

  test('a chart that moves within the element the line is placed from takes its line along', async () => {
    hostAt = { left: 0, top: 0 }
    await showWithLine()
    const top = () => lines()[0]?.shadowRoot?.querySelector('svg')?.style.top
    expect(top()).toBe('410px')

    holderAt = { left: 100, top: 440 }
    document.body.append(document.createElement('div'))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(lines()).toHaveLength(1)
    expect(top()).toBe('450px')
  })

  test('a key that pushes the chart down leaves the line on the chart', async () => {
    keyPushes = 20
    await showWithLine()
    const [line] = lines()
    document.body.append(document.createElement('div'))
    await vi.advanceTimersByTimeAsync(1_000)

    expect(line?.shadowRoot?.querySelector('svg')?.style.top).toBe('10px')
    expect(lines()).toEqual([line])
  })

  test('the flag turned off takes it down at the next look', async () => {
    await showWithLine()
    flag = false
    await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
    document.body.append(document.createElement('div'))
    await vi.advanceTimersByTimeAsync(1_000)

    expect(lines()).toEqual([])
    expect(keyed()).toBe(false)
  })

  test('leaving the Overview tab takes it down', async () => {
    await showWithLine()
    url = hubUrl.replace('hub_overview', 'hub_reach')
    watcher.navigated(url)
    await vi.advanceTimersByTimeAsync(1_000)

    expect(hosts()).toEqual([])
  })
})

test('a failed read of the days is asked again once a line would be', async () => {
  days = { state: 'failed' }
  await showPage('video-analytics-hub-7-days')
  expect(daysAsked()).toHaveLength(1)

  days = engaged(3, 6)
  await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
  document.body.append(document.createElement('div'))
  await vi.advanceTimersByTimeAsync(1_000)

  expect(daysAsked()).toHaveLength(2)
  expect(lines()).toHaveLength(1)
})

describe('back from a period with no line, the days are read anew', () => {
  async function leaveAndReturn(): Promise<void> {
    redrawSectionAs('video-analytics-hub-first-24-hours')
    await vi.advanceTimersByTimeAsync(1_000)
    expect(lines()).toEqual([])
    redrawSectionAs('video-analytics-hub-7-days')
    drawChart(week)
    await vi.advanceTimersByTimeAsync(1_000)
  }

  test('and the line runs through a day processed meanwhile', async () => {
    days = engaged(3, 6)
    await showPage('video-analytics-hub-7-days')
    expect(path()).toBe('M0.00,75.00L100.00,0.00')

    days = engaged(3, 6, 0)
    await leaveAndReturn()

    expect(daysAsked()).toHaveLength(2)
    expect(path()).toBe('M0.00,75.00L100.00,0.00L200.00,150.00')
  })

  test('and an answer still out when the creator left draws nothing', async () => {
    const answers: ((read: VideoDaysRead) => void)[] = []
    days = () => new Promise((resolve) => answers.push(resolve))
    await showPage('video-analytics-hub-7-days')
    await leaveAndReturn()
    expect(answers).toHaveLength(2)

    answers[0]?.(engaged(3))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(lines()).toEqual([])

    answers[1]?.(engaged(3, 6))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(path()).toBe('M0.00,75.00L100.00,0.00')
  })

  test('and a failed read leaves the figure, with no line, key or hover row', async () => {
    await showPage('video-analytics-hub-7-days')
    expect(lines()).toHaveLength(1)

    days = { state: 'failed' }
    await leaveAndReturn()

    expect(hosts()).toHaveLength(2)
    expect(lines()).toEqual([])
    expect(keyed()).toBe(false)
    expect(await cardAt(0)).toBeUndefined()
  })
})

describe('the card Studio opens on a hovered day', () => {
  test("holds that day's engaged views before the card is painted, day after day", async () => {
    days = engaged(3, 6, 0, 2, 4)
    await showPage('video-analytics-hub-7-days')
    expect(inCard()).toBeUndefined()

    expect(await cardAt(1 / 6)).toEqual(['6', 'engaged views'])
    expect(await cardAt(2 / 6)).toEqual(['0', 'engaged views'])
    expect(await cardAt(0)).toEqual(['3', 'engaged views'])
  })

  test('writes a large figure as the figure on the page is written', async () => {
    days = engaged(1234)
    await showPage('video-analytics-hub-7-days', { ...week, scale: ['1,500', '1,000', '500', '0'] })

    expect(await cardAt(0)).toEqual(['1,234', 'engaged views'])
  })

  test('that was open before the line came gets its row with the line', async () => {
    let answer: (read: VideoDaysRead) => void = () => {}
    days = () =>
      new Promise((resolve) => {
        answer = resolve
      })
    await showPage('video-analytics-hub-7-days')
    expect(await cardAt(1 / 6)).toBeUndefined()

    answer(engaged(3, 6))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(inCard()).toEqual(['6', 'engaged views'])
  })

  // The first two follow a day with no row, the rest a day with one, which Studio measures.
  test('stays as far above the dot as Studio puts it, whichever day came before', async () => {
    days = engaged(3, 6, 0, 2, 4)
    await showPage('video-analytics-hub-7-days')
    const seen = []
    for (const day of [6, 0, 1, 1, 2, 6, 5, 3]) {
      const row = await cardAt(day / 6)
      seen.push([day, row?.[0], gap()])
    }

    expect(seen).toEqual([
      [6, undefined, 10],
      [0, '3', 10],
      [1, '6', 10],
      [1, '6', 10],
      [2, '0', 10],
      [6, undefined, 10],
      [5, undefined, 10],
      [3, '2', 10],
    ])
  })

  test('stays where it is when Studio changes something in it on the same day', async () => {
    await showPage('video-analytics-hub-7-days')
    for (const share of [0, 1 / 6, 1]) {
      await cardAt(share)
      cardBody()?.querySelector('span')?.replaceChildren('The day')
      await Promise.resolve()
      expect(gap()).toBe(10)
    }
  })

  test.each([113, 98, 91])('stays at the top of the window, dot at %i', async (at) => {
    await showPage('video-analytics-hub-7-days')
    dotTop = at
    for (const share of [0, 1 / 6, 1]) {
      await cardAt(share)
      expect(cardBody()?.getBoundingClientRect().top).toBe(10)
    }
  })

  test('follows the guide line when Studio leaves the content as it is', async () => {
    await showPage('video-analytics-hub-7-days')
    await cardAt(0)
    document.querySelector('.dot-follow-domain-line')?.setAttribute('x1', '100')
    await Promise.resolve()

    expect(inCard()?.[0]).toBe('6')
  })

  test.each([
    ['a day YouTube has not processed', 5 / 6],
    ['a place between two days', 1.5 / 6],
  ])('holds nothing of ours on %s, also after a day that had a row', async (_, share) => {
    await showPage('video-analytics-hub-7-days')
    expect(await cardAt(1 / 6)).toBeDefined()

    expect(await cardAt(share)).toBeUndefined()
  })

  test('holds nothing of ours since publish, under a line that is up', async () => {
    vi.stubEnv('TZ', 'America/New_York')
    days = {
      state: 'read',
      publishedAt: '2026-12-25T22:20:00Z',
      days: [{ day: '2026-12-25', engagedViews: 30 }],
    }
    await showPage('video-analytics-hub-since-published', {
      scale: ['60', '40', '20', '0'],
      dates: ['Dec 25, 2026, 5:20 PM', 'Dec 28, 2026, 5:20 PM'],
    })
    expect(lines()).toHaveLength(1)

    expect(await cardAt(0)).toBeUndefined()
    vi.unstubAllEnvs()
  })

  test('holds nothing of ours where the chart gets no line, or with the flag off', async () => {
    days = { state: 'failed' }
    await showPage('video-analytics-hub-7-days')
    expect(await cardAt(0)).toBeUndefined()
    watcher.stop()

    days = engaged(3)
    flag = false
    await showPage('video-analytics-hub-7-days')
    expect(await cardAt(0)).toBeUndefined()
  })

  test("holds none of the last period's days once another is picked, nor once its chart is drawn", async () => {
    await showPage('video-analytics-hub-7-days')
    days = () => new Promise(() => {})
    pick(1)
    // The third of the chart is a day of both periods.
    expect(await cardAt(1 / 3)).toBeUndefined()

    pick(0)
    expect(await cardAt(1 / 3)).toBeDefined()
    document.querySelectorAll('.x.axis tspan').forEach((label, index) => {
      label.textContent = ['Nov 30, 2026', 'Dec 27, 2026'][index] ?? ''
    })
    expect(await cardAt(1 / 3)).toBeUndefined()
  })

  test.each<[string, () => void]>([
    ['another period', () => pick(1)],
    [
      'the flag turned off',
      () => {
        flag = false
        vi.advanceTimersByTime(signedInReadKeptMs)
        document.body.append(document.createElement('div'))
      },
    ],
    [
      'another tab of the page',
      () => {
        url = hubUrl.replace('hub_overview', 'hub_reach')
        watcher.navigated(url)
      },
    ],
  ])('is left with nothing of ours by %s, then and on the next hover', async (_, change) => {
    await showPage('video-analytics-hub-7-days')
    expect(await cardAt(0)).toBeDefined()

    change()
    await vi.advanceTimersByTimeAsync(1_000)
    const left = () => hosts().filter((host) => host.closest('.aplos-hovercard'))
    expect(left()).toEqual([])
    expect(await cardAt(1 / 6)).toBeUndefined()
    expect(left()).toEqual([])
  })
})
