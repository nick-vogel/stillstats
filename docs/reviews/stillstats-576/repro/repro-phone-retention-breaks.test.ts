// @vitest-environment happy-dom
// Limits: renders App in happy-dom against the fake API and fake YouTube player to reproduce
// Breaks 2, 3, 4, and 5 of docs/reviews/stillstats-576/pre-pr-review-1.md.
//
// Run from repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-576/repro/vitest.config.ts --root .

import type { StoredRetentionCurve, VideoRow } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { track } from '../../../../apps/web/src/analytics.ts'
import { chartLabelOf } from '../../../../apps/web/src/chart-slider.ts'
import {
  type FakeApi,
  fakeChannel,
  fakeVideo,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'
import { livePlayers, resetFakePlayers } from '../../../../apps/web/src/fake-youtube-player.ts'
import { relativeName } from '../../../../apps/web/src/retention.ts'
import { playerMoveText } from '../../../../apps/web/src/video-player.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))
vi.mock(
  '../../../../apps/web/src/youtube-player.ts',
  () => import('../../../../apps/web/src/fake-youtube-player.ts'),
)

let rendered: RenderedApp | null = null

async function render(address: string): Promise<RenderedApp> {
  rendered = await renderApp(address)
  return rendered
}

function setViewport(width: number): void {
  ;(
    window as unknown as {
      happyDOM: { setViewport(size: { width: number; height: number }): void }
    }
  ).happyDOM.setViewport({ width, height: 812 })
}

function apiWithFlag(on: boolean): FakeApi {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_retention: on },
  }
  return api
}

async function click(element: Element | null | undefined): Promise<void> {
  if (!(element instanceof HTMLElement)) throw new Error('Nothing to click')
  await act(async () => element.click())
  await settle()
}

function storedCurveOf(video: VideoRow): StoredRetentionCurve {
  return {
    video: {
      id: video.id,
      title: video.title,
      durationSeconds: video.durationSeconds,
      publishedAt: video.publishedAt,
    },
    readAt: '2026-11-18T12:00:00.000Z',
    points: [
      { elapsedVideoTimeRatio: 0.01, audienceWatchRatio: 1 },
      { elapsedVideoTimeRatio: 1, audienceWatchRatio: 0.4 },
    ],
  }
}

const moveCurve = [
  { elapsedVideoTimeRatio: 0.05, audienceWatchRatio: 1, relativeRetentionPerformance: 0.5 },
  { elapsedVideoTimeRatio: 0.11, audienceWatchRatio: 0.8, relativeRetentionPerformance: 0.6 },
  { elapsedVideoTimeRatio: 1, audienceWatchRatio: 0.4, relativeRetentionPerformance: 0.5 },
]

async function videoScreen() {
  const api = apiWithFlag(true)
  api.videos = [fakeVideo]
  api.retention = moveCurve
  const { container } = await render(`videos/${fakeVideo.id}`)
  const [player] = livePlayers()
  if (player) {
    await act(async () => {
      player.ready()
      player.changeState(5)
    })
  }
  vi.mocked(track).mockClear()
  return { container }
}

function watchingPlot(container: HTMLElement): HTMLElement {
  const plot = container.querySelector<HTMLElement>(
    `[role="slider"][aria-label="${chartLabelOf('Audience retention', playerMoveText.moveSentence)}"]`,
  )
  if (!plot) throw new Error('No audience retention plot')
  return plot
}

function relativePlot(container: HTMLElement): HTMLElement {
  const plot = container.querySelector<HTMLElement>(
    `[role="slider"][aria-label^="${relativeName}."]`,
  )
  if (!plot) throw new Error('No relative retention plot')
  return plot
}

async function keyOn(plot: HTMLElement, key: string): Promise<void> {
  await act(async () => plot.focus())
  await act(async () => {
    plot.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  })
  await settle()
}

function goTo(container: HTMLElement): HTMLButtonElement | null {
  return container.querySelector<HTMLButtonElement>('.retention-point button')
}

