import type { RefusalAnswer } from './refusals.ts'
import type { PlanPrice } from './upgrade.ts'

/** Pro's two plans: $7 a month and $70 a year (ADR 0022). */
export const billingPlans = ['monthly', 'annual'] as const
export type BillingPlan = (typeof billingPlans)[number]

/** What a channel may use under its current plan. */
export type Tier = 'free' | 'paid'

/** POST /api/me/checkout. */
export interface CheckoutRequest {
  plan: BillingPlan
}

/** The Stripe Checkout page the web app goes to. */
export interface CheckoutStartAnswer {
  url: string
}

/** POST /api/me/portal: the Stripe Customer Portal page the web app goes to. */
export interface PortalStartAnswer {
  url: string
}

export interface ChannelEntitlement {
  channelId: string
  tier: Tier
  /** Whether the user owns it, so it can take one of their Pro slots. */
  owner: boolean
  /** Whether the user picked it for one of their Pro slots; false for a channel they don't own. */
  picked: boolean
  /** The purge date of an ended channel, ISO 8601, while it is ahead; null for any other. */
  purgeDate: string | null
  /**
   * Whether the user may start a Checkout from it: they own it, it is free, and they may
   * subscribe (`EntitlementsAnswer.canSubscribe`).
   */
  canSubscribe: boolean
  /** Whether the user may open the Customer Portal from it: they own it, it is paid, and they may manage. */
  canManage: boolean
  /**
   * When the channel loses Pro with the user's pending block removal, ISO 8601: the end of the paid
   * period, for a channel they chose to leave then, or a Pro channel the slots left cannot hold,
   * such as one picked after the removal (stillstats#23); null for any other.
   */
  leavesAt: string | null
}

/** A block removal pending at the end of the paid period, as Settings shows it (stillstats#23). */
export interface PendingRemoval {
  /** The number of paid blocks after the removal takes effect. */
  blocks: number
  /**
   * When it takes effect, the end of the paid period, ISO 8601; null until Stripe's event carrying
   * the period lands.
   */
  endsAt: string | null
}

/** One Pro grant the user holds, as Settings shows it. */
export interface EntitlementGrant {
  blocks: number
  /** When the grant ends, ISO 8601; null for a grant with no end. */
  endsAt: string | null
}

/**
 * GET /api/me/entitlements: the user's Pro, and one entry for each channel the user holds. PUT and
 * DELETE /api/channels/:channelId/pro-pick, the owner's pick and unpick of a channel for one of
 * their Pro slots, answer it too, after the change.
 */
export interface EntitlementsAnswer {
  /** Whether Pro's settings are set, so any channel could buy it. */
  paidTierOffered: boolean
  /**
   * Whether the user may start a Checkout: Pro is offered, they own a channel, and they hold no
   * live subscription, an ended one's subscribe-again included.
   */
  canSubscribe: boolean
  /** Whether the user may open the Customer Portal: Pro is offered and they hold a live subscription. */
  canManage: boolean
  /**
   * Whether the user may add a block from Settings: Pro is offered and they hold a live paid
   * subscription of their own, `active` or `past_due`. A user without one subscribes through
   * Checkout instead (`canSubscribe`).
   */
  canAddBlock: boolean
  /**
   * Whether the user may remove a block from Settings at the period end (stillstats#23): Pro is
   * offered, they hold a live paid subscription of their own of 2 or more blocks, and no removal is
   * pending. The last block is cancelled in the Customer Portal instead.
   */
  canRemoveBlock: boolean
  /**
   * The user's pending block removal, or null for none. While one is pending neither an add nor a
   * second removal is offered, and the Customer Portal cannot cancel or switch plans.
   */
  removal: PendingRemoval | null
  /**
   * When the user's paid subscription ends, ISO 8601, while it is set to cancel, as the Customer
   * Portal sets it (stillstats#57); null while it renews, and for a user without one.
   */
  cancelsAt: string | null
  /** The blocks of the user's live paid subscription, each 4 channel slots; 0 without one. */
  blocks: number
  /**
   * The Pro grants the user holds, the oldest first: blocks given without a purchase, each 4
   * channel slots beside the paid ones, and when each ends, ISO 8601, or null for no end
   * (stillstats#24). A grant is no subscription, so `blocks` and `canAddBlock` leave it out.
   */
  grants: EntitlementGrant[]
  /** The slots their picked channels take, at most 4 for each paid or granted block. */
  slotsInUse: number
  channels: ChannelEntitlement[]
}

/**
 * GET /api/me/block-preview: what one more block costs, read from Stripe before the confirm. The
 * price is the subscription's own (ADR 0022 keeps it on a rise), and the confirm charges the
 * prorated amount for the rest of the paid period at once, before tax, which Stripe adds on top.
 */
export interface BlockPreviewAnswer {
  /** The number of blocks after the add, the count the confirm sends back. */
  blocks: number
  /** The plan the price bills at, which says its period. */
  plan: BillingPlan
  /** The price of one block for each period. */
  price: PlanPrice
  /** The prorated charge for the new block's rest of the current period, before tax. */
  prorated: PlanPrice
  /**
   * The time the charge is prorated from, in Unix seconds, which the confirm sends back so Stripe
   * charges what the preview showed.
   */
  prorationDate: number
  /** The end of the current paid period, ISO 8601. */
  periodEnd: string
}

/**
 * POST /api/me/blocks: the block count and the proration date the preview answered. The add
 * raises the quantity to that count and charges the proration from that date.
 */
export interface BlockAddRequest {
  blocks: number
  prorationDate: number
}

/**
 * POST /api/me/blocks, 402: the charge needs the customer to authenticate the payment, such as 3D
 * Secure. No block is added yet: the user pays on the invoice's hosted page at `url`, and the block
 * arrives once Stripe applies the add.
 */
export interface PaymentActionRequiredAnswer extends RefusalAnswer {
  refusal: 'payment_action_required'
  url: string
}

/** POST /api/me/blocks: the user's blocks after the add, usable at once. */
export interface BlockAddAnswer {
  blocks: number
}

/**
 * GET /api/me/block-removal: what one block less means, read before the confirm (stillstats#23).
 * The removal takes effect at the end of the paid period, read from Stripe, with no proration.
 */
export interface BlockRemovalPreviewAnswer {
  /** The number of blocks after the removal, the count the confirm sends back. */
  blocks: number
  /** The end of the paid period, ISO 8601, when the block ends and the chosen channels lose Pro. */
  periodEnd: string
  /** How many of the Pro channels the slots left cannot hold, which the user chooses: 0 for none. */
  leave: number
  /** The user's Pro channels, the newest picks first: the first `leave` are the default choice. */
  channels: string[]
}

/**
 * POST /api/me/block-removal: the block count the preview answered, and the `leave` Pro channels
 * the user chose to lose Pro at the period end. It answers the entitlements answer.
 */
export interface BlockRemovalRequest {
  blocks: number
  leaving: string[]
}
