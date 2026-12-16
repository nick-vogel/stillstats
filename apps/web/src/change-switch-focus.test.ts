// @vitest-environment happy-dom
// stillstats#520: with release_date_range_picker on, the Change switch shows the earlier range's
// dates under its name once the channel's bounds are known. The dates come and go as the bounds
// arrive, or reset when the creator picks another channel, and a keyboard or screen reader user
// on the switch has to stay on it: the same input, still focused.
import type { RangeBounds } from '@creator-analytics/api-types'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { ChangeSwitch } from './ChangeSwitch.tsx'
import { PreferencesContext, type SavedPreferences } from './preferences.ts'
import { defaultRoute } from './route.ts'

const bounds: RangeBounds = { creationDay: '2022-05-03', lastProcessedDay: '2026-12-12' }

const preferences: SavedPreferences = {
  saved: {},
  save: () => {},
  settled: () => Promise.resolve(),
}

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
})

async function show(channelBounds: RangeBounds | null): Promise<void> {
  await act(async () => {
    root.render(
      createElement(
        PreferencesContext.Provider,
        { value: preferences },
        createElement(ChangeSwitch, {
          route: defaultRoute,
          bounds: channelBounds,
          dateRangePicker: true,
        }),
      ),
    )
  })
}

function changeSwitch(): HTMLInputElement {
  const input = host.querySelector<HTMLInputElement>('input[role="switch"]')
  if (!input) throw new Error('No change switch')
  return input
}

describe('the change switch, with the date range picker on', () => {
  test('keeps its focus when the bounds arrive and the earlier dates appear under it', async () => {
    await show(null)
    const focused = changeSwitch()
    focused.focus()

    await show(bounds)

    expect(changeSwitch().getAttribute('aria-describedby')).not.toBeNull()
    expect(changeSwitch()).toBe(focused)
    expect(document.activeElement).toBe(focused)
  })

  test('keeps its focus when another channel clears the bounds and the earlier dates go', async () => {
    await show(bounds)
    const focused = changeSwitch()
    focused.focus()

    await show(null)

    expect(changeSwitch().getAttribute('aria-describedby')).toBeNull()
    expect(changeSwitch()).toBe(focused)
    expect(document.activeElement).toBe(focused)
  })
})
