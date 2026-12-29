// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AskBackground, BackgroundRequest } from '../../../../apps/extension/src/messages.ts'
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

const origin = 'https://stillstats.example'
const hubUrl = 'https://studio.youtube.com/video/ownvideo002/analytics/hub_overview'
const pageVideo = videoOf('ownvideo002', 1234)

let stop: () => void = () => {}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  stop()
  stop = () => {}
  vi.useRealTimers()
})

test.each([
  ['Bengali 7 days tab', '৭ দিন', 'last7', 'video-analytics-hub-7-days'],
  ['Bengali 28 days tab', '২৮ দিন', 'last28', 'video-analytics-hub-28-days'],
  ['Bengali 90 days More', '৯০ দিন', 'last90', 'video-analytics-hub-90-days'],
  ['Bengali 365 days More', '৩৬৫ দিন', 'last365', 'video-analytics-hub-90-days'],
  ['Persian 28 days tab', '۲۸ روز', 'last28', 'video-analytics-hub-28-days'],
  ['Arabic-Indic 28 days tab', '٢٨ يومًا', 'last28', 'video-analytics-hub-28-days'],
  ['Marathi 28 days tab', '२८ दिवस', 'last28', 'video-analytics-hub-28-days'],
  ['Fullwidth 28 days tab', '２８日間', 'last28', 'video-analytics-hub-28-days'],
] satisfies [string, string, string, StudioPage][])(
  '%s ("%s") reads %s instead of falling back to lifetime',
  async (_, words, expectedWindow, fixture) => {
    loadStudioPage(fixture)
    const chipText = document.querySelector(
      'chip-bar-view-model button[aria-selected="true"] .ytChipShapeText',
    )
    if (!chipText) throw new Error('the save has no selected period chip')
    chipText.textContent = words

    const asked: BackgroundRequest[] = []
    const ask = (async (request: BackgroundRequest) => {
      asked.push(request)
      return request.type === 'read-videos' ? answerWith([pageVideo]) : true
    }) as AskBackground
    const watcher = watchPage({
      document,
      url: () => hubUrl,
      surfaces: [videoAnalyticsPage({ ask, origin, locale: 'en-GB', lineClicks: lineClicks(ask) })],
      report: reportThrough(ask),
    })
    stop = watcher.stop
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)

    const windows = asked.flatMap((r) => (r.type === 'read-videos' ? [r.window] : []))
    expect(windows).toEqual([expectedWindow])
  },
)
