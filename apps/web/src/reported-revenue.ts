import type { ListedChannel } from '@creator-analytics/api-types'
import { type Card, revenueCardOf } from './cards.ts'

// The sentence each channel's revenue card landed with in place of a number on this page load, by the
// channel's id, or null once it landed with one. A channel that reported some revenue keeps the
// null, as a window or a format with none does not say the next has none.
const landedMessages = new Map<string, Card | null>()

/**
 * Remembers the revenue card a summary of `channelId` landed with: its sentence, or a number. Not
 * its **Change** line, which follows the change switch as it is when the place shows, not as it was
 * when the card landed (stillstats#817).
 */
export function rememberRevenueOf(channelId: string, card: Card): void {
  if (landedMessages.get(channelId) === null) return
  const { change: _change, ...sentence } = card
  landedMessages.set(channelId, card.message ? sentence : null)
}

/**
 * The sentence the page expects the channel's revenue card to show in place of a number, before the
 * answer lands (stillstats#309), or null where it expects a number: without the channel's revenue
 * consent, that revenue needs it; with it, the one its summaries on this page load landed with, as
 * for a channel outside the YouTube Partner Program. What the page does not know yet, it expects to
 * be a number: a page that still reads its channel list, as one served without its embedded
 * bootstrap does, keeps its places' shape when the list lands on a channel with revenue
 * (stillstats#363).
 */
export function revenueMessageFor(channel: ListedChannel | null): Card | null {
  if (channel === null) return null
  return channel.revenueConsentedAt === null
    ? revenueCardOf({ refusal: 'consent_missing' }, 0, false)
    : (landedMessages.get(channel.id) ?? null)
}

/**
 * Whether the page expects what shows only over reported revenue, before the answer lands: where it
 * expects the revenue card to show a number.
 */
export function revenueExpectedFor(channel: ListedChannel | null): boolean {
  return revenueMessageFor(channel) === null
}
