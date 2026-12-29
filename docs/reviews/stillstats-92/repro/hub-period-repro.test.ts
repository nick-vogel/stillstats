// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AskBackground, BackgroundRequest } from '../../../../apps/extension/src/messages.ts'
import type { VideosRead } from '../../../../apps/extension/src/product-api.ts'
import { videoAnalyticsPage } from '../../../../apps/extension/src/surfaces/analytics.ts'
import { lineClicks } from '../../../../apps/extension/src/surfaces/line-clicks.ts'
import {
  giveUpAfterMs,
  reportThrough,
  watchPage,
} from '../../../../apps/extension/src/surfaces/page-watcher.ts'
import { loadStudioPage } from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import { answerWith, eventsIn, videoOf } from '../../../../apps/extension/src/surfaces/testing.ts'

const origin = 'https://stillstats.example'
const hubUrl = 'https://studio.youtube.com/video/ownvideo002/analytics/hub_overview'
const pageVideo = videoOf('ownvideo002', 1234)
const hosts = () => [...document.querySelectorAll('[data-stillstats-surface="analytics"]')]
const chips = () => [...document.querySelectorAll('chip-bar-view-model button')]

let watcher: { navigated(to: string): void; stop(): void } | undefined

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  watcher?.stop()
  vi.useRealTimers()
})

test('finding 1: switching between two More-menu periods via a text-node update reads the new period', async () => {
  loadStudioPage('video-analytics-hub-90-days')
  const asked: BackgroundRequest[] = []
  const ask = (async (request: BackgroundRequest) => {
    asked.push(request)
    return request.type === 'read-videos' ? answerWith([pageVideo]) : true
  }) as AskBackground
  watcher = watchPage({
    document,
    url: () => hubUrl,
    surfaces: [videoAnalyticsPage({ ask, origin, locale: 'en-GB', lineClicks: lineClicks(ask) })],
    report: reportThrough(ask),
  })
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)
  const windows = () => asked.flatMap((r) => (r.type === 'read-videos' ? [r.window] : []))
  expect(windows()).toEqual(['last90'])

  const textNode = document.querySelector(
    'chip-bar-view-model [role="combobox"] .ytChipShapeText',
  )?.firstChild
  if (!textNode || textNode.nodeType !== Node.TEXT_NODE) throw new Error('expected text node')
  textNode.nodeValue = 'First 24 hours'
  await vi.advanceTimersByTimeAsync(1_000)

  expect(windows()).toEqual(['last90', 'lifetime'])
})

test('finding 2: an in-flight read does not draw when aria-selected is cleared before it lands', async () => {
  loadStudioPage('video-analytics-hub-28-days')
  const asked: BackgroundRequest[] = []
  const answers: ((read: VideosRead) => void)[] = []
  const ask = (async (request: BackgroundRequest) => {
    asked.push(request)
    return request.type === 'read-videos'
      ? new Promise<VideosRead>((resolve) => {
          answers.push(resolve)
        })
      : true
  }) as AskBackground
  watcher = watchPage({
    document,
    url: () => hubUrl,
    surfaces: [videoAnalyticsPage({ ask, origin, locale: 'en-GB', lineClicks: lineClicks(ask) })],
    report: reportThrough(ask),
  })
  await vi.advanceTimersByTimeAsync(300)
  expect(answers).toHaveLength(1)

  for (const chip of chips()) chip.setAttribute('aria-selected', 'false')
  answers[0]?.(answerWith([videoOf('ownvideo002', 9999)]))
  await vi.advanceTimersByTimeAsync(10)

  expect(hosts()).toEqual([])
  expect(eventsIn(asked)).toEqual([])
})

test('finding 2b: an in-flight read does not draw when section data-target-id changes to another video', async () => {
  loadStudioPage('video-analytics-hub-28-days')
  const asked: BackgroundRequest[] = []
  const answers: ((read: VideosRead) => void)[] = []
  const ask = (async (request: BackgroundRequest) => {
    asked.push(request)
    return request.type === 'read-videos'
      ? new Promise<VideosRead>((resolve) => {
          answers.push(resolve)
        })
      : true
  }) as AskBackground
  watcher = watchPage({
    document,
    url: () => hubUrl,
    surfaces: [videoAnalyticsPage({ ask, origin, locale: 'en-GB', lineClicks: lineClicks(ask) })],
    report: reportThrough(ask),
  })
  await vi.advanceTimersByTimeAsync(300)
  expect(answers).toHaveLength(1)

  document
    .querySelector('[data-target-id="video_overview_time_period_dependent_section_ownvideo002"]')
    ?.setAttribute('data-target-id', 'video_overview_time_period_dependent_section_ownvideo001')
  answers[0]?.(answerWith([videoOf('ownvideo002', 9999)]))
  await vi.advanceTimersByTimeAsync(1_000)

  expect(hosts()).toEqual([])
  expect(eventsIn(asked)).toEqual([])
})