beforeEach(() => {
  resetFakePlayers()
  vi.mocked(track).mockClear()
  setViewport(375)
})

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport(1024)
})

describe('stillstats#576 adversarial repros (LOW breaks)', () => {
  test('Break 2: Go to clears plot live region via shared group and clears its own region on same-index plot actions', async () => {
    const { container } = await videoScreen()
    const plot = watchingPlot(container)
    const plotLive = () =>
      plot.parentElement?.querySelector('p.visually-hidden[aria-live="polite"] > span') ?? null
    const rowLive = () =>
      container.querySelector('.retention-point p.visually-hidden[aria-live="polite"] > span') ??
      null

    await keyOn(plot, 'End')
    const beforeNode = plotLive()
    await act(async () => goTo(container)?.click())

    expect(plotLive()?.textContent ?? '').toBe('')
    await keyOn(plot, 'End')
    expect(plotLive()).not.toBe(beforeNode)
    await keyOn(plot, 'Enter')
    expect(rowLive()?.textContent ?? '').toBe('')
  })

  test('Break 3: touch pointerdown followed by MouseEvent click (no pointerType, detail 1) sends input touch', async () => {
    const { container } = await videoScreen()
    await keyOn(watchingPlot(container), 'End')
    const button = goTo(container)
    if (!button) throw new Error('No Go to button')

    await act(async () => {
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))
      button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    })

    const seekEvents = vi
      .mocked(track)
      .mock.calls.map(([event]) => event)
      .filter(({ name }) => name === 'video_player_seeked')
    expect(seekEvents).toEqual([{ name: 'video_player_seeked', plot: 'absolute', input: 'touch' }])
  })

  test('Break 4: selecting a point on Relative retention and pressing Go to reports plot relative', async () => {
    const { container } = await videoScreen()
    await keyOn(relativePlot(container), 'End')
    await act(async () => {
      goTo(container)?.dispatchEvent(new PointerEvent('click', { bubbles: true, detail: 0 }))
    })

    const seekEvents = vi
      .mocked(track)
      .mock.calls.map(([event]) => event)
      .filter(({ name }) => name === 'video_player_seeked')
    expect(seekEvents).toEqual([
      { name: 'video_player_seeked', plot: 'relative', input: 'keyboard' },
    ])
  })

  test('Break 5: removing and immediately re-picking a video before the read lands shows picks in route.curves order', async () => {
    const api = apiWithFlag(true)
    api.videos = Array.from({ length: 3 }, (_, index) => ({
      ...fakeVideo,
      id: `video-${index + 1}`,
      title: `Video ${index + 1}`,
    }))
    api.retentionCurves = api.videos.map(storedCurveOf)
    const shown = await render('retention?window=lifetime&curves=video-1,video-2')
    const removeRead = api.hold(`GET /api/channels/${fakeChannel.id}/retention-curves`)

    const removeVideo1 = [
      ...shown.container.querySelectorAll<HTMLButtonElement>('.comparison-chart-section button'),
    ].find((button) => button.textContent === 'Remove Video 1')
    await click(removeVideo1)

    const readdRead = api.hold(`GET /api/channels/${fakeChannel.id}/retention-curves`)
    const video1Box = [
      ...shown.container.querySelectorAll<HTMLElement>('.comparison-videos [role="checkbox"]'),
    ].find(
      (box) =>
        (box as HTMLButtonElement).labels?.[0]?.querySelector('.comparison-video-title')
          ?.textContent === 'Video 1',
    )
    await click(video1Box)

    expect(shown.address()).toBe('retention?window=lifetime&curves=video-2,video-1')
    const inFlightNames = [
      ...shown.container.querySelectorAll<HTMLButtonElement>('.comparison-chart-section button'),
    ].map((button) => button.textContent ?? '')
    expect(inFlightNames).toEqual(['Remove Video 2', 'Remove Video 1'])

    await act(async () => {
      removeRead.release()
      readdRead.release()
    })
    await settle()
  })
})
