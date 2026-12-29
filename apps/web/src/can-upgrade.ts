import type { EntitlementsAnswer } from '@creator-analytics/api-types'
import { createContext, use } from 'react'
import { slotsPerBlock, totalBlocksOf } from './subscribe.ts'

/**
 * Whether the user may subscribe the channel on view to Pro, from the entitlements answer: only its
 * owner, while it is free and they may subscribe, so Pro is offered and they hold no live
 * subscription (the channel entry's `canSubscribe`). False until the answer lands, with Pro not
 * offered (no billing settings), for a paid channel, for another member, for a free channel of
 * their own while their subscription is live (a slot of it is the way to Pro), and for a channel
 * the answer does not name. `upgradeOfferedFor` decides the offers of a purchase by it.
 */
export function canUpgradeOf(
  entitlements: EntitlementsAnswer | null,
  channelId: string | null,
): boolean {
  if (!entitlements?.paidTierOffered || channelId === null) return false
  const entry = entitlements.channels.find((channel) => channel.channelId === channelId)
  return entry?.canSubscribe ?? false
}

/**
 * Whether Settings is where the user puts the channel on view back on Pro: it is free, their own,
 * and Pro is offered. They subscribe there, or, with a live subscription, pick the channel for a
 * slot of it (stillstats#834). It decides an ended channel's "Open Settings" link.
 */
export function canReturnToProOf(
  entitlements: EntitlementsAnswer | null,
  channelId: string | null,
): boolean {
  if (!entitlements?.paidTierOffered) return false
  return entitlements.channels.some(
    (channel) => channel.channelId === channelId && channel.owner && channel.tier === 'free',
  )
}

/**
 * Whether a purchase is offered for the channel on view: the user may subscribe it, and none of
 * their granted slots is free, since a free one takes the channel for nothing (stillstats#72). It
 * decides the upgrade screen's pricing cards and the sidebar's "Upgrade" item.
 */
export function upgradeOfferedFor(
  entitlements: EntitlementsAnswer | null,
  channelId: string | null,
): boolean {
  return (
    canUpgradeOf(entitlements, channelId) &&
    entitlements !== null &&
    entitlements.slotsInUse >= totalBlocksOf(entitlements) * slotsPerBlock
  )
}

/**
 * Whether the entitlements answer says the channel on view is paid: false until it lands, and for a
 * channel it does not name. It decides whether the list holds the place of its traffic source and
 * minimum impressions controls before its first answer says whether the history is readable.
 */
export function channelPaidOf(
  entitlements: EntitlementsAnswer | null,
  channelId: string | null,
): boolean {
  return (
    entitlements?.channels.some(
      (channel) => channel.channelId === channelId && channel.tier === 'paid',
    ) ?? false
  )
}

/**
 * Whether the channel's stored history may be read, by the API's own rule (`historyReadable` in
 * packages/entitlements): paid, or ended with its purge date ahead. Null while the entitlements
 * answer is not in. It decides whether the summary's placeholder holds the places of the
 * impressions and CTR charts, which land only with that history (stillstats#364).
 */
export function historyReadableOf(
  entitlements: EntitlementsAnswer | null,
  channelId: string | null,
): boolean | null {
  if (!entitlements || channelId === null) return null
  const entry = entitlements.channels.find((channel) => channel.channelId === channelId)
  return entry !== undefined && (entry.tier === 'paid' || entry.purgeDate !== null)
}

/** Whether Settings puts the channel on view back on Pro (`canReturnToProOf`), which `App` sets. */
export const CanReturnToProContext = createContext(false)

export function useCanReturnToPro(): boolean {
  return use(CanReturnToProContext)
}
