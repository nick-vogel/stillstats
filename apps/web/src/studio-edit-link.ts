import type { ViewPreference } from '@creator-analytics/api-types'
import { type StudioLink, studioLinkOpenedEvent } from './studio-links.ts'

// The link to a video's edit page in Studio (stillstats#100), as `studio-links.ts` describes. Only
// the video detail screen shows it, so it is apart from that module, which the app's first load
// holds, and loads with the screen.

/** A video's edit page in Studio, where tools such as Mid-Roll Manager work. */
export function studioEditUrlOf(videoId: string): string {
  return `https://studio.youtube.com/video/${encodeURIComponent(videoId)}/edit`
}

// Approved word for word in stillstats#99/#100. Change them only with Nick.
export const editInStudioText = 'Edit in YouTube Studio'
export const editInStudioLabel = 'Edit in YouTube Studio. Opens in a new tab.'

/** "Edit in YouTube Studio", in the video detail screen's head, its event with the user's view. */
export function editLinkOf(videoId: string, view: ViewPreference): StudioLink {
  return {
    text: editInStudioText,
    href: studioEditUrlOf(videoId),
    label: editInStudioLabel,
    event: studioLinkOpenedEvent('edit', 'detail', view),
  }
}
