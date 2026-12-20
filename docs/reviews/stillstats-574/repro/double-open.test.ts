// @vitest-environment happy-dom
// Limits: happy-dom loads no chunk over a network, so a held mock of VideoSheets stands in for
// a slow phone connection, and tapUnlessModal stands in for Base UI's backdrop taking a tap.
import { act } from 'react'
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

test('B1 a tap on Columns while the Filters press is loading opens one sheet, and closing it leaves focus in no hidden place', async () => {
  setViewport({ width: 375, height: 812 })
  phoneApi()
  state.rendered = await renderApp('?window=last28')
  await waitForPhoneHeading()
  chunk.armed = true
  const list = videoListSection()
  await tapUnlessModal(required(list, 'button[aria-label="Filters"]'))
  await tapUnlessModal(required(list, 'button[aria-label="Columns"]'))
  chunk.land()
  await vi.waitFor(async () => {
    await settle()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })
  await settle()
  const opened = openDialogNames()
  const top = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1)
  await act(async () => top?.querySelector<HTMLElement>('.options-sheet-done')?.click())
  await settle()
  await new Promise((resolve) => setTimeout(resolve, 100))
  await settle()
  const stillOpen = document.querySelector('[role="dialog"]')
  expect({
    opened,
    focusOutsideOpenSheet: stillOpen !== null && !stillOpen.contains(document.activeElement),
  }).toEqual({ opened: ['Filters'], focusOutsideOpenSheet: false })
})
