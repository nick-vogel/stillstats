// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://studio.youtube.com/"}
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AskBackground, BackgroundRequest } from '../../../../apps/extension/src/messages.ts'
import { contentList } from '../../../../apps/extension/src/surfaces/content-list.ts'
import { lineClicks } from '../../../../apps/extension/src/surfaces/line-clicks.ts'
import {
  giveUpAfterMs,
  passEveryMs,
  reportThrough,
  watchPage,
} from '../../../../apps/extension/src/surfaces/page-watcher.ts'
import { loadStudioPage } from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import {
  answerWith,
  studioChanges,
  videoOf,
} from '../../../../apps/extension/src/surfaces/testing.ts'

const startsInset = (host: Element | null | undefined) =>
  [...(host?.shadowRoot?.querySelector('style')?.sheet?.cssRules ?? [])].some(
    (rule) =>
      rule instanceof CSSStyleRule &&
      rule.selectorText === '.line' &&
      rule.style.getPropertyValue('margin-inline-start') === '32px',
  )

let stop = () => {}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  stop()
  vi.useRealTimers()
})

test('replacing ytcp-entity-page-header in place with .ytcpContentSectionHeaderPageHeader updates the line inset style', async () => {
  const url = loadStudioPage('content-list')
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

  const oldTitle = document.querySelector('ytcp-content-section > ytcp-entity-page-header')
  expect(oldTitle).not.toBeNull()
  expect(startsInset(oldTitle?.nextElementSibling)).toBe(false)

  const newTitle = oldTitle?.cloneNode(true)
  expect(newTitle).toBeInstanceOf(Element)
  if (!(newTitle instanceof Element)) return
  newTitle.classList.add('ytcpContentSectionHeaderPageHeader')
  oldTitle?.replaceWith(newTitle)
  studioChanges()
  await vi.advanceTimersByTimeAsync(4 * passEveryMs)

  expect(startsInset(newTitle.nextElementSibling)).toBe(true)
})
