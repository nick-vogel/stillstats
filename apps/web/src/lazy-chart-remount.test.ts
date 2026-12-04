// @vitest-environment happy-dom
// stillstats#209: a lazy chart that mounted while its chunk loaded must stay the same chart on the
// renders after the chunk lands. Swapping it for the loaded module's component changes its element
// type, so React mounts a new chart and drops what the creator had selected on the old one: the
// first pointer or key on the launch chart selected nothing. The browser walk's launch chart states
// check the same in Chrome with the real chunk.
import { CSPProvider } from '@base-ui/react/csp-provider'
import type { ListedChannel, VideoListAnswer } from '@creator-analytics/api-types'
import { act, createElement, use, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ChannelSummaryFigures } from './ChannelSummaryFigures.tsx'
import { CanUpgradeContext } from './can-upgrade.ts'
import { PreferencesContext } from './preferences.ts'
import { defaultRoute, type Route } from './route.ts'

const chunk = vi.hoisted(() => {
  let pending = true
  let release!: () => void
  const blocker = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    mounts: 0,
    isPending: () => pending,
    promise: () => blocker,
    release() {
      pending = false
      release()
    },
  }
})

vi.mock('./LaunchChart.tsx', () => ({
  LaunchChart: ({ markedVideoId }: { markedVideoId: string | null }) => {
    if (chunk.isPending()) use(chunk.promise())
    useEffect(() => {
      chunk.mounts += 1
    }, [])
    return createElement('div', { 'data-testid': 'launch-chart' }, markedVideoId ?? 'none')
  },
}))

const channel: ListedChannel = {
  id: 'c-1',
  youtubeChannelId: 'UC-1',
  title: 'Launch Channel',
  handle: '@launch',
  revenueConsentedAt: null,
}

const route: Route = { ...defaultRoute, window: 'first28' }
// The mocked chart reads none of the answer, so only what the place checks is filled.
const answer = {
  window: 'first28',
  videos: [],
  lastProcessedDay: '2026-10-04',
} as unknown as VideoListAnswer

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  document.body.innerHTML = ''
})

afterEach(() => {
  chunk.release()
  document.body.innerHTML = ''
})

describe('the lazy launch chart after its chunk lands', () => {
  test('stays the one chart it mounted as through a later render, such as a mark', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    const render = (markedVideoId: string | null) =>
      root.render(
        createElement(
          CSPProvider,
          { disableStyleElements: true },
          createElement(
            CanUpgradeContext.Provider,
            { value: false },
            createElement(
              PreferencesContext.Provider,
              { value: { saved: {}, save: () => {}, settled: () => Promise.resolve() } },
              createElement(ChannelSummaryFigures, {
                channel,
                route,
                navigate: () => {},
                onGiveRevenueConsent: () => {},
                list: { kind: 'list', channelId: channel.id, answer },
                markedVideoId,
                markedBy: markedVideoId ? 'chart' : null,
                onMark: () => {},
              }),
            ),
          ),
        ),
      )

    await act(async () => render(null))
    expect(host.querySelector('[data-testid="launch-chart"]')).toBeNull()

    await act(async () => chunk.release())
    const shown = host.querySelector('[data-testid="launch-chart"]')
    expect(shown?.textContent).toBe('none')
    expect(chunk.mounts).toBe(1)

    await act(async () => render('v-1'))
    const marked = host.querySelector('[data-testid="launch-chart"]')
    expect(marked?.textContent).toBe('v-1')
    expect(marked).toBe(shown)
    expect(chunk.mounts).toBe(1)
    root.unmount()
  })
})
