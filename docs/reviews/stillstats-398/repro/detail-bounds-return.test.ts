// @vitest-environment happy-dom
// Repro for stillstats#398 Finding 1:
// Cold-opening a video's detail screen and navigating to "Back to videos" or "Sponsor report" ->
// "Back to video" drops bounds because VideoDetail stores landed bounds only in component-local
// useChannelBounds and never calls App's takeListBounds.
//
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-398/repro/vitest.config.ts --root . docs/reviews/stillstats-398/repro/detail-bounds-return.test.ts

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

const line = 'Data through October 4, 2026'
const buttonName = 'About the processed data'

function apiWithRhythm() {
  const api = installFakeApi()
  api.clientSettings = { ...api.clientSettings, flags: { release_summary_rhythm: true } }
  return api
}

function barHoldsLine(): boolean {
  const bar = document.querySelector<HTMLElement>('.controls-bar')
  if (!bar) throw new Error('No .controls-bar')
  const text = bar.textContent?.includes(line) ?? false
  const button = bar.querySelector(`button[aria-label="${buttonName}"]`) !== null
  if (text !== button) throw new Error(`Mismatch: text=${text}, button=${button}`)
  return text
}

describe('VideoDetail cold-open loses channel bounds on return navigations (stillstats#398)', () => {
  test('cold-open video detail -> Back to videos keeps the processed line while channel reads are held', async () => {
    const api = apiWithRhythm()
    rendered = await renderApp('videos/video-1?window=last28')
    expect(barHoldsLine()).toBe(true)

    const reads = ['summary', 'summary', 'videos', 'videos'].map((path) =>
      api.hold(`GET /api/channels/c-1/${path}`),
    )

    const backLink = [...document.querySelectorAll('a')].find((a) =>
      a.textContent?.includes('Back to videos'),
    )
    if (!backLink) throw new Error('No "Back to videos" link')
    await act(async () => backLink.click())
    await settle()

    const held = barHoldsLine()

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

    expect(barHoldsLine()).toBe(true)
    expect(held).toBe(true)
  })

  test('cold-open video detail -> Sponsor report -> Back to video keeps the processed line while detail read is held', async () => {
    const api = apiWithRhythm()
    rendered = await renderApp('videos/video-1?window=last28')
    expect(barHoldsLine()).toBe(true)

    const sponsorLink = [...document.querySelectorAll('a')].find((a) =>
      a.textContent?.includes('Sponsor report'),
    )
    if (!sponsorLink) throw new Error('No "Sponsor report" link')
    await act(async () => sponsorLink.click())
    await settle()

    const reads = [
      api.hold('GET /api/channels/c-1/videos/video-1'),
      api.hold('GET /api/channels/c-1/videos/video-1'),
    ]

    const backToVideo = [...document.querySelectorAll('a')].find((a) =>
      a.textContent?.includes('Back to video'),
    )
    if (!backToVideo) throw new Error('No "Back to video" link')
    await act(async () => backToVideo.click())
    await settle()

    const held = barHoldsLine()

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

    expect(barHoldsLine()).toBe(true)
    expect(held).toBe(true)
  })
})
