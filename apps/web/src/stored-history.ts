import type { ChannelHistory, RangeBounds, WindowChoice } from '@creator-analytics/api-types'
import { prefillOf } from './custom-range.ts'

/** The first and the newest day a channel's stored history holds. */
type HistoryEnds = Pick<ChannelHistory, 'firstDay' | 'newestDay'>

// Each channel's history as its last answer on this page load told it, by the channel's id, null for
// an answer with none: its ends depend on neither the window nor the format, so one per channel is
// enough.
const knownHistory = new Map<string, HistoryEnds | null>()

/** Remembers the history an answer of `channelId` carried, or that it carried none. */
export function rememberHistoryOf(channelId: string, history: HistoryEnds | undefined): void {
  knownHistory.set(channelId, history ?? null)
}

/**
 * Whether the page expects an answer of `channelId` to carry the channel's stored history: as its
 * last answer on this page load said, else as its entitlements say (`readable`,
 * `historyReadableOf`), or null while the page knows neither.
 */
export function historyKnownFor(
  channelId: string | null,
  readable: boolean | null,
): boolean | null {
  const known = channelId === null ? undefined : knownHistory.get(channelId)
  return known === undefined ? readable : known !== null
}

/**
 * Whether the page expects a day of the window on view to carry the stored history before its
 * answer lands, so the summary's placeholder holds the places of the impressions and CTR charts: not
 * where the channel has none (`historyKnownFor`), nor where the window ends before the history's
 * first day or starts after its newest one (stillstats#623). The window's days are those the
 * channel's `bounds` give it (`prefillOf`). What the page does not know yet, it expects.
 */
export function historyExpectedIn(
  choice: WindowChoice,
  channelId: string | null,
  readable: boolean | null,
  bounds: RangeBounds | null,
): boolean {
  if (historyKnownFor(channelId, readable) === false) return false
  const known = channelId === null ? undefined : knownHistory.get(channelId)
  const { from, to } = prefillOf(choice, bounds)
  if (!known || from === '') return true
  return from <= known.newestDay && to >= known.firstDay
}
