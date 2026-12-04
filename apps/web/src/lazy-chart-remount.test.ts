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
import { defaultRoute, type Navigate, type Route } from './route.ts'
import type { SummaryPlaceList } from './video-list.ts'

const chunk = vi.hoisted(() => {
  /** A lazy chunk held back until `release`, and how many charts of it have mounted. */
  function gateOf() {
    let pending = true
    let release = () => {}
    let blocker = Promise.resolve()
    const gate = {
      mounts: 0,
      isPending: () => pending,
      promise: () => blocker,
      reset() {
        pending = true
        gate.mounts = 0
        blocker = new Promise<void>((resolve) => {
          release = resolve
        })
      },
      release() {
        pending = false
        release()
      },
    }
    gate.reset()
    return gate
  }
  return gateOf()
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
// The mocked chart reads none of the list's answer, so only what the place checks is filled.
const answer = {
  window: 'first28',
  videos: [],
  lastProcessedDay: '2026-10-04',
} as unknown as VideoListAnswer

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  chunk.reset()
  document.body.innerHTML = ''
})

afterEach(() => {
  chunk.release()
  document.body.innerHTML = ''
})

/** Renders the summary's place into `host` with the list's answer, on a route and a mark. */
function summaryRendererOf(host: HTMLElement, list: SummaryPlaceList) {
  const root = createRoot(host)
  const navigate: Navigate = () => {}
  const render = (route: Route, markedVideoId: string | null) =>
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
              navigate,
              onGiveRevenueConsent: () => {},
              list,
              markedVideoId,
              markedBy: markedVideoId ? 'chart' : null,
              onMark: () => {},
            }),
          ),
        ),
      ),
    )
  return { root, render }
}

describe('the lazy launch chart after its chunk lands', () => {
  test('stays the one chart it mounted as through a later render, such as a mark', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const { root, render } = summaryRendererOf(host, {
      kind: 'list',
      channelId: channel.id,
      answer,
    })

    await act(async () => render(route, null))
    expect(host.querySelector('[data-testid="launch-chart"]')).toBeNull()

    await act(async () => chunk.release())
    const shown = host.querySelector('[data-testid="launch-chart"]')
    expect(shown?.textContent).toBe('none')
    expect(chunk.mounts).toBe(1)

    await act(async () => render(route, 'v-1'))
    const marked = host.querySelector('[data-testid="launch-chart"]')
    expect(marked?.textContent).toBe('v-1')
    expect(marked).toBe(shown)
    expect(chunk.mounts).toBe(1)
    root.unmount()
  })
})
