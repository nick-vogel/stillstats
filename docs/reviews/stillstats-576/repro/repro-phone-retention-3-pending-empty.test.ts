// @vitest-environment happy-dom
// Repro for stillstats#576 adversarial pass 3, break 2:
// On a phone (< 40rem, release_phone_retention on), while a newly picked video's curves read is
// pending and no already-loaded pick remains, EmptyChart displays "Pick a video below to see its
// retention curve here." immediately above "1 of 5 picked".
import type { StoredRetentionCurve, VideoRow } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  type FakeApi,
  fakeChannel,
  fakeVideo,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'
import { comparisonText } from '../../../../apps/web/src/retention-comparison.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

function setViewport(width: number): void {
  ;(
    window as unknown as {
      happyDOM: { setViewport(size: { width: number; height: number }): void }
    }
  ).happyDOM.setViewport({ width, height: 812 })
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

function comparedApi(): FakeApi {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_retention: true },
  }
  api.videos = Array.from({ length: 3 }, (_, index) => ({
    ...fakeVideo,
    id: `video-${index + 1}`,
    title: `Video ${index + 1}`,
  }))
  api.retentionCurves = api.videos.map(storedCurveOf)
  return api
}

async function click(element: Element | null | undefined): Promise<void> {
  if (!(element instanceof HTMLElement)) throw new Error('Nothing to click')
  await act(async () => element.click())
  await settle()
}

function pickBoxOf(container: HTMLElement, title: string): HTMLElement {
  const box = [
    ...container.querySelectorAll<HTMLElement>('.comparison-videos [role="checkbox"]'),
  ].find(
    (each) =>
      (each as HTMLButtonElement).labels?.[0]?.querySelector('.comparison-video-title')
        ?.textContent === title,
  )
  if (!box) throw new Error(`No pick box for ${title}`)
  return box
}

function removeButtonOf(container: HTMLElement, title: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('.comparison-pick-remove')].find(
    (each) => each.textContent === `Remove ${title}`,
  )
  if (!button) throw new Error(`No Remove button for ${title}`)
  return button
}

beforeEach(() => setViewport(375))
afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport(1024)
})

describe('stillstats#576 pass 3 repro: pending pick must not show empty-pick prompt above 1 of 5 picked', () => {
  test('picking a replacement video and removing the prior pick before the read lands does not show the empty-pick prompt', async () => {
    const api = comparedApi()
    rendered = await renderApp('retention?window=lifetime&curves=video-1')
    const firstRead = api.hold(`GET /api/channels/${fakeChannel.id}/retention-curves`)
    await click(pickBoxOf(rendered.container, 'Video 2'))
    const secondRead = api.hold(`GET /api/channels/${fakeChannel.id}/retention-curves`)
    await click(removeButtonOf(rendered.container, 'Video 1'))

    expect(rendered.container.querySelector('.comparison-picked')?.textContent).toBe(
      '1 of 5 picked',
    )
    expect(rendered.container.querySelector('.comparison-chart-empty')?.textContent).not.toBe(
      comparisonText.empty,
    )

    await act(async () => {
      firstRead.release()
      secondRead.release()
    })
    await settle()
  })

  test('picking a first video from zero picks while its read is held does not show the empty-pick prompt', async () => {
    const api = comparedApi()
    rendered = await renderApp('retention?window=lifetime')
    const read = api.hold(`GET /api/channels/${fakeChannel.id}/retention-curves`)
    await click(pickBoxOf(rendered.container, 'Video 1'))

    expect(rendered.container.querySelector('.comparison-picked')?.textContent).toBe(
      '1 of 5 picked',
    )
    expect(rendered.container.querySelector('.comparison-chart-empty')?.textContent).not.toBe(
      comparisonText.empty,
    )

    await act(async () => read.release())
    await settle()
  })
})
