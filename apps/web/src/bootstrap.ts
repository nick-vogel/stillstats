import type { AppBootstrap, ClientSettingsAnswer } from '@creator-analytics/api-types'

function readEmbeddedJson<T>(name: string, remove = false): T | null {
  if (typeof document === 'undefined') return null
  const element = document.querySelector(`meta[name="${name}"]`)
  const content = element?.getAttribute('content')
  if (!content) return null
  if (remove) element?.remove()
  try {
    return JSON.parse(content) as T
  } catch {
    return null
  }
}

/**
 * Reads the client settings embedded into `/app/*` HTML by the server, or null when absent (such as
 * in `vite dev`, unit tests, or the marketing site).
 */
export function readEmbeddedClientSettings(): ClientSettingsAnswer | null {
  return readEmbeddedJson<ClientSettingsAnswer>('stillstats-client-settings')
}

/**
 * Reads and consumes the initial session/channel/preferences bootstrap embedded into `/app/*` HTML,
 * or null when absent.
 */
export function readBootstrap(): AppBootstrap | null {
  return readEmbeddedJson<AppBootstrap>('stillstats-bootstrap', true)
}
