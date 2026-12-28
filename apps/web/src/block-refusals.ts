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

// Drafted for stillstats#45, #64, #68 and #71, approved by Nick word for word on 2026-12-28.
/** The alert of an add or a removal once the subscription has ended: the subscribe actions show. */
export const subscriptionEndedText =
  'Your subscription has ended. Subscribe again to get Pro slots.'

/**
 * The alert of an add or a removal on a subscription not paid and not ended, `unpaid` at Stripe, and
 * of one whose fresh read failed.
 */
export const subscriptionInactiveText =
  'Your subscription is not active right now, so your blocks did not change.'

/**
 * The alert of an add or a removal while a change was open that Settings has no "Keep the block"
 * for: one another tab has ended since, one only Stripe knows of, or one the fresh read failed to
 * show. A second try tells them apart.
 */
export const changeOpenText =
  'Another change to your blocks was still open. Reload this page, then try again. If it stays open, use Send feedback and leave your address, and we will fix it.'

/** The alert of a removal of the last block when the fresh read, and so any grant, is missing. */
export const lastBlockRefusedText =
  'This is your last paid block. To stop paying for it, cancel your subscription in the Customer Portal.'

/** The alert of an add while a removal is pending, which "Keep the block" ends. */
export const keepBeforeAddText = 'A block is already set to end. Keep it first to add another.'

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

/** The texts a refusal chooses from, by what the user holds after it, null when that is unknown. */
export type BlockRefusalTextsOf = (held: EntitlementsAnswer | null) => RefusalTexts

const notSubscribedTextOf = (held: EntitlementsAnswer | null) =>
  held?.canSubscribe ? subscriptionEndedText : subscriptionInactiveText

export const addRefusalTextsOf: BlockRefusalTextsOf = (held) => ({
  blocks_changed: blocksChangedText,
  preview_expired: previewExpiredText,
  payment_declined: paymentDeclinedText,
  removal_pending: held?.removal ? keepBeforeAddText : changeOpenText,
  not_subscribed: notSubscribedTextOf(held),
})

export const removalRefusalTextsOf: BlockRefusalTextsOf = (held) => ({
  ...removalRefusalTexts,
  last_block: held === null ? lastBlockRefusedText : lastBlockTextOf(held.grants),
  removal_pending: held?.removal ? removalRefusalTexts.removal_pending : changeOpenText,
  not_subscribed: notSubscribedTextOf(held),
})
