// @vitest-environment happy-dom
// Adversarial repro for stillstats#496, Issue 1, the web app's side. Red at d515888a, green once
// the Change switch stays in the controls bar. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-496/repro/vitest.config.ts --root .
// Limits: happy-dom renders App against the fake API (`fake-api.ts`), so this run shows whether
// the switch is in the controls bar and what it is named, never a real browser's layout.

import { afterEach, describe, expect, test, vi } from 'vitest'
import { installFakeApi, type RenderedApp, renderApp } from '../../../../apps/web/src/fake-api.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.restoreAllMocks()
  localStorage.clear()
})

function changeSwitchName(): string | null {
  return (
    rendered?.container
      .querySelector('.controls-bar input[role="switch"]')
      ?.closest('label')
      ?.textContent?.trim() ?? null
  )
}

describe('a channel created after the last processed day (stillstats#496, Issue 1)', () => {
  test.for([
    ['last28', 'Compare to the previous 28 days'],
    ['last12months', 'Compare to the previous day'],
    ['last24months', 'Compare to the previous day'],
  ] as const)(
    'on %s the controls bar holds the Change switch, named "%s"',
    async ([window, name]) => {
      const api = installFakeApi({})
      api.clientSettings = {
        ...api.clientSettings,
        flags: {
          ...api.clientSettings.flags,
          release_card_comparison: true,
          release_date_range_picker: true,
        },
      }
      api.lastProcessedDay = '2026-12-12'
      api.creationDay = '2026-12-14'

      rendered = await renderApp(`?window=${window}`)

      expect(changeSwitchName()).toBe(name)
    },
  )
})
