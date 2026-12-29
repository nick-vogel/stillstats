import { OpenPanel, type OpenPanelOptions, type TrackHandlerPayload } from '@openpanel/web'

/**
 * OpenPanel's web client with the page's address taken out of every event it sends
 * (stillstats#223), for the web app and the site alike. The SDK adds the address itself: since
 * @openpanel/web 1.4.4 `track()` sends `__path` as the last screen view's address or, with none,
 * `window.location.href`, a screen view sends the address it tracks, and OpenPanel's server parses
 * a path's query into `__query`. Every event also carries `document.referrer` as `__referrer`,
 * which on a same-origin visit is the previous page's whole address. The web app's address holds a
 * channel ID (`?channel=`) and a video ID (`/app/videos/<id>`), so the client rewrites each payload
 * in `send`, which every event passes through, a queued one included: `__path` becomes `pathOf()`,
 * the page's route template, or goes when that answers null; `__query` goes; and `__referrer`
 * keeps the referring page's origin only. Every other property, the event's own included, is sent
 * as it was. A test in each app sends an event from an address with both IDs and reads the real
 * request, so an SDK upgrade that adds the address another way fails it.
 */
export function addressFreeOpenPanel(
  options: OpenPanelOptions,
  pathOf: () => string | null,
): OpenPanel {
  // A subclass made here, so `pathOf` is in scope before the SDK's constructor could send.
  class AddressFreeOpenPanel extends OpenPanel {
    override send(event: TrackHandlerPayload) {
      return super.send(withoutAddress(event, pathOf))
    }
  }
  return new AddressFreeOpenPanel(options)
}

function withoutAddress(
  event: TrackHandlerPayload,
  pathOf: () => string | null,
): TrackHandlerPayload {
  const { properties } = event.payload as { properties?: Record<string, unknown> }
  if (!properties) return event
  const { __path: path, __query: _query, __referrer: referrer, ...kept } = properties
  const routePath = path === undefined ? null : pathOf()
  return {
    ...event,
    payload: {
      ...event.payload,
      properties: {
        ...kept,
        ...(routePath === null ? {} : { __path: routePath }),
        ...(referrer === undefined ? {} : { __referrer: originOf(referrer) }),
      },
    },
  } as TrackHandlerPayload
}

/** A referrer's origin, or nothing for no referrer or one that is no address. */
function originOf(referrer: unknown): string {
  if (typeof referrer !== 'string' || !referrer) return ''
  try {
    const { origin } = new URL(referrer)
    return origin === 'null' ? '' : origin
  } catch {
    return ''
  }
}
