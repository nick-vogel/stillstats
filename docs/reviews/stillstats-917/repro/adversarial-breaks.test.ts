// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { AskBackground, BackgroundRequest } from '../../../../apps/extension/src/messages.ts'
import type { VideoDaysRead, VideosRead } from '../../../../apps/extension/src/product-api.ts'
import { videoAnalyticsPage } from '../../../../apps/extension/src/surfaces/analytics.ts'
import { lineClicks } from '../../../../apps/extension/src/surfaces/line-clicks.ts'
import {
  giveUpAfterMs,
  reportThrough,
  watchPage,
} from '../../../../apps/extension/src/surfaces/page-watcher.ts'
import {
  loadStudioPage,
  type StudioPage,
} from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import { answerWith, videoOf } from '../../../../apps/extension/src/surfaces/testing.ts'

const hubUrl = 'https://studio.youtube.com/video/ownvideo002/analytics/hub_overview'
const now = Date.parse('2026-12-28T22:20:00Z')
const week = { scale: ['6', '4', '2', '0'], dates: ['Dec 21, 2026', 'Dec 27, 2026'] }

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

let holderAt: { left: number; top: number }
let guideHidden: boolean
let cardTop: number

function placeOf(element: Element): DOMRect {
  const { left, top } = holderAt
  const [, index, steps] = /at-(\d)-of-(\d)/.exec(element.getAttribute('class') ?? '') ?? []
  if (index) return new DOMRect(left + 20, top + 10 + (150 * Number(index)) / Number(steps), 600, 0)
  if (element.matches('.dot-follow-domain-line')) {
    if (guideHidden) return new DOMRect(0, 0, 0, 0)
    return new DOMRect(left + 20 + Number(element.getAttribute('x1')), top + 10, 0, 150)
  }
  if (element.matches('ytcp-hover-card-view-model'))
    return new DOMRect(
      left,
      cardTop,
      133,
      element.querySelector('[data-stillstats-surface]') ? 98 : 78,
    )
  if (element.matches('.mouseCapturePane')) return new DOMRect(left + 20, top + 10, 600, 150)
  return new DOMRect(left, top, 0, 0)
}

function hover(share: number): void {
  const around = document.querySelector('.aplos-chart-container')?.parentElement
  if (!around) throw new Error('no chart holder parent')
  if (!around.querySelector('.aplos-hovercard'))
    around.insertAdjacentHTML(
      'beforeend',
      '<div class="aplos-hovercard"><div class="aplos-hovercard-content"></div></div>',
    )
  const content = around.querySelector('.aplos-hovercard-content')!
  content.innerHTML = `<div><ytcp-hover-card-view-model class="ytcpHoverCardViewModelHost">
    <div class="ytcpHoverCardViewModelHeader"><div class="ytcpHoverCardViewModelTitle"><span>A day</span></div></div>
    <ytcp-simple-metric-view-model><div class="ytcpSimpleMetricValue"><span>5</span></div></ytcp-simple-metric-view-model>
  </ytcp-hover-card-view-model></div>`
  around.querySelector('.dot-follow-domain-line')?.setAttribute('x1', String(600 * share))
}

let figure: () => VideosRead | Promise<VideosRead>
let flag: boolean
let days: VideoDaysRead
let url: string
let watcher: { navigated(to: string): void; stop(): void } | undefined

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
  url = hubUrl
  const ask = (async (request: BackgroundRequest) => {
    if (request.type === 'read-videos') return figure()
    if (request.type === 'studio-chart-line') return flag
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
}

const hosts = () => [...document.querySelectorAll('[data-stillstats-surface="analytics"]')]
const lines = () => hosts().filter((host) => host.closest('.aplos-chart-container'))
const inCard = () => {
  const cardHosts = hosts().filter((host) => host.closest('.aplos-hovercard'))
  if (cardHosts.length === 0) return undefined
  const row = cardHosts.find((h) => h.parentElement?.localName === 'ytcp-hover-card-view-model')
  const words = [...(row?.shadowRoot?.querySelectorAll('span') ?? [])].map((s) => s.textContent)
  return words
}
const cardAt = async (share: number) => {
  hover(share)
  await Promise.resolve()
  return inCard()
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
  holderAt = { left: 100, top: 400 }
  guideHidden = false
  cardTop = 300
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return placeOf(this)
  })
  figure = () => answerWith([videoOf('ownvideo002', 1234)])
  flag = true
  days = engaged(3, 6, 0, 2, 4)
  watcher = undefined
})

