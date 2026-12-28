import type { EntitlementsAnswer } from '@creator-analytics/api-types'
import type { RefusalTexts } from './refusals.ts'

// Why an add, a removal or a "Keep the block" was refused, for the app's alert, and the Pro section's
// line on the last block. Only the Settings screen starts one, so they load with it, and Settings
// hands them to the app with the action.

/** The alert of an add the API refused because the blocks changed since the preview. */
export const blocksChangedText =
  'Your blocks changed since that price was shown. Add a block again to see the new price.'

// Drafted for stillstats#17 copy review, approved by Nick word for word on 2026-11-29.
/** The alert of an add the API refused because its preview's price is no longer the charge. */
export const previewExpiredText =
  'That price is out of date. Add a block again to see the new price.'

// Drafted for stillstats#17 copy review, approved by Nick word for word on 2026-11-29.
/** The alert of an add whose card was declined, which added no block and charged nothing. */
export const paymentDeclinedText =
  'Your card was declined. No block was added and nothing was charged. To use another card, open Manage subscription, then add the block again.'

// Drafted for stillstats#45, #64, #68 and #71, for Nick's word-for-word approval.
/** The alert of an add or a removal once the subscription has ended: the subscribe actions show. */
export const subscriptionEndedText =
  'Your subscription has ended. Subscribe again to get Pro slots.'

/** The alert of an add while a removal is pending, which "Keep the block" ends. */
export const keepBeforeAddText = 'A block is already set to end. Keep it first to add another.'

/**
 * The alerts of an add and of a removal while Stripe holds a change Stillstats has no record of, so
 * Settings has no "Keep the block" to end it with.
 */
export const openChangeAddText =
  'A change to your blocks is still open at Stripe, so no block can be added. Use Send feedback and leave your address, and we will fix it.'
export const openChangeRemoveText =
  'A change to your blocks is still open at Stripe, so no block can be removed. Use Send feedback and leave your address, and we will fix it.'

/** The line beside "Manage subscription" for the last block, which Stillstats does not remove. */
export const lastBlockText = 'To stop Pro, cancel your subscription in the Customer Portal.'

/** The same line for a user who also holds a Pro grant, which a cancellation leaves. */
export const lastPaidBlockText =
  'To stop paying for Pro, cancel your subscription in the Customer Portal. Your granted slots stay.'

export function lastBlockTextOf(grants: EntitlementsAnswer['grants']): string {
  return grants.length > 0 ? lastPaidBlockText : lastBlockText
}

/** The alerts of a removal the API refused, whatever the user holds. */
export const removalRefusalTexts = {
  picks_changed: 'Your Pro channels changed since you chose. Remove a block again to choose again.',
  blocks_changed: 'Your blocks changed since you chose. Remove a block again.',
  removal_pending: 'A block is already set to end. Keep it first to remove another.',
  cancellation_pending: 'Your subscription is already set to cancel at the end of this period.',
  no_removal: 'No block is set to end.',
  block_ended: 'This block has already ended. Your Pro channels change in a moment.',
} as const

/**
 * The texts a refusal chooses from, by what the user holds after it, or null when that could not be
 * read, which names the likelier reason.
 */
export type BlockRefusalTextsOf = (held: EntitlementsAnswer | null) => RefusalTexts

/**
 * A subscription that is not paid and has not ended, `unpaid` at Stripe, keeps the shared text: no
 * subscribe action shows for it.
 */
function endedTextOf(held: EntitlementsAnswer | null): RefusalTexts {
  return held === null || held.canSubscribe ? { not_subscribed: subscriptionEndedText } : {}
}

export const addRefusalTextsOf: BlockRefusalTextsOf = (held) => ({
  blocks_changed: blocksChangedText,
  preview_expired: previewExpiredText,
  payment_declined: paymentDeclinedText,
  removal_pending: held === null || held.removal ? keepBeforeAddText : openChangeAddText,
  ...endedTextOf(held),
})

export const removalRefusalTextsOf: BlockRefusalTextsOf = (held) => ({
  ...removalRefusalTexts,
  last_block: lastBlockTextOf(held?.grants ?? []),
  ...(held && !held.removal && { removal_pending: openChangeRemoveText }),
  ...endedTextOf(held),
})
