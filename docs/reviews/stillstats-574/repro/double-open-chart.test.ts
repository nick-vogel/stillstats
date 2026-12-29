// @vitest-environment happy-dom
// Limits: happy-dom loads no chunk over a network, so a held mock of VideoSheets stands in for
// a slow phone connection, and tapUnlessModal stands in for Base UI's backdrop taking a tap.
import { afterEach, expect, test, vi } from 'vitest'
import { renderApp, settle } from '../../../../apps/web/src/fake-api.ts'
import {
  openDialogNames,
  phoneApi,
  required,
  setViewport,
  state,
  tapUnlessModal,
  videoListSection,
  waitForPhoneHeading,
} from './helpers.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))
// Once the heading shows, a module that loads only then, as VideoSheets does on a press, lands
// only when the test lets it, as on a slow phone network. Loaded with the heading, it is not held.
const chunk = vi.hoisted(() => {
  let land = () => {}
  const landed = new Promise<void>((resolve) => {
    land = resolve
  })
  return { land: () => land(), landed, armed: false }
})
vi.mock('../../../../apps/web/src/VideoSheets.tsx', async (original) => {
  if (chunk.armed) await chunk.landed
  return original()
})

afterEach(() => {
  state.rendered?.unmount()
  state.rendered = null
  setViewport({ width: 1024, height: 768 })
})

test('B2 a tap on Chart options while the Filters press is loading leaves one sheet open', async () => {
  setViewport({ width: 375, height: 812 })
  const api = phoneApi()
  api.summaryDays = Array.from({ length: 200 }, (_, index) => ({
    day: new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
    engagedViews: 600 + index,
    views: 700 + index,
    estimatedMinutesWatched: 300,
  }))
  api.days = api.summaryDays.slice(0, 2)
  state.rendered = await renderApp('?window=custom&from=2026-01-01&to=2026-07-19')
  await waitForPhoneHeading()
  const chartOptions = () =>
    [...document.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
      button.getAttribute('aria-label')?.startsWith('Chart options'),
    )
  await vi.waitFor(() => expect(chartOptions()).toBeDefined())
  chunk.armed = true
  await tapUnlessModal(required(videoListSection(), 'button[aria-label="Filters"]'))
  await tapUnlessModal(chartOptions())
  chunk.land()
  await vi.waitFor(async () => {
    await settle()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })
  await new Promise((resolve) => setTimeout(resolve, 50))
  await settle()
  expect(openDialogNames()).toHaveLength(1)
})
