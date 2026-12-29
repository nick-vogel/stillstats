import type {
  BillingPlan,
  BlockPreviewAnswer,
  EntitlementGrant,
} from '@creator-analytics/api-types'
import { longDateOf } from './processing.ts'
import { dayOf } from './subscribe.ts'
import { moneyOf } from './upgrade.ts'

// The lines of Settings' Pro section and of the channels under it. Only the Settings screen shows
// them, so they are apart from `settings.ts`, which the app's first load holds, and load with
// Settings.

/** The slots each block of Pro holds, as `slotsPerBlock` in `@creator-analytics/entitlements`. */
const slotsPerBlock = 4

// Drafted for stillstats#20, for Nick's word-for-word approval.
/**
 * The Pro section's line on the slots: those the picked channels take, of all the blocks hold,
 * the paid ones and the granted ones (`totalBlocksOf`).
 */
export function proSlotsTextOf(slotsInUse: number, totalBlocks: number): string {
  return `${slotsInUse} of ${totalBlocks * slotsPerBlock} slots in use`
}

// Drafted for stillstats#24, for Nick's word-for-word approval.
/**
 * The Pro section's line on one grant, under the slots: its blocks, and the day it ends on, in the
 * locale as the purge date reads, while it has an end.
 */
export function grantedBlocksTextOf(
  blocks: number,
  endsAt: string | null,
  locale?: string,
): string {
  const granted = `${blocks} ${blocks === 1 ? 'block' : 'blocks'} granted`
  return endsAt === null
    ? granted
    : `${granted}, ends on ${longDateOf(endsAt.slice(0, 10), locale)}`
}

// Drafted for stillstats#57, for Nick's word-for-word approval.
/**
 * The Pro section's line on a subscription set to cancel: the day it ends, and what stays Pro then,
 * the slots of a grant that outlasts it.
 */
export function subscriptionEndsTextOf(
  cancelsAt: string,
  grants: EntitlementGrant[],
  locale?: string,
): string {
  const stays = grants.some(
    ({ endsAt }) => endsAt === null || Date.parse(endsAt) > Date.parse(cancelsAt),
  )
  return `Your subscription ends on ${dayOf(cancelsAt, locale)}. ${
    stays ? 'Your granted slots stay.' : 'Your Pro channels turn Free then.'
  }`
}

// Drafted for stillstats#22. No price is written here: each comes from the preview the API read from
// Stripe.
const periodNames: Record<BillingPlan, string> = { monthly: 'month', annual: 'year' }

/**
 * The question an add asks before it charges: the new block's price for each period, and the
 * prorated charge for the rest of this one, which the card pays at once, before the tax Stripe
 * adds on top as the merchant of record.
 */
export function addBlockQuestionOf(preview: BlockPreviewAnswer, locale?: string): string {
  const price = moneyOf(preview.price.amount, preview.price.currency, locale)
  const prorated = moneyOf(preview.prorated.amount, preview.prorated.currency, locale)
  const end = dayOf(preview.periodEnd, locale)
  const period = periodNames[preview.plan]
  // Drafted for stillstats#17 copy review, approved by Nick word for word on 2026-11-29.
  return `Add a block of 4 more Pro slots for ${price} a ${period}? Your card is charged ${prorated} now, plus any tax, for the rest of this ${period}, until ${end}.`
}

// Drafted for stillstats#21, for Nick's word-for-word approval: the control under each channel
// the user owns that picks it for a Pro slot or takes it out, and the lines under a free one.
export const pickChannelText = 'Pick for Pro'
export const unpickChannelText = 'Take out of Pro'
export const slotsFullText = 'Every slot is in use, so this channel stays Free.'

/** The line under a free channel with a purge date: the day its history is deleted on. */
export function proPurgeTextOf(purgeDate: string, locale?: string): string {
  return `Its stored history is deleted on ${longDateOf(purgeDate.slice(0, 10), locale)} unless you pick it for Pro again.`
}
