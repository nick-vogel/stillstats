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

function drawChart({ scale, dates }: { scale: string[]; dates: string[] }): void {
  const holder = document.querySelector('.aplos-chart-container')
  if (!holder) throw new Error('missing chart holder')
  const tick = (label: string, line = '') =>
    `<g class="tick"><text class="label"><tspan>${label}</tspan></text><line class="tick-mark"></line><line class="gridline ${line}"></line></g>`
  holder.querySelector('svg')?.remove()
  holder.insertAdjacentHTML(
    'afterbegin',
    `<svg class="aplos-chart aplos-chart-svg" aria-hidden="true"><g class="aplos-draw-area">
      <g class="x axis"><text class="axis-title"></text>${dates.map((date) => tick(date)).join('')}</g>
      <g class="y axis"></g>
      <g class="y2 axis"><text class="axis-title"></text>${scale.map((label, index) => tick(label, `at-${index}-of-${scale.length - 1}`)).join('')}</g>
      <rect class="mouseCapturePane"></rect></g></svg>`,
  )
}

function placeOf(element: Element): DOMRect {
  const [, index, steps] = /at-(\d)-of-(\d)/.exec(element.getAttribute('class') ?? '') ?? []
  if (index) return new DOMRect(120, 410 + (150 * Number(index)) / Number(steps), 600, 0)
  if (element.matches('.mouseCapturePane')) return new DOMRect(120, 410, 600, 150)
  return new DOMRect(100, 400, 0, 0)
}

let watcher: { navigated(to: string): void; stop(): void } | undefined

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return placeOf(this)
  })
})

afterEach(() => {
  watcher?.stop()
  watcher = undefined
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test('switching from Since published to First 24 hours while read-videos is in flight does not ask for video days on First 24 hours (Finding 4)', async () => {
  vi.stubEnv('TZ', 'America/New_York')
  loadStudioPage('video-analytics-hub-7-days')
  drawChart({ scale: ['6', '4', '2', '0'], dates: ['Dec 21, 2026', 'Dec 27, 2026'] })

  const asked: BackgroundRequest[] = []
  let holdNextVideos = false
  let resolveVideos: (read: VideosRead) => void = () => {}
  const ask = (async (request: BackgroundRequest) => {
    asked.push(request)
    if (request.type === 'read-videos') {
      if (holdNextVideos) {
        return new Promise<VideosRead>((resolve) => {
          resolveVideos = resolve
        })
      }
      return answerWith([videoOf('ownvideo002', 1234)])
    }
    if (request.type === 'studio-chart-line') return true
    if (request.type === 'read-video-days') {
      return {
        state: 'read',
        publishedAt: '2026-12-25T22:20:00Z',
        days: [
          { day: '2026-12-25', engagedViews: 30 },
          { day: '2026-12-26', engagedViews: 15 },
        ],
      } satisfies VideoDaysRead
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
  asked.length = 0

  holdNextVideos = true
  const chips = [...document.querySelectorAll('chip-bar-view-model button')]
  chips.forEach((chip, i) => {
    chip.setAttribute('aria-selected', String(i === 2))
  })
  await vi.advanceTimersByTimeAsync(250)

  chips[2]?.setAttribute('aria-selected', 'false')
  chips[3]?.setAttribute('aria-selected', 'true')
  if (chips[3]) chips[3].textContent = 'First 24 hours'

  resolveVideos(answerWith([videoOf('ownvideo002', 1234)]))
  await vi.advanceTimersByTimeAsync(0)

  expect(asked.filter((r) => r.type === 'read-video-days')).toEqual([])
})

test('leaving hub_overview while Studio keeps the section connected disconnects ResizeObserver (Finding 5)', async () => {
  let observed = 0
  let disconnected = 0
  class FakeResizeObserver {
    observe() {
      observed += 1
    }
    disconnect() {
      disconnected += 1
    }
    unobserve() {}
  }
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)

  loadStudioPage('video-analytics-hub-7-days')
  drawChart({ scale: ['6', '4', '2', '0'], dates: ['Dec 21, 2026', 'Dec 27, 2026'] })
  let url = hubUrl
  const ask = (async (request: BackgroundRequest) => {
    if (request.type === 'read-videos') return answerWith([videoOf('ownvideo002', 1234)])
    if (request.type === 'studio-chart-line') return true
    if (request.type === 'read-video-days') {
      return {
        state: 'read',
        publishedAt: '2026-12-01T14:30:00Z',
        days: [{ day: '2026-12-21', engagedViews: 3 }],
      } satisfies VideoDaysRead
    }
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
  expect(observed).toBe(1)

  url = hubUrl.replace('hub_overview', 'hub_reach')
  watcher.navigated(url)
  await vi.advanceTimersByTimeAsync(1_000)

  expect(disconnected).toBe(1)
})
