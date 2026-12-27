// @vitest-environment happy-dom
// Limits: these tests read a test flag, with the client settings read from the fake API as main.tsx
// reads them, so their cases do not depend on which features sit behind the
// registry's flags. The API's own tests hold the values the real answer carries.
import { afterEach, describe, expect, test, vi } from 'vitest'
import { flagOf, readClientSettings } from './client-settings.ts'
import { installFakeApi } from './fake-api.ts'

/** Reads the client settings from the API, then the test flag, which the registry does not hold. */
async function readNewChartFlag(): Promise<boolean> {
  const settings = await readClientSettings()
  return flagOf<'release_new_chart'>(settings, 'release_new_chart')
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('a flag', () => {
  test('reads on with its value on in the client settings', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { release_new_chart: true } }

    expect(await readNewChartFlag()).toBe(true)
  })

  test('reads off with its value off in the client settings', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { release_new_chart: false } }

    expect(await readNewChartFlag()).toBe(false)
  })

  test('reads off when the client settings do not carry it', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { ops_slow_query: true } }

    expect(await readNewChartFlag()).toBe(false)
  })

  // An API from before the flags answers no flags field at all.
  test('reads off when the client settings carry no flags', async () => {
    const api = installFakeApi()
    const { flags: _, ...withoutFlags } = api.clientSettings
    api.clientSettings = withoutFlags as typeof api.clientSettings

    expect(await readNewChartFlag()).toBe(false)
  })

  test('reads off when the client settings are unread', async () => {
    const api = installFakeApi()
    api.failNext('GET /api/client-settings')

    expect(await readNewChartFlag()).toBe(false)
  })

  test('reads only a name the registry holds: any other name is a type error', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { release_misspelt: true } }
    const settings = await readClientSettings()

    // @ts-expect-error: no flag of this name is in the registry
    expect(flagOf(settings, 'release_misspelt')).toBe(true)
  })
})
