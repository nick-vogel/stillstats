import type {
  BillingPlan,
  BlockPreviewAnswer,
  BlockRemovalPreviewAnswer,
  EntitlementGrant,
  EntitlementsAnswer,
  PendingRemoval,
  Tier,
} from '@creator-analytics/api-types'
import type { ProductEvent } from './landing.ts'
import { longDateOf } from './processing.ts'
import { moneyOf } from './upgrade.ts'

/** The slots each block of Pro holds, as `slotsPerBlock` in `@creator-analytics/entitlements`. */
const slotsPerBlock = 4

// Drafted for creator-analytics#780; the two subscribe labels are approved word for word in
// creator-analytics#913. Change them only with Nick. No price: a price shows only where it is read
// from the configured Stripe prices, as the upgrade screen's pricing cards read it, so no string
// here can disagree with Checkout.
export const subscribeTexts: Record<BillingPlan, string> = {
  monthly: 'Subscribe monthly', // approved in creator-analytics#913
  annual: 'Subscribe yearly', // approved in creator-analytics#913
}

/** The event a click on a subscribe action sends: the plan, and no price, amount, channel or user. */
export function checkoutStartedEvent(plan: BillingPlan): ProductEvent {
  return { name: 'checkout_started', plan }
}

// Drafted for creator-analytics#787.
/** The action that opens the user's Customer Portal on Stripe. */
export const manageSubscriptionText = 'Manage subscription' // approved by Nick word for word on 2026-11-19

/**
 * The event an opened Customer Portal sends, once the API has answered its URL: no property, so no
 * channel, user or plan.
 */
export const portalOpenedEvent: ProductEvent = { name: 'customer_portal_opened' }

// Drafted for stillstats#22, for Nick's word-for-word approval: the action that adds a block, the
// question it asks first with the price and the prorated charge read from Stripe, the toast once
// the block is added, and the alert of a refused add. No price is written here: each comes from
// the preview the API read from Stripe.
/** The action that adds one block of Pro to the user's subscription. */
export const addBlockText = 'Add a block'

const periodNames: Record<BillingPlan, string> = { monthly: 'month', annual: 'year' }

/**
 * The question an add asks before it charges: the new block's price for each period, and the
 * prorated charge for the rest of this one, which the card pays at once, before the tax Stripe
 * adds on top as the merchant of record.
 */
export function addBlockQuestionOf(preview: BlockPreviewAnswer, locale?: string): string {
  const price = moneyOf(preview.price.amount, preview.price.currency, locale)
  const prorated = moneyOf(preview.prorated.amount, preview.prorated.currency, locale)
  const end = longDateOf(preview.periodEnd.slice(0, 10), locale)
  const period = periodNames[preview.plan]
  // Drafted for stillstats#17 copy review, approved by Nick word for word on 2026-11-29.
  return `Add a block of 4 more Pro slots for ${price} a ${period}? Your card is charged ${prorated} now, plus any tax, for the rest of this ${period}, until ${end}.`
}

/** The toast once the block is added: the slots the user's paid and granted blocks now hold. */
export function blockAddedTextOf(blocks: number): string {
  return `Block added. You now have ${blocks * slotsPerBlock} Pro slots.`
}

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

/**
 * The event an add the API accepted sends: the user's blocks after it, and no channel, user or
 * amount.
 */
export function blockAddedEvent(blocks: number): ProductEvent {
  return { name: 'block_added', blocks }
}

/** The event a declined add sends: the blocks it tried to reach. */
export function blockAddDeclinedEvent(blocks: number): ProductEvent {
  return { name: 'block_add_declined', blocks }
}

/** The event an add whose charge the bank asks to authenticate sends: the blocks it tried to reach. */
export function blockAddNeedsAuthenticationEvent(blocks: number): ProductEvent {
  return { name: 'block_add_needs_authentication', blocks }
}

