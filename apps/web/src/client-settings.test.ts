// @vitest-environment happy-dom
// Limits: these tests render a test feature behind a test flag, with the client settings read from
// the fake API as main.tsx reads them, so their cases do not depend on which features sit behind the
// registry's flags. The API's own tests hold the values the real answer carries.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, onTestFinished, test, vi } from 'vitest'
import { flagOf, readClientSettings } from './client-settings.ts'
import { installFakeApi } from './fake-api.ts'

/** A feature that shows only with its flag on. */
function Feature({ on }: { on: boolean }) {
  return on ? createElement('p', null, 'The new chart') : null
}

/** Reads the client settings from the API, then renders the feature behind `release_new_chart`. */
async function renderFeature(): Promise<HTMLElement> {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const settings = await readClientSettings()
  const container = document.createElement('div')
  const root = createRoot(container)
  await act(async () => {
    // The test flag is not in the registry, so the read names it as its type.
    root.render(
      createElement(Feature, { on: flagOf<'release_new_chart'>(settings, 'release_new_chart') }),
    )
  })
  onTestFinished(() => act(() => root.unmount()))
  return container
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('a feature behind a flag', () => {
  test('shows with its flag on in the client settings', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { release_new_chart: true } }

    expect((await renderFeature()).textContent).toBe('The new chart')
  })

  test('hides with its flag off in the client settings', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { release_new_chart: false } }

    expect((await renderFeature()).textContent).toBe('')
  })

  test('hides when the client settings do not carry its flag', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { ops_slow_query: true } }

    expect((await renderFeature()).textContent).toBe('')
  })

  // An API from before the flags answers no flags field at all.
  test('hides when the client settings carry no flags', async () => {
    const api = installFakeApi()
    const { flags: _, ...withoutFlags } = api.clientSettings
    api.clientSettings = withoutFlags as typeof api.clientSettings

    expect((await renderFeature()).textContent).toBe('')
  })

  test('hides when the client settings are unread', async () => {
    const api = installFakeApi()
    api.failNext('GET /api/client-settings')

    expect((await renderFeature()).textContent).toBe('')
  })

  test('reads a flag the registry holds by its name alone', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { release_summary_rhythm: true } }
    const settings = await readClientSettings()

    expect(flagOf(settings, 'release_summary_rhythm')).toBe(true)
  })

  test('reads release_chart_toggles by its name alone, as the fake API carries it', async () => {
    const api = installFakeApi()
    expect(typeof api.clientSettings.flags.release_chart_toggles).toBe('boolean')

    api.clientSettings = { ...api.clientSettings, flags: { release_chart_toggles: true } }
    const settings = await readClientSettings()

    expect(flagOf(settings, 'release_chart_toggles')).toBe(true)
  })

  test('reads release_date_range_picker by its name alone, as the fake API carries it', async () => {
    const api = installFakeApi()
    expect(typeof api.clientSettings.flags.release_date_range_picker).toBe('boolean')

    api.clientSettings = { ...api.clientSettings, flags: { release_date_range_picker: true } }
    const settings = await readClientSettings()

    expect(flagOf(settings, 'release_date_range_picker')).toBe(true)
  })

  test('reads only a name the registry holds: any other name is a type error', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { release_misspelt: true } }
    const settings = await readClientSettings()

    // @ts-expect-error: no flag of this name is in the registry
    expect(flagOf(settings, 'release_misspelt')).toBe(true)
  })
})
