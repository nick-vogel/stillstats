// @vitest-environment jsdom
// Limits: saved Studio sections and fixed plot geometry cannot show a live chart redraw or when
// Google processes a day. In Chrome, leave First 24 hours open across an advance in the processed
// day, return to 7 days and compare the last dot with the date above the cards.
import { expect, test, vi } from 'vitest'
import flags from '../../../../apps/api/flags/production.json'
import type { AskBackground, BackgroundRequest } from '../../../../apps/extension/src/messages.ts'
import { videoAnalyticsPage } from '../../../../apps/extension/src/surfaces/analytics.ts'
import { lineClicks } from '../../../../apps/extension/src/surfaces/line-clicks.ts'
import { reportThrough, watchPage } from '../../../../apps/extension/src/surfaces/page-watcher.ts'
import {
  loadStudioPage,
  savedStudioElement,
} from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import { answerWith, videoOf } from '../../../../apps/extension/src/surfaces/testing.ts'

const week = 'video-analytics-hub-7-days'
const section = '[data-target-id="video_overview_time_period_dependent_section_ownvideo002"]'

function drawWeek() {
  const tick = (label: string) =>
    `<g class="tick"><text>${label}</text><line class="gridline"></line></g>`
  document.querySelector('.aplos-chart-container')?.insertAdjacentHTML(
    'afterbegin',
    `<svg class="aplos-chart-svg">
      <g class="x axis">${['Dec 21, 2026', 'Dec 27, 2026'].map(tick).join('')}</g>
      <g class="y2 axis">${['6', '4', '2', '0'].map(tick).join('')}</g>
      <rect class="mouseCapturePane"></rect>
    </svg>`,
  )
}

const path = () =>
  document
    .querySelector('.aplos-chart-container [data-stillstats-surface]')
    ?.shadowRoot?.querySelector('path')
    ?.getAttribute('d')

test('returning from First 24 hours draws through the newly processed day of the refreshed week', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(Date.parse('2026-12-28T12:00:00Z'))
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const bottom = this.matches('.y2 .tick:last-child .gridline')
    return new DOMRect(0, bottom ? 150 : 0, 600, 0)
  })
  const url = loadStudioPage(week)
  drawWeek()
  const flag = flags.release_studio_chart_line
  const counts = [3, 6, 0, 2, 4]
  const video = { ...videoOf('ownvideo002', 15), publishedAt: '2026-12-21T18:00:00Z' }
  const ask = (async (request: BackgroundRequest) => {
    if (request.type === 'studio-chart-line') return flag
    if (request.type === 'read-videos') {
      return answerWith([{ ...video, engagedViews: counts.reduce((a, b) => a + b) }], {
        window: request.window,
        lastProcessedDay: `2026-12-${20 + counts.length}`,
      })
    }
    if (request.type === 'read-video-days') {
      return {
        state: 'read',
        publishedAt: video.publishedAt,
        days: counts.map((engagedViews, i) => ({ day: `2026-12-${21 + i}`, engagedViews })),
      }
    }
    return true
  }) as AskBackground
  const watcher = watchPage({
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
  try {
    await vi.advanceTimersByTimeAsync(5000)
    expect(path()).toMatch(/L400[.]00,50[.]00$/)
    document
      .querySelector(section)
      ?.replaceWith(savedStudioElement('video-analytics-hub-first-24-hours', section))
    await vi.advanceTimersByTimeAsync(5000)
    expect(path()).toBeUndefined()
    vi.setSystemTime(Date.parse('2026-12-28T22:00:00Z'))
    counts.push(5)
    document.querySelector(section)?.replaceWith(savedStudioElement(week, section))
    drawWeek()
    await vi.advanceTimersByTimeAsync(5000)
    const shown = [...document.querySelectorAll('[data-stillstats-surface="analytics"]')]
      .flatMap((host) => [...(host.shadowRoot?.children ?? [])])
      .filter((node) => node.localName !== 'style')
      .map((node) => node.textContent)
      .join(' ')
    expect(shown).toContain('26 Dec')
    const total = document.querySelector('[data-chart-line]')?.shadowRoot?.querySelector('.number')
    expect(total?.textContent).toBe('20')
    expect(path()).toMatch(/L500[.]00,25[.]00$/)
  } finally {
    watcher.stop()
    vi.restoreAllMocks()
    vi.useRealTimers()
  }
})