// Drafted for stillstats#23, for Nick's word-for-word approval: the action that removes a block at
// the end of the paid period, the chooser's line and each chosen channel's date, its two buttons,
// the toast, the line of a pending removal and its undo with the toast of it, the note on the
// Customer Portal while one is pending, the line beside "Manage subscription" for the last block,
// and the alerts of a refused removal. No em-dash.
/** The action that removes one block of Pro at the end of the paid period. */
export const removeBlockText = 'Remove a block'

/** The date of an ISO 8601 day, in the locale, as the purge date reads. */
function dayOf(iso: string, locale?: string): string {
  return longDateOf(iso.slice(0, 10), locale)
}

/**
 * The chooser's line: the Pro slots the user holds once the removal takes effect, paid and
 * granted, and when, and while the slots left cannot hold every Pro channel, how many to choose.
 */
export function removalLineOf(
  preview: BlockRemovalPreviewAnswer,
  totalBlocks: number,
  locale?: string,
): string {
  const slots = (totalBlocks - 1) * slotsPerBlock
  const drop = `Your Pro slots drop to ${slots} on ${dayOf(preview.periodEnd, locale)}.`
  if (preview.leave === 0) return drop
  const channels =
    preview.leave === 1 ? 'channel that loses' : `${preview.leave} channels that lose`
  return `${drop} Choose the ${channels} Pro then.`
}

/** The line beside a channel that loses Pro with the removal: the day it does. */
export function losesProTextOf(date: string, locale?: string): string {
  return `Loses Pro on ${dayOf(date, locale)}.`
}

/** The chooser's confirm, which removes the block, and its cancel, which changes nothing. */
export const confirmRemovalText = 'Remove the block'
export const cancelRemovalText = 'Cancel'

/** The toast once the removal is confirmed: the day the block ends on. */
export function blockRemovedTextOf(periodEnd: string, locale?: string): string {
  return `Your block ends on ${dayOf(periodEnd, locale)}. Until then, nothing changes.`
}

/**
 * The Pro section's line while a removal is pending: when one block ends, and the Pro slots the
 * user then holds, paid and granted.
 */
export function pendingRemovalTextOf(
  removal: PendingRemoval,
  totalBlocks: number,
  locale?: string,
): string {
  const ends =
    removal.endsAt === null ? 'at the end of this period' : `on ${dayOf(removal.endsAt, locale)}`
  return `1 block ends ${ends}. You then have ${(totalBlocks - 1) * slotsPerBlock} Pro slots.`
}

/** The undo of a pending removal, and its toast. */
export const keepBlockText = 'Keep the block'
export const blockKeptText = 'Your block stays.'

/** The note while a removal is pending, when the Customer Portal cannot cancel or switch plans. */
export const portalWaitsText =
  'To cancel or change your plan in the Customer Portal, keep the block or wait until it ends.'

/** The line beside "Manage subscription" for the last block, which Stillstats does not remove. */
export const lastBlockText = 'To stop Pro, cancel your subscription in the Customer Portal.'

/** The alerts of a removal the API refused. */
export const removalRefusalTexts = {
  picks_changed: 'Your Pro channels changed since you chose. Remove a block again to choose again.',
  blocks_changed: 'Your blocks changed since you chose. Remove a block again.',
  removal_pending: 'A block is already set to end. Keep it first to remove another.',
  cancellation_pending: 'Your subscription is already set to cancel at the end of this period.',
  last_block: lastBlockText,
  no_removal: 'No block is set to end.',
  block_ended: 'This block has already ended. Your Pro channels change in a moment.',
} as const

/** The channels the chooser checks first: the newest Pro picks, as many as must leave. */
export function defaultLeavingOf(preview: BlockRemovalPreviewAnswer): string[] {
  return preview.channels.slice(0, preview.leave)
}

/**
 * The event a removal the API accepted sends: the user's paid blocks once it takes effect, and no
 * channel, user or amount.
 */
export function blockRemovedEvent(blocks: number): ProductEvent {
  return { name: 'block_removed', blocks }
}

