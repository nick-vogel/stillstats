import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
import type { ThumbnailToolEvent } from '@creator-analytics/thumbnail-preview'
import type { OpenPanel } from '@openpanel/web'
import { addressFreeOpenPanel } from './openpanel.ts'

/**
 * The OpenPanel client, built from the client ID the API answers at load, so one build serves
 * staging's project and production's. The API URL stays in the build, as both share the host and
 * the content security policy names it. Without an API URL the SDK sends to openpanel.dev's
 * cloud, a third party ADR 0007 forbids, so no client is built at all, and none is built when the
 * settings cannot be read. The site sends page views, `sign_in_clicked`, `site_nav_clicked` from
 * the header's navigation on every page (creator-analytics#888), `upgrade_link_clicked` from the
 * homepage Pro card's "Subscribe" (creator-analytics#907) and, from the tool page, the thumbnail
 * preview tool's events. A click on a tool page's sign-in button carries that page's
 * `source`; the homepage's carries none. The page's entries share this module, so a page builds
 * one client. No event carries the page's address: its path is the page's own, from its canonical
 * link, and none at all on the not-found page, which answers at any address (`addressFreeOpenPanel`).
 */
async function startAnalytics(): Promise<OpenPanel | undefined> {
  const apiUrl: string | undefined = import.meta.env.VITE_OPENPANEL_API_URL
  if (!apiUrl) return undefined
  try {
    const response = await fetch('/api/client-settings')
    if (!response.ok) return undefined
    const { openPanelClientId: clientId } = (await response.json()) as ClientSettingsAnswer
    return clientId
      ? addressFreeOpenPanel({ clientId, apiUrl, trackScreenViews: true }, pagePathOf)
      : undefined
  } catch {
    return undefined
  }
}

/**
 * The page's path, from the canonical link the build writes on every page but the not-found page,
 * so an address someone typed or a query never reaches an event. Null on the not-found page, and
 * for a canonical link that is no absolute address: the link's written value is read, not its
 * `href`, which resolves an empty or relative value against the page's own address.
 */
function pagePathOf(): string | null {
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href')
  if (!canonical) return null
  try {
    return new URL(canonical).pathname
  } catch {
    return null
  }
}

export const panel = startAnalytics()

/** Hands a tool event to the client as it comes, once the client settings land. */
export function sendToolEvent(event: ThumbnailToolEvent): void {
  void panel.then((client) => client?.track(event.name, event.properties))
}
