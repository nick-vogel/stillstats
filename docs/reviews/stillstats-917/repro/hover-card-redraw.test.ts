// @vitest-environment jsdom
// Limits: jsdom lays nothing out, so this repro mocks element bounding boxes just as
// apps/extension/src/surfaces/chart-line.test.ts does, and reproduces viewsChartLine.draw()
// redrawing while Studio's hover card stays open on the saved 2026-12-28 Views chart fixture.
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

let holderAt: { left: number; top: number }
let hostAt: { left: number; top: number } | undefined
let dotTop: number
let cardTop: number
let watcher: { navigated(to: string): void; stop(): void } | undefined

const liftOf = (body: Element) => {
  const first = body.closest('.aplos-hovercard-content')?.firstElementChild
  return first instanceof HTMLElement ? Number.parseFloat(first.style.marginTop) || 0 : 0
}
const cardBody = () => document.querySelector('.aplos-hovercard ytcp-hover-card-view-model')
const gap = () => dotTop - (cardBody()?.getBoundingClientRect().bottom ?? Number.NaN)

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

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
  holderAt = { left: 100, top: 400 }
  hostAt = { left: 0, top: 0 }
  dotTop = 388
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const at = (this.matches('[data-stillstats-surface]') && hostAt) || holderAt
    const [, index, steps] = /at-(\d)-of-(\d)/.exec(this.getAttribute('class') ?? '') ?? []
    if (index)
      return new DOMRect(at.left + 20, at.top + 10 + (150 * Number(index)) / Number(steps), 600, 0)
    if (this.matches('.dot-follow-domain-line'))
      return new DOMRect(at.left + 20 + Number(this.getAttribute('x1')), at.top + 10, 0, 150)
    if (this.matches('ytcp-hover-card-view-model'))
      return new DOMRect(
        at.left,
        cardTop + liftOf(this),
        133,
        this.querySelector('[data-stillstats-surface]') ? 98 : 78,
      )
    if (this.matches('.mouseCapturePane')) return new DOMRect(at.left + 20, at.top + 10, 600, 150)
    return new DOMRect(at.left, at.top, 0, 0)
  })
})

afterEach(() => {
  watcher?.stop()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

async function setup(): Promise<void> {
  loadStudioPage('video-analytics-hub-7-days')
  drawChart(week)
  const days: VideoDaysRead = {
    state: 'read',
    publishedAt: '2026-12-01T14:30:00Z',
    days: [3, 6, 0, 2, 4].map((engagedViews, i) => ({
      day: `2026-12-${String(21 + i).padStart(2, '0')}`,
      engagedViews,
    })),
  }
  const ask = (async (request: BackgroundRequest) => {
    if (request.type === 'read-videos')
      return answerWith([videoOf('ownvideo002', 1234)]) as VideosRead
    if (request.type === 'studio-chart-line') return true
    if (request.type === 'read-video-days') return days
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
}

test('Finding 2a: mid-hover chart redraw after a processed day keeps the card 10px above the dot', async () => {
  await setup()
  hover(0)
  await Promise.resolve()
  hover(1 / 6)
  await Promise.resolve()
  expect(gap()).toBe(10)

  holderAt = { left: 100, top: 440 }
  document.body.append(document.createElement('div'))
  await vi.advanceTimersByTimeAsync(1_000)

  expect(gap()).toBe(10)
})

test('Finding 2b: mid-hover chart redraw on an unprocessed day after a processed day keeps the card 10px above the dot', async () => {
  await setup()
  hover(1 / 6)
  await Promise.resolve()
  hover(6 / 6)
  await Promise.resolve()
  expect(gap()).toBe(10)

  holderAt = { left: 100, top: 440 }
  document.body.append(document.createElement('div'))
  await vi.advanceTimersByTimeAsync(1_000)

  expect(gap()).toBe(10)
})