/** The control under an owned channel that picks it for a Pro slot, or takes it out of its one. */
export type PickControl = 'pick' | 'unpick'

/** What the Settings screen shows under a channel the user owns. */
export interface ProChannel {
  /** Whether it is Pro, which the line under the channel says. */
  tier: Tier
  /** Whether the user picked it for one of their slots. */
  picked: boolean
  /** The day its stored history is deleted on, ISO 8601, while it is ahead; else null. */
  purgeDate: string | null
  /** Its pick or unpick control, or null for a user without a block, who has no slot to fill. */
  control: PickControl | null
  /** Whether it stays free because every slot is in use, which the screen says under it. */
  slotsFull: boolean
  /** The day it loses Pro with a pending block removal, ISO 8601; else null. */
  leavesAt: string | null
}

/**
 * The blocks the user holds, 4 slots each: those of their live paid subscription and those of
 * every grant they hold (stillstats#24).
 */
export function totalBlocksOf({
  blocks,
  grants,
}: Pick<EntitlementsAnswer, 'blocks' | 'grants'>): number {
  return grants.reduce((total, grant) => total + grant.blocks, blocks)
}

/** What the Settings screen shows of the user's Pro, from the entitlements answer. */
export interface ProSection {
  /** Whether the user may start a Checkout, so the section shows a subscribe action for each plan. */
  canSubscribe: boolean
  /** Whether the user may open their Customer Portal, so the section shows "Manage subscription". */
  canManage: boolean
  /** Whether the user may add a block to their live paid subscription, "Add a block". */
  canAddBlock: boolean
  /** Whether the user may remove a block at the period end, "Remove a block" (stillstats#23). */
  canRemoveBlock: boolean
  /** The user's pending block removal, its line and "Keep the block"; null for none. */
  removal: PendingRemoval | null
  /**
   * Whether the user's subscription is down to its last block, which the Customer Portal cancels:
   * the line on it shows beside "Manage subscription".
   */
  lastBlock: boolean
  /** The blocks of the user's live paid subscription, 4 slots each; 0 without one. */
  blocks: number
  /** The Pro grants the user holds, the oldest first, each a line under the slots. */
  grants: EntitlementGrant[]
  slotsInUse: number
  /** Each channel the user owns, by ID. */
  channels: ReadonlyMap<string, ProChannel>
}

/**
 * The Settings screen's Pro section: null before the answer lands, with Pro not offered, so Settings
 * draws as it did before Pro, and for a user with nothing in it, who may neither subscribe nor
 * manage and holds no block, such as a member who owns none of their channels. The blocks the user
 * holds are the paid ones and the granted ones (`totalBlocksOf`). While the user holds a block,
 * each owned channel gets its control: unpick for a Pro one, pick for any other, which the API
 * refuses while every slot is in use.
 */
export function proSectionOf(answer: EntitlementsAnswer | null): ProSection | null {
  if (!answer?.paidTierOffered) return null
  const {
    canSubscribe,
    canManage,
    canAddBlock,
    canRemoveBlock,
    removal,
    blocks,
    grants,
    slotsInUse,
  } = answer
  const total = totalBlocksOf(answer)
  if (!canSubscribe && !canManage && total === 0) return null
  const slotsFull = total > 0 && slotsInUse >= total * slotsPerBlock
  const channels = new Map(
    answer.channels
      .filter(({ owner }) => owner)
      .map(({ channelId, tier, picked, purgeDate, leavesAt }) => {
        const control: PickControl | null = total === 0 ? null : tier === 'paid' ? 'unpick' : 'pick'
        const channel = {
          tier,
          picked,
          purgeDate,
          control,
          slotsFull: slotsFull && tier === 'free',
          leavesAt,
        }
        return [channelId, channel]
      }),
  )
  return {
    canSubscribe,
    canManage,
    canAddBlock,
    canRemoveBlock,
    removal,
    lastBlock: canManage && blocks === 1,
    blocks,
    grants,
    slotsInUse,
    channels,
  }
}
