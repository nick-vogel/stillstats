import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
import { readEmbeddedClientSettings } from './bootstrap.ts'

/**
 * Reads the client settings once, at load: synchronously from the HTML tag the API embedded into
 * `/app/*`, or by fetching `/api/client-settings` when absent. A failed read is null: the web app
 * then runs with no OpenPanel client, no environment or release on its errors, and no version line.
 */
export async function readClientSettings(): Promise<ClientSettingsAnswer | null> {
  const embedded = readEmbeddedClientSettings()
  if (embedded) return embedded
  try {
    const response = await fetch('/api/client-settings')
    return response.ok ? ((await response.json()) as ClientSettingsAnswer) : null
  } catch {
    return null
  }
}
