// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AskBackground, BackgroundRequest } from '../../../../apps/extension/src/messages.ts'
import type { VideoDaysRead, VideosRead } from '../../../../apps/extension/src/product-api.ts'
import { videoAnalyticsPage } from '../../../../apps/extension/src/surfaces/analytics.ts'
import { lineClicks } from '../../../../apps/extension/src/surfaces/line-clicks.ts'
import {
  giveUpAfterMs,
  reportThrough,
  watchPage,
} from '../../../../apps/extension/src/surfaces/page-watcher.ts'
import { loadStudioPage } from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import { answerWith, videoOf } from '../../../../apps/extension/src/surfaces/testing.ts'

const hubUrl = 'https://studio.youtube.com/video/ownvideo002/analytics/hub_overview'
const now = Date.parse('2026-12-28T22:20:00Z')
const week = { scale: ['6', '4', '2', '0'], dates: ['Dec 21, 2026', 'Dec 27, 2026'] }
const sincePub = {
  scale: ['60', '40', '20', '0'],
  dates: ['Dec 25, 2026, 5:20 PM', 'Dec 28, 2026, 5:20 PM'],
}

function drawChart({ scale, dates }: { scale: string[]; dates: string[] }): void {
  const holder = document.querySelector('.aplos-chart-container')
  if (!holder) throw new Error('missing chart holder')
  const tick = (label: string, line = '') =>
    `<g class="tick"><text class="label"><tspan>${label}</tspan></text><line class="tick-mark"></line><line class="gridline ${line}"></line></g>`
  holder.querySelector('svg')?.remove()
  holder.insertAdjacentHTML(
    'afterbegin',
    `<svg class="aplos-chart aplos-chart-svg" aria-hidden="true"><g class="aplos-draw-area">
      <g class="x axis"><text class="axis-title"></text>${dates.map((d) => tick(d)).join('')}</g>
      <g class="y axis"></g>
      <g class="y2 axis"><text class="axis-title"></text>${scale.map((l, i) => tick(l, `at-${i}-of-${scale.length - 1}`)).join('')}</g>
      <rect class="mouseCapturePane"></rect></g></svg>`,
  )
}

function pickChip(index: number, menuText?: string): void {
  document.querySelectorAll('chip-bar-view-model button').forEach((chip, at) => {
    chip.setAttribute('aria-selected', String(at === index))
    if (at === index && menuText !== undefined) {
      const textEl = chip.querySelector('.ytChipShapeText') ?? chip
      textEl.textContent = menuText
    }
  })
}

const hosts = () => [...document.querySelectorAll('[data-stillstats-surface="analytics"]')]
const lines = () => hosts().filter((h) => h.closest('.aplos-chart-container'))
const keyed = () => hosts().filter((h) => h.matches('[data-chart-line]')).length === 1

let holderRect: DOMRect
let plotRect: DOMRect
let gridRects: (index: number, steps: number) => DOMRect
let hostOriginRect: DOMRect | undefined
let watcher: { navigated(to: string): void; stop(): void } | undefined
let roInstances: Array<{
  cb: ResizeObserverCallback
  targets: Set<Element>
  disconnected: boolean
}>

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
  vi.stubEnv('TZ', 'America/New_York')
  holderRect = new DOMRect(100, 400, 650, 180)
  plotRect = new DOMRect(120, 410, 600, 150)
  gridRects = (index, steps) => new DOMRect(120, 410 + (150 * index) / steps, 600, 0)
  hostOriginRect = undefined
  roInstances = []
  vi.stubGlobal(
    'ResizeObserver',
    class FakeResizeObserver {
      cb: ResizeObserverCallback
      targets = new Set<Element>()
      disconnected = false
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb
        roInstances.push(this)
      }
      observe(target: Element) {
        this.targets.add(target)
      }
      unobserve(target: Element) {
        this.targets.delete(target)
      }
      disconnect() {
        this.disconnected = true
        this.targets.clear()
      }
    },
  )
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.matches('[data-stillstats-surface="analytics"]') && hostOriginRect)
      return hostOriginRect
    if (this.matches('.aplos-chart-container')) return holderRect
    const [, index, steps] = /at-(\d)-of-(\d)/.exec(this.getAttribute('class') ?? '') ?? []
    if (index) return gridRects(Number(index), Number(steps))
    if (this.matches('.mouseCapturePane')) return plotRect
    return new DOMRect(holderRect.left, holderRect.top, 0, 0)
  })
})