afterEach(() => {
  watcher?.stop()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('stillstats#917 adversarial repros', () => {
  test('1. in-place SVG redraw with equivalent scale top keeps stale keepHoverRow labels and suppresses the hover row', async () => {
    await showPage('video-analytics-hub-7-days')
    expect(lines()).toHaveLength(1)
    expect(await cardAt(1 / 6)).toEqual(['6', 'engaged views'])

    drawChart({ scale: ['6', '3', '0'], dates: week.dates })
    await vi.advanceTimersByTimeAsync(1_000)

    expect(lines()).toHaveLength(1)
    expect(await cardAt(1 / 6)).toEqual(['6', 'engaged views'])
  })

  test('2. leaving Overview tab while section stays mounted leaks keepHoverRow MutationObserver and ResizeObserver', async () => {
    const disconnectSpies: ReturnType<typeof vi.fn>[] = []
    const OrigMO = globalThis.MutationObserver
    class TrackedMO extends OrigMO {
      disconnectSpy = vi.fn()
      constructor(cb: MutationCallback) {
        super(cb)
        disconnectSpies.push(this.disconnectSpy)
      }
      override disconnect() {
        this.disconnectSpy()
        super.disconnect()
      }
    }
    vi.stubGlobal('MutationObserver', TrackedMO)

    const resizeDisconnect = vi.fn()
    class FakeRO {
      observe() {}
      unobserve() {}
      disconnect = resizeDisconnect
    }
    vi.stubGlobal('ResizeObserver', FakeRO)

    await showPage('video-analytics-hub-7-days')
    const hoverDisconnect = disconnectSpies.at(-1)!
    expect(hoverDisconnect).not.toHaveBeenCalled()

    url = hubUrl.replace('hub_overview', 'hub_reach')
    watcher!.navigated(url)
    await vi.advanceTimersByTimeAsync(1_000)

    expect(hoverDisconnect).toHaveBeenCalled()
    expect(resizeDisconnect).toHaveBeenCalled()
  })

  test('3. navigating to another video while previous section stays mounted leaves old line and hover row up during pending read', async () => {
    await showPage('video-analytics-hub-7-days')
    expect(await cardAt(1 / 6)).toEqual(['6', 'engaged views'])

    const sectionA = document.querySelector(
      '[data-target-id="video_overview_time_period_dependent_section_ownvideo002"]',
    )!
    const sectionB = sectionA.cloneNode(true) as Element
    for (const h of sectionB.querySelectorAll('[data-stillstats-surface]')) h.remove()
    sectionB.setAttribute(
      'data-target-id',
      'video_overview_time_period_dependent_section_ownvideo003',
    )
    sectionA.parentElement!.append(sectionB)

    figure = () => new Promise(() => {})
    url = 'https://studio.youtube.com/video/ownvideo003/analytics/hub_overview'
    watcher!.navigated(url)
    await vi.advanceTimersByTimeAsync(1_000)

    expect(inCard()).toBeUndefined()
    expect(lines()).toEqual([])
  })

  test('4. zero-height hidden guide line at (0,0) falsely matches Day 0 when plot.left is within 0.25 day-steps of viewport left', async () => {
    await showPage('video-analytics-hub-7-days')
    expect(await cardAt(1 / 6)).toEqual(['6', 'engaged views'])

    holderAt = { left: -10, top: 400 }
    guideHidden = true
    document.querySelector('.dot-follow-domain-line')!.setAttribute('x1', '300')
    await Promise.resolve()

    expect(inCard()).toBeUndefined()
  })
})
