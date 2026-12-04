// @vitest-environment happy-dom
// Limits: renders App in happy-dom against the fake API (`fake-api.ts`), which applies no CSS, so a
// column the list marks narrow-only (`video-list-narrow-only`, hidden on a wide screen by app.css)
// is read here by its class, not by its look. Pre-PR review 3 of stillstats#122, finding 1. Copy it
// into apps/web/src/ to run it.
import type { Layout } from '@creator-analytics/api-types'
import { afterEach, expect, test, vi } from 'vitest'
import { installFakeApi, type RenderedApp, renderApp } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
})

const viewsAndWatchHours: Layout = {
  version: 1,
  cards: [
    { type: 'views', width: 6 },
    { type: 'watchTime', width: 6 },
  ],
  audience: true,
  retention: true,
}

const wideHeadingsOf = (container: HTMLElement) =>
  [...container.querySelectorAll('.video-list thead th')]
    .filter((each) => !each.classList.contains('video-list-narrow-only'))
    .map(({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, ''))

test('a layout of the views and watch hours cards, with the column switches never touched, shows a metric column on a wide screen', async () => {
  installFakeApi({ layout: viewsAndWatchHours })
  rendered = await renderApp()

  expect(wideHeadingsOf(rendered.container)).toEqual(
    expect.arrayContaining([expect.stringMatching(/^(Views|Watch hours)$/)]),
  )
})
