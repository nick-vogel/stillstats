import type { ClientSettingsAnswer } from '@creator-analytics/api-types'

/**
 * Reads the client settings once, at load. A failed read is null: the web app then runs with no
 * OpenPanel client, no environment or release on its errors, and no version line.
 */
export async function readClientSettings(): Promise<ClientSettingsAnswer | null> {
  try {
    const response = await fetch('/api/client-settings')
    return response.ok ? ((await response.json()) as ClientSettingsAnswer) : null
  } catch {
    return null
  }
}

/**
 * The one way the web app reads a feature flag: its value in the client settings. The server owns
 * every value, so a flag the settings do not carry, or settings that were not read, read off.
 */
export function flagOf(settings: ClientSettingsAnswer | null, name: string): boolean {
  return settings?.flags?.[name] === true
}
