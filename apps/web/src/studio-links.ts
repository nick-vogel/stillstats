import type { ViewPreference } from '@creator-analytics/api-types'
import type { ProductEvent } from './landing.ts'

/**
 * The link out of Stillstats to YouTube's upload screen (stillstats#100), and what the two links to
 * YouTube share. The other, to a video's edit page, is in `studio-edit-link.ts`. Only these two
 * modules write either address. Google documents neither; the maintainer opened both by hand on
 * 2026-12-01 and each reached the right Studio screen. Stillstats uploads nothing and edits nothing:
 * each link opens YouTube in a new tab, and asks for no new scope.
 */

/** YouTube's upload screen, which opens Studio's upload dialog. */
const studioUploadUrl = 'https://www.youtube.com/upload'

// Approved word for word in stillstats#99/#100. Change them only with Nick.
export const getMoreViewsText = 'Get more views'
const getMoreViewsLabel = 'Get more views. Upload a video in YouTube Studio. Opens in a new tab.'
// Nick's words of 2026-12-29 for stillstats#531. Change them only with Nick.
export const getMoreViewsHelp =
  "This leaves Stillstats and opens YouTube's upload screen in a new tab. The best way to get more views is to upload more."

/** Which YouTube screen a link opens. */
export type StudioLinkTarget = 'upload' | 'edit'

/**
 * Where the link was opened: the header's Menu counts as the sidebar, and the channel summary's
 * short card under its main cards is `summary_card` (stillstats#123).
 */
export type StudioLinkPlace = 'sidebar' | 'summary_card' | 'detail'

/** The event either link sends, with the user's view, and no channel, user or video id. */
export function studioLinkOpenedEvent(
  target: StudioLinkTarget,
  place: StudioLinkPlace,
  view: ViewPreference,
): ProductEvent {
  return { name: 'studio_link_opened', target, place, view }
}

export interface StudioLink {
  text: string
  href: string
  /** The accessible name, which says the link opens a new tab. */
  label: string
  /** The event a click sends. */
  event: ProductEvent
}

/**
 * "Get more views", from the sidebar (the header's Menu included) or the channel summary's short
 * card, its event with the user's view.
 */
export function uploadLinkOf(place: 'sidebar' | 'summary_card', view: ViewPreference): StudioLink {
  return {
    text: getMoreViewsText,
    href: studioUploadUrl,
    label: getMoreViewsLabel,
    event: studioLinkOpenedEvent('upload', place, view),
  }
}
