// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API, with every module already in
// memory, so none downloads a file. They show which render the screen is in, not the 300 ms React
// holds a lazy screen for in a browser, which it skips under `act`. The Chrome measurement for that
// is docs/reviews/stillstats-875/repro. What else happy-dom cannot show is at the top of
// `app-test-kit.ts`.

import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
import { act } from 'react'
import { expect, test, vi } from 'vitest'
import { linkNamed, render, setAppHooks } from './app-test-kit.ts'
import { fakeVideo, installFakeApi, mountFromBootstrap, settle } from './fake-api.ts'

const loads = vi.hoisted(() => ({ started: 0 }))

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
// Counts the loads the real helper starts.
vi.mock('./lazy-screen.tsx', async (importOriginal) => {
  const { lazyScreen } = await importOriginal<typeof import('./lazy-screen.tsx')>()
  const counted: typeof lazyScreen = (load) =>
    lazyScreen(() => {
      loads.started += 1
      return load()
    })
  return { lazyScreen: counted }
})

const clientSettings: ClientSettingsAnswer = {
  environment: 'production',
  version: '2026.12.1',
  commit: null,
  releasePath: null,
  openPanelClientId: null,
  flags: {},
}

setAppHooks()

/** Moves the app's timers on, and lets the screens' files that they ask for land. */
async function pass(ms: number): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms)
    await vi.dynamicImportSettled()
  })
  await settle()
}

// First in the file: a screen's file loads once a page, and the page here is the file's.
test("the video screen's and Audience's files load a second after a signed-in load, and never for a signed-out visitor", async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  installFakeApi()
  const signedOut = await mountFromBootstrap({ signedIn: false }, clientSettings)
  await pass(10_000)
  expect(loads.started).toBe(0)
  signedOut.unmount()

  await render()
  await pass(999)
  expect(loads.started).toBe(0)
  await pass(1)
  expect(loads.started).toBe(2)
})

const videoScreenIn = (container: HTMLElement) => container.querySelector('.video-detail')
const audienceScreenIn = (container: HTMLElement) =>
  [...container.querySelectorAll('h1')].find((h1) => h1.textContent === 'Audience') ?? null

test.each([
  { screen: 'a video', link: fakeVideo.title ?? '', shownIn: videoScreenIn },
  { screen: 'Audience', link: 'Audience', shownIn: audienceScreenIn },
])(
  '$screen is on the page in the same render as the click that opens it',
  async ({ link, shownIn }) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    installFakeApi()
    const { container } = await render()
    await pass(1_000)
    expect(shownIn(container)).toBeNull()

    // A synchronous act draws the click's own render, and nothing that waits on a promise.
    act(() => linkNamed(container, link).click())

    expect(shownIn(container)).not.toBeNull()
    // The reads the screen starts land before the hook takes the fake API away.
    await settle()
  },
)