afterEach(() => {
  watcher?.stop()
  watcher = undefined
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test('1. switching from Since published to First 24 hours during readVideos must neither ask for days nor draw a line', async () => {
  loadStudioPage('video-analytics-hub-7-days')
  drawChart(week)
  const asked: BackgroundRequest[] = []
  let resolveVideos: (r: VideosRead) => void = () => {}
  let holdVideos = false
  const lifetimeDays: VideoDaysRead = {
    state: 'read',
    publishedAt: '2026-12-25T22:20:00Z',
    days: [{ day: '2026-12-25', engagedViews: 30 }],
  }
  const weekDays: VideoDaysRead = {
    state: 'read',
    publishedAt: '2026-12-25T22:20:00Z',
    days: [{ day: '2026-12-21', engagedViews: 3 }],
  }
  const ask = (async (req: BackgroundRequest) => {
    asked.push(req)
    if (req.type === 'studio-chart-line') return true
    if (req.type === 'read-video-days') return req.window === 'lifetime' ? lifetimeDays : weekDays
    if (req.type === 'read-videos') {
      if (holdVideos)
        return new Promise<VideosRead>((r) => {
          resolveVideos = r
        })
      return answerWith([videoOf('ownvideo002', 341)])
    }
    return true
  }) as AskBackground

  watcher = watchPage({
    document,
    url: () => hubUrl,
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
  expect(lines()).toHaveLength(1)

  // Cold path: 7 days -> Since published (slow readVideos) -> First 24 hours before readVideos resolves.
  const daysBefore = asked.filter((r) => r.type === 'read-video-days').length
  holdVideos = true
  drawChart(sincePub)
  pickChip(2)
  await vi.advanceTimersByTimeAsync(300)
  pickChip(3, 'First 24 hours')
  await vi.advanceTimersByTimeAsync(50)
  resolveVideos(answerWith([videoOf('ownvideo002', 341)]))
  await vi.advanceTimersByTimeAsync(0)
  expect(asked.filter((r) => r.type === 'read-video-days').length - daysBefore).toBe(0)

  // Cached-days path: Since published redraws Views number -> First 24 hours before readVideos resolves.
  holdVideos = false
  await vi.advanceTimersByTimeAsync(1_000)
  drawChart(sincePub)
  pickChip(2)
  await vi.advanceTimersByTimeAsync(1_000)
  expect(lines()).toHaveLength(1)

  holdVideos = true
  const viewsRow = document
    .querySelector(
      '[data-target-id^="video_overview_time_period_dependent_key_metrics_grid_"] yt-card-view-model ytcp-simple-metric-view-model',
    )
    ?.closest('yt-linear-layout-view-model')
  if (!viewsRow) throw new Error('missing views row')
  viewsRow.replaceWith(viewsRow.cloneNode(true))
  await vi.advanceTimersByTimeAsync(300)
  pickChip(3, 'First 24 hours')
  await vi.advanceTimersByTimeAsync(50)
  resolveVideos(answerWith([videoOf('ownvideo002', 341)]))
  await vi.advanceTimersByTimeAsync(0)
  expect(lines()).toHaveLength(0)
  expect(keyed()).toBe(false)
})

test('2. Since published recovers once a slightly slow local clock catches up to the chart label minute', async () => {
  vi.setSystemTime(Date.parse('2026-12-28T22:19:30Z'))
  loadStudioPage('video-analytics-hub-since-published')
  drawChart(sincePub)
  const ask = (async (req: BackgroundRequest) => {
    if (req.type === 'studio-chart-line') return true
    if (req.type === 'read-videos') return answerWith([videoOf('ownvideo002', 341)])
    if (req.type === 'read-video-days')
      return {
        state: 'read',
        publishedAt: '2026-12-25T22:20:00Z',
        days: [{ day: '2026-12-25', engagedViews: 30 }],
      }
    return true
  }) as AskBackground

  watcher = watchPage({
    document,
    url: () => hubUrl,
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
  await vi.advanceTimersByTimeAsync(1_000)
  expect(lines()).toHaveLength(0)

  await vi.advanceTimersByTimeAsync(120_000)
  document.body.append(document.createElement('div'))
  await vi.advanceTimersByTimeAsync(1_000)
  expect(lines()).toHaveLength(1)
})

test('3. moving a non-positioned chart holder relative to the host containing block repositions the SVG', async () => {
  loadStudioPage('video-analytics-hub-7-days')
  drawChart(week)
  hostOriginRect = new DOMRect(0, 0, 0, 0)
  const ask = (async (req: BackgroundRequest) => {
    if (req.type === 'studio-chart-line') return true
    if (req.type === 'read-video-days')
      return {
        state: 'read',
        publishedAt: '2026-12-01T14:30:00Z',
        days: [{ day: '2026-12-21', engagedViews: 3 }],
      }
    if (req.type === 'read-videos') return answerWith([videoOf('ownvideo002', 1234)])
    return true
  }) as AskBackground

  watcher = watchPage({
    document,
    url: () => hubUrl,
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
  expect(lines()[0]?.shadowRoot?.querySelector('svg')?.style.top).toBe('410px')

  holderRect = new DOMRect(100, 480, 650, 180)
  plotRect = new DOMRect(120, 490, 600, 150)
  gridRects = (index, steps) => new DOMRect(120, 490 + (150 * index) / steps, 600, 0)
  document.body.append(document.createElement('div'))
  await vi.advanceTimersByTimeAsync(1_000)
  expect(lines()[0]?.shadowRoot?.querySelector('svg')?.style.top).toBe('490px')
})

test('4. leaving Overview while Studio keeps the section connected disconnects ResizeObserver', async () => {
  loadStudioPage('video-analytics-hub-7-days')
  drawChart(week)
  let currentUrl = hubUrl
  const ask = (async (req: BackgroundRequest) => {
    if (req.type === 'studio-chart-line') return true
    if (req.type === 'read-video-days')
      return {
        state: 'read',
        publishedAt: '2026-12-01T14:30:00Z',
        days: [{ day: '2026-12-21', engagedViews: 3 }],
      }
    if (req.type === 'read-videos') return answerWith([videoOf('ownvideo002', 1234)])
    return true
  }) as AskBackground

  watcher = watchPage({
    document,
    url: () => currentUrl,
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
  expect(lines()).toHaveLength(1)
  const observer = roInstances.at(-1)
  expect(observer?.disconnected).toBe(false)

  currentUrl = hubUrl.replace('hub_overview', 'hub_reach')
  watcher.navigated(currentUrl)
  await vi.advanceTimersByTimeAsync(1_000)
  expect(hosts()).toHaveLength(0)
  expect(observer?.disconnected).toBe(true)
})
