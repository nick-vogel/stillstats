// @vitest-environment jsdom
// Limits: jsdom lays nothing out, so these repros mock element bounding boxes just as
// apps/extension/src/surfaces/chart-line.test.ts does, and reproduce DOM/observer behaviour on
// Studio's saved 2026-12-28 Views chart fixture with the 2026-12-29 hover card markup.
// Human step: live Chrome hand check on a real video in Studio (stillstats#917).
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
      <g class="dot-follow-layer"><g class="dot-follow-group"><line class="dot-follow-domain-line"></line></g></g>
      <rect class="mouseCapturePane"></rect></g></svg>`,
  )
}

function hover(share: number): void {
  const around = document.querySelector('.aplos-chart-container')?.parentElement
  if (!around) throw new Error('missing chart wrapper')
  if (!around.querySelector('.aplos-hovercard'))
    around.insertAdjacentHTML(
      'beforeend',
      '<div class="aplos-hovercard"><div class="aplos-hovercard-content"></div></div>',
    )
  const content = around.querySelector('.aplos-hovercard-content')
  if (!content) throw new Error('missing hovercard content')
  content.innerHTML = `<div><ytcp-hover-card-view-model class="ytcpHoverCardViewModelHost">
    <div class="ytcpHoverCardViewModelHeader"><div class="ytcpHoverCardViewModelTitle"><span>A day</span></div></div>
    <ytcp-simple-metric-view-model><div class="ytcpSimpleMetricValue"><span>5</span></div></ytcp-simple-metric-view-model>
  </ytcp-hover-card-view-model></div>`
  around.querySelector('.dot-follow-domain-line')?.setAttribute('x1', String(600 * share))
}

const hosts = () => [...document.querySelectorAll('[data-stillstats-surface="analytics"]')]
const inCard = () => hosts().filter((host) => host.closest('.aplos-hovercard'))

let watcher: { navigated(to: string): void; stop(): void } | undefined

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const [, index, steps] = /at-(\d)-of-(\d)/.exec(this.getAttribute('class') ?? '') ?? []
    if (index) return new DOMRect(120, 410 + (150 * Number(index)) / Number(steps), 600, 0)
    if (this.matches('.dot-follow-domain-line'))
      return new DOMRect(120 + Number(this.getAttribute('x1')), 410, 0, 150)
    if (this.matches('ytcp-hover-card-view-model'))
      return new DOMRect(100, 300, 133, this.querySelector('[data-stillstats-surface]') ? 98 : 78)
    if (this.matches('.mouseCapturePane')) return new DOMRect(120, 410, 600, 150)
    return new DOMRect(100, 400, 0, 0)
  })
})

afterEach(() => {
  watcher?.stop()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

async function setup(days: VideoDaysRead, initialScale = week.scale) {
  loadStudioPage('video-analytics-hub-7-days')
  drawChart({ scale: initialScale, dates: week.dates })
  let url = hubUrl
  const ask = (async (request: BackgroundRequest) => {
    if (request.type === 'read-videos')
      return answerWith([videoOf('ownvideo002', 1234)]) as VideosRead
    if (request.type === 'studio-chart-line') return true
    if (request.type === 'read-video-days') return days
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
  return {
    navigate(next: string) {
      url = next
      watcher?.navigated(next)
    },
  }
}

test('Finding 1a: in-place y-axis tick redraw with same scale top keeps the line up but silences the hover card', async () => {
  await setup({
    state: 'read',
    publishedAt: '2026-12-01T14:30:00Z',
    days: [
      { day: '2026-12-21', engagedViews: 3 },
      { day: '2026-12-22', engagedViews: 6 },
    ],
  })
  hover(0)
  await Promise.resolve()
  expect(inCard()).toHaveLength(2)

  drawChart({ scale: ['6', '3', '0'], dates: week.dates })
  await vi.advanceTimersByTimeAsync(1_000)

  expect(hosts().filter((host) => host.closest('.aplos-chart-container'))).toHaveLength(1)
  hover(1 / 6)
  await Promise.resolve()
  expect(inCard()).toHaveLength(2)
})

test('Finding 1b: 0 engaged views across a y-axis scale redraw keeps the line up but silences the hover card', async () => {
  await setup(
    {
      state: 'read',
      publishedAt: '2026-12-01T14:30:00Z',
      days: [
        { day: '2026-12-21', engagedViews: 0 },
        { day: '2026-12-22', engagedViews: 0 },
      ],
    },
    ['3', '2', '1', '0'],
  )
  hover(0)
  await Promise.resolve()
  expect(inCard()).toHaveLength(2)

  drawChart({ scale: ['6', '4', '2', '0'], dates: week.dates })
  await vi.advanceTimersByTimeAsync(1_000)

  expect(hosts().filter((host) => host.closest('.aplos-chart-container'))).toHaveLength(1)
  hover(1 / 6)
  await Promise.resolve()
  expect(inCard()).toHaveLength(2)
})

test('Finding 2: leaving Overview while the section stays connected leaks keepHoverRow MutationObserver', async () => {
  const OriginalMutationObserver = globalThis.MutationObserver
  const hoverObservers = new Set<MutationObserver>()
  class TrackingMutationObserver extends OriginalMutationObserver {
    override observe(target: Node, options?: MutationObserverInit) {
      if ((options?.attributeFilter ?? []).includes('x1')) hoverObservers.add(this)
      return super.observe(target, options)
    }
    override disconnect() {
      hoverObservers.delete(this)
      return super.disconnect()
    }
  }
  vi.stubGlobal('MutationObserver', TrackingMutationObserver)

  const { navigate } = await setup({
    state: 'read',
    publishedAt: '2026-12-01T14:30:00Z',
    days: [{ day: '2026-12-21', engagedViews: 3 }],
  })
  expect(hoverObservers.size).toBe(1)

  navigate(hubUrl.replace('hub_overview', 'hub_reach'))
  await vi.advanceTimersByTimeAsync(1_000)

  expect(hosts()).toHaveLength(0)
  expect(hoverObservers.size).toBe(0)
})
