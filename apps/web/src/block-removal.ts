import type { BlockRemovalPreviewAnswer, PendingRemoval } from '@creator-analytics/api-types'
import { dayOf, slotsPerBlock } from './subscribe.ts'

// Drafted for stillstats#23, for Nick's word-for-word approval: the action that removes a block at
// the end of the paid period and the undo of a pending removal, the chooser's line and each chosen
// channel's date, its two buttons, the line of a pending removal, and the note on the Customer
// Portal while one is pending. No em-dash. Only the Settings screen shows them, so they are apart
// from `subscribe.ts`, which the app's first load holds, and load with Settings.
/** The action that removes one block of Pro at the end of the paid period. */
export const removeBlockText = 'Remove a block'

/** The undo of a pending removal. */
export const keepBlockText = 'Keep the block'

/** The channels the chooser checks first: the newest Pro picks, as many as must leave. */
export function defaultLeavingOf(preview: BlockRemovalPreviewAnswer): string[] {
  return preview.channels.slice(0, preview.leave)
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

/**
 * The note while a removal is pending, when no block can be added and the Customer Portal cannot
 * cancel or switch plans. Approved by Nick word for word in stillstats#46.
 */
export const portalWaitsText =
  'To add another block, or to cancel or change your plan in the Customer Portal, keep the block or wait until it ends.'
