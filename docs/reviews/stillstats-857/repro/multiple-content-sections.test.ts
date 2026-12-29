// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://studio.youtube.com/"}
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AskBackground, BackgroundRequest } from '../../../../apps/extension/src/messages.ts'
import { contentList } from '../../../../apps/extension/src/surfaces/content-list.ts'
import { lineClicks } from '../../../../apps/extension/src/surfaces/line-clicks.ts'
import {
  giveUpAfterMs,
  reportThrough,
  watchPage,
} from '../../../../apps/extension/src/surfaces/page-watcher.ts'
import { loadStudioPage } from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import { answerWith, videoOf } from '../../../../apps/extension/src/surfaces/testing.ts'

let stop = () => {}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  stop()
  vi.useRealTimers()
})

test('pageTitleIn attaches the Stillstats line to the section holding #video-list when an earlier ytcp-content-section exists', async () => {
  const url = loadStudioPage('content-list-videos')
  const activeSection = document.querySelector('ytcp-content-section')
  const allPages = activeSection?.closest('.all-pages')
  expect(activeSection).not.toBeNull()
  expect(allPages).not.toBeNull()

  const hiddenPage = document.createElement('ytcp-animatable')
  hiddenPage.setAttribute('name', 'channel.other')
  hiddenPage.setAttribute('style', 'display: none;')
  const hiddenSection = document.createElement('ytcp-content-section')
  const hiddenHeader = document.createElement('ytcp-entity-page-header')
  hiddenHeader.innerHTML = '<h1>Other section</h1>'
  hiddenSection.append(hiddenHeader)
  hiddenPage.append(hiddenSection)
  allPages?.prepend(hiddenPage)

  const ask = (async (request: BackgroundRequest) => {
    if (request.type !== 'read-videos') return true
    const ids = 'ids' in request ? request.ids : []
    return answerWith(ids.map((id, index) => videoOf(id, 10_000 + index)))
  }) as AskBackground

  const watcher = watchPage({
    document,
    url: () => url,
    surfaces: [
      contentList({
        ask,
        origin: 'https://stillstats.example',
        locale: 'en-GB',
        lineClicks: lineClicks(ask),
      }),
    ],
    report: reportThrough(ask),
  })
  stop = watcher.stop
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)

  const activeTitle = activeSection?.querySelector(':scope > ytcp-entity-page-header')
  expect({
    lineAfterActiveTitle: Boolean(
      activeTitle?.nextElementSibling?.matches('[data-stillstats-surface="content_list"]'),
    ),
    lineAfterHiddenTitle: Boolean(
      hiddenHeader.nextElementSibling?.matches('[data-stillstats-surface="content_list"]'),
    ),
  }).toEqual({
    lineAfterActiveTitle: true,
    lineAfterHiddenTitle: false,
  })
})
