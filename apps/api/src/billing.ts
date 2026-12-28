import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import type { PlanPrice } from '@creator-analytics/api-types'
import { endedStatuses, type Plan } from '@creator-analytics/entitlements'
import Stripe from 'stripe'
import { webAppPath } from './auth.ts'

/** The Stripe settings Pro needs: the API's key, the two prices, the webhook's secret. */
export interface BillingSettings {
  /** A secret key, `sk_...`, or a restricted key, `rk_...`. */
  secretKey: string
  /**
   * The Stripe price ID Checkout sells each plan at, `price_...`: $7 a month and $70 a year
   * (ADR 0022). The webhook reads a subscription's plan from its billing interval, never from these,
   * so a subscription on an earlier price stays recorded.
   */
  prices: Record<Plan, string>
  /** The one webhook endpoint's signing secret, which a tip reads too. */
  webhookSecret: string
}

/**
 * Pro's settings from the API's env. None of the key and the two prices set means no
 * Pro. Some but not all, a price that is not a price ID, a key that is neither a secret nor
 * a restricted key, or no webhook secret throws, so the API refuses to start rather than fail on a
 * click or never hear of a payment.
 */
export function billingSettingsOf(
  env: Readonly<Record<string, string | undefined>>,
): BillingSettings | undefined {
  const secretKey = env.STRIPE_SECRET_KEY
  const monthly = env.STRIPE_PRICE_MONTHLY
  const annual = env.STRIPE_PRICE_ANNUAL
  if (!secretKey && !monthly && !annual) return undefined
  if (!secretKey || !monthly || !annual)
    throw new Error(
      'Set all three of STRIPE_SECRET_KEY, STRIPE_PRICE_MONTHLY and STRIPE_PRICE_ANNUAL, or none',
    )
  if (!secretKey.startsWith('sk_') && !secretKey.startsWith('rk_'))
    throw new Error('STRIPE_SECRET_KEY is not a secret key, sk_, or a restricted key, rk_')
  for (const [name, price] of [
    ['STRIPE_PRICE_MONTHLY', monthly],
    ['STRIPE_PRICE_ANNUAL', annual],
  ]) {
    if (!price?.startsWith('price_'))
      throw new Error(`${name} is not a price's ID, which starts with price_`)
  }
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET
  if (!webhookSecret)
    throw new Error('Set STRIPE_WEBHOOK_SECRET, which tells the API of each subscription')
  return { secretKey, prices: { monthly, annual }, webhookSecret }
}

/** The fake Stripe server's address, which a test points the client at in place of Stripe's. */
export interface StripeApi {
  host: string
  port: number
  protocol: 'http' | 'https'
}

export interface Billing {
  readonly settings: BillingSettings
  /** Whether Stripe still holds the subscription as live, asked when its event may be old. */
  isSubscriptionLive(subscriptionId: string): Promise<boolean>
  /** The subscription as Stripe holds it now, asked when two of its events disagree. */
  readSubscription(subscriptionId: string): Promise<Stripe.Subscription>
  /**
   * Opens a Checkout Session for the user's subscription to the plan, one block, and answers its
   * URL on Stripe. Every open one from before it is closed first, so two tabs never pay for two
   * subscriptions (stillstats#645). The customer is the user's earlier one, or null for a user who
   * never subscribed. When Stripe holds a live subscription of theirs, which no event may have said
   * yet, it answers those subscriptions and closes the new session too. A session Stripe neither
   * closes nor calls paid throws, and so does a start that a later one of the user took over from.
   */
  startCheckout(checkout: {
    userId: string
    plan: Plan
    customerId: string | null
  }): Promise<
    | { kind: 'open'; url: string }
    | { kind: 'already_subscribed'; subscriptions: Stripe.Subscription[] }
  >
  /**
   * Ends the Checkouts of a user whose account is deleted: closes each open one, and calls `pend`
   * with the live subscription of each one paid, whose events may not have landed. It asks Stripe
   * for the account's last sessions and never names the user. It never rejects: a failure calls
   * `reportFailure`, and one on a session leaves the others to go on. It resolves once done, or at
   * the longest after the time a Checkout waits for the one before it, while the work goes on.
   */
  endAccount(
    userId: string,
    pend: (subscriptionId: string) => Promise<void>,
    reportFailure: (error: unknown) => void,
  ): Promise<void>
  /**
   * Opens a Customer Portal session for the user's Stripe customer, on Stillstats' own Portal
   * configuration, in which they change the card, read their invoices, switch between the monthly
   * and the annual plan, or cancel at period end, and never change the number of blocks; answers
   * its URL on Stripe. The configuration is made or brought up to date once for the process, and a
   * failure to do so throws, with no session on the account's default configuration.
   */
  openPortal(portal: { customerId: string }): Promise<string>
  /**
   * What one more block of the subscription costs, read from Stripe: the price of its item, which
   * it keeps on a rise (ADR 0022), and the preview of its next invoice at one block more from now,
   * the proration date, whose proration lines from that date are the charge for the rest of the
   * paid period. `removal_pending` while a schedule other than a finished removal of Stillstats' is
   * attached, as `addBlock` answers then, so no price is shown for an add it refuses.
   */
  previewBlock(block: {
    subscriptionId: string
  }): Promise<BlockPreview | { kind: 'removal_pending' }>
  /**
   * Raises the subscription's quantity to `blocks` and charges the proration from the preview's
   * `prorationDate` at once, under an idempotency key that names this add, and answers Stripe's
   * subscription and `at`, the second Stripe answered by its own clock. A confirm Stripe answers
   * with an earlier one's result answers the subscription as Stripe holds it now, or
   * `blocks_changed` once it is no longer paid. The raise applies only once the charge is paid: a
   * declined card voids the invoice, which discards the raise, and answers `payment_declined`; a
   * payment that needs the customer to authenticate keeps the invoice and answers its hosted page,
   * `payment_action_required`.
   * A `blocks` other than one more than Stripe holds answers `blocks_changed`, and a proration date
   * after now or before the paid period `preview_expired`; neither updates anything, so a second
   * click or a stale tab never buys a block nobody previewed. A second confirm while Stripe still
   * runs another answers `preview_expired` too, since that one settles the price.
   */
  addBlock(block: {
    subscriptionId: string
    blocks: number
    prorationDate: number
  }): Promise<
    | { kind: 'added'; subscription: Stripe.Subscription; at: Date }
    | { kind: 'blocks_changed' }
    | { kind: 'removal_pending' }
    | { kind: 'preview_expired' }
    | { kind: 'payment_declined' }
    | { kind: 'payment_action_required'; url: string }
  >
  /**
   * What one block less of the subscription means, read from Stripe (stillstats#23): the blocks
   * after it, and the end of the paid period, when it takes effect. `last_block` for a
   * subscription of one block, which the Customer Portal cancels instead, `removal_pending`
   * while a schedule other than a finished removal of Stillstats' is attached, and
   * `cancellation_pending` while the subscription is set to cancel.
   */
  previewRemoval(removal: { subscriptionId: string }): Promise<RemovalPreview | RemovalRefusal>
  /**
   * Cuts the subscription's quantity to `blocks` at the end of the paid period, with no
   * proration, through a subscription schedule, and answers the schedule and the period end.
   * Refused as the preview is, and `blocks_changed` for a count other than one less than Stripe
   * holds, which makes no schedule, or for a subscription changed as the schedule was made, which
   * releases it. A failure after the schedule is made releases it and throws
   * the failure; a release that fails too calls `reportLeft` with the schedule left attached.
   */
  removeBlock(
    removal: {
      subscriptionId: string
      blocks: number
    },
    reportLeft: (left: LeftSchedule) => void,
  ): Promise<
    | { kind: 'scheduled'; schedule: string; periodEnd: Date }
    | { kind: 'blocks_changed' }
    | RemovalRefusal
  >
  /**
   * Releases the schedule of a pending removal ("Keep the block"): the quantity stays. A schedule
   * already released or ended is left as it is, so a keep retried after its record was lost
   * clears the record. Answers `block_ended` once Stripe has cut the quantity, whose event records
   * the chosen channels: in the schedule's last phase, releasing nothing, or for one released in
   * that phase, by this call too.
   */
  keepBlock(removal: { scheduleId: string }): Promise<'kept' | 'block_ended'>
  /**
   * Releases a removal's schedule that Stillstats made but could not record, as `keepBlock`
   * does, so none is left that Settings neither shows nor can undo. It never rejects: a release
   * that fails calls `reportLeft` with the schedule left attached.
   */
  abandonRemoval(
    removal: { scheduleId: string },
    reportLeft: (left: LeftSchedule) => void,
  ): Promise<void>
  /**
   * Releases the schedule once its cut has landed: it carries Stillstats' marker, is active, and
   * its last phase has started. Answers whether it released it; false for any other schedule, one
   * already released or completed included.
   */
  releaseFinishedRemoval(scheduleId: string): Promise<boolean>
  /**
   * A removal whose schedule was released with its blocks whole, so its cut never comes: null for
   * one still scheduled, and for one released after Stripe made the cut, whose own event records it.
   */
  releasedRemovalOf(scheduleId: string): Promise<ReleasedRemoval | null>
  /**
   * The amount and currency of the two prices Checkout sells, read from Stripe once for the
   * process and kept. Calls that arrive together share one read. It never rejects: a read that
   * fails, takes longer than its deadline, or finds a price with no single amount answers null and
   * calls `report` once, and every call for the next minute answers null with no read and no
   * report, after which the next call reads Stripe again.
   */
  readPrices(report: (error: unknown) => void): Promise<Record<Plan, PlanPrice> | null>
}

/**
 * The metadata a Stillstats session and its subscription carry, which marks them as Stillstats',
 * since only Stillstats Checkout writes it, and names the user they belong to (stillstats#20).
 */
export const userMetadataKey = 'stillstats_user_id'

/**
 * The metadata a session and its subscription made before blocks carry, which names the channel
 * they paid for. The webhook still reads it, and records such a subscription onto the channel's
 * owner, while one is live.
 */
export const channelMetadataKey = 'stillstats_channel_id'

/**
 * The metadata that marks Stillstats' own Customer Portal configuration among the account's, so a
 * process that starts finds and updates it rather than creating another (stillstats#22).
 */
const portalMetadataKey = 'stillstats_portal'

/**
 * The metadata that marks a subscription schedule as a block removal of Stillstats', so the API
 * releases only its own once the cut has landed (stillstats#23).
 */
export const removalMetadataKey = 'stillstats_block_removal'

/** A released removal's schedule, and the subscription Stripe says it was released from. */
export interface ReleasedRemoval {
  schedule: string
  subscription: string | null
}

/** What one block less means, as `Billing.previewRemoval` reads it from Stripe. */
export interface RemovalPreview {
  kind: 'preview'
  /** The number of blocks after the removal. */
  blocks: number
  /** The end of the current paid period, when the removal takes effect. */
  periodEnd: Date
  plan: Plan
}

/**
 * A block removal's schedule a failed release left attached to its subscription, which no marker
 * lets Stillstats find again, so only a report names it.
 */
export interface LeftSchedule {
  schedule: string
  /** The release's failure. */
  error: unknown
}

/** Why Stripe's subscription takes no block removal now. */
export type RemovalRefusal =
  | { kind: 'last_block' }
  | { kind: 'removal_pending' }
  | { kind: 'cancellation_pending' }

/** What one more block costs, as `Billing.previewBlock` reads it from Stripe. */
export interface BlockPreview {
  kind: 'preview'
  /** The number of blocks after the add. */
  blocks: number
  /** The plan the item's price bills at. */
  plan: Plan
  /** The item's own price of one block for each period. */
  price: PlanPrice
  /** The sum of the preview's proration lines of this add, which the add charges, before tax. */
  prorated: PlanPrice
  /** The time the preview prorates from, in Unix seconds, which the add charges from. */
  prorationDate: number
  /** The end of the current paid period. */
  periodEnd: Date
}

/**
 * The plan a price bills at, from its `recurring.interval`: a price billed every month is the
 * monthly plan, and every year the annual one, whatever its ID (ADR 0022). Null for an interval
 * Stillstats sells no plan at: a day, a week, or more than one month or year between billings
 * (docs.stripe.com/api/prices/object).
 */
export function planOfPrice(price: Stripe.Price): Plan | null {
  if (price.recurring?.interval_count !== 1) return null
  if (price.recurring.interval === 'month') return 'monthly'
  if (price.recurring.interval === 'year') return 'annual'
  return null
}

// Long enough for Stripe on a normal day, short enough that a hanging Stripe never holds the
// upgrade answer near Cloudflare's 100-second limit. The read is not retried, since the next view
// of the screen reads again once the failure window ends.
const defaultPriceTimeoutMs = 3_000

// How long a failed price read is kept: a failure Stripe keeps answering, such as a restricted key
// with no read on Prices or a wrong price ID, is read and reported once in this window at most.
const priceFailureMs = 60_000

// How far back a user's Checkout Sessions are read. An open one is at most 24 hours old, when
// Stripe expires it, and one paid at its last minute has a day more to become searchable.
const checkoutWindowMs = 48 * 60 * 60 * 1000

// Longer than a start takes on a normal day, short enough that one Stripe leaves hanging does not
// hold the user's next one near Cloudflare's 100-second limit.
const defaultCheckoutWaitMs = 10_000

type PhaseDiscount = Stripe.SubscriptionSchedule.Phase.Discount
type DiscountSource = 'coupon' | 'discount' | 'promotion_code'

const idOf = (held: string | { id: string }) => (typeof held === 'string' ? held : held.id)

export function createBilling({
  settings,
  baseURL,
  stripeApi,
  now = () => new Date(),
  priceTimeoutMs = defaultPriceTimeoutMs,
  checkoutWaitMs = defaultCheckoutWaitMs,
}: {
  settings: BillingSettings
  /** The API's own origin, which Stripe's page returns to. */
  baseURL: string
  stripeApi?: StripeApi
  /**
   * The clock a failed price read's window and a block preview's proration date run on. Unset,
   * system time.
   */
  now?: () => Date
  /** The deadline of one price read, in milliseconds. Unset, 3 seconds. */
  priceTimeoutMs?: number
  /** How long a Checkout waits for the user's one before it, in milliseconds. Unset, 10 seconds. */
  checkoutWaitMs?: number
}): Billing {
  const stripe = new Stripe(
    settings.secretKey,
    stripeApi && {
      host: stripeApi.host,
      port: stripeApi.port,
      protocol: stripeApi.protocol,
      // Local fake Stripe needs no exponential-backoff retries; production keeps stripe-node defaults.
      maxNetworkRetries: 0,
    },
  )
  const settingsPage = new URL(`${webAppPath}/settings`, baseURL).href

  // docs.stripe.com/api/prices/object and /api/prices/update, checked 2026-11-19: `unit_amount` is
  // the amount in the currency's smallest unit, null unless `billing_scheme` is `per_unit`, and
  // `currency` is the lowercase ISO code. Neither can be updated on a price, and a new price takes
  // a new ID, which a changed STRIPE_PRICE_* setting brings with a restart, so a read stays right
  // for the process.
  async function readPrice(plan: Plan): Promise<PlanPrice> {
    // A deadline of its own and no retry, so a slow Stripe costs one deadline and no more: the
    // per-request `timeout` and `maxNetworkRetries` of stripe-node 23.1.0's `RequestOptions`, which
    // otherwise default to 80 seconds and 2 retries.
    const price = await stripe.prices.retrieve(
      settings.prices[plan],
      {},
      { timeout: priceTimeoutMs, maxNetworkRetries: 0 },
    )
    if (price.unit_amount === null) {
      throw new Error(`Stripe's ${plan} price has no unit_amount, so no single amount`)
    }
    return { amount: price.unit_amount, currency: price.currency }
  }
  let prices: Promise<Record<Plan, PlanPrice> | null> | null = null
  let failedAt: number | null = null
  let portalConfiguration: Promise<string> | null = null

  /** The subscription as Stripe holds it, with its one item, which it always carries. */
  async function itemOf(subscriptionId: string) {
    const subscription = await stripe.subscriptions.retrieve(subscriptionId)
    const [item] = subscription.items.data
    if (!item) throw new Error(`Stripe's subscription ${subscriptionId} carries no item`)
    return { subscription, item, quantity: item.quantity ?? 1 }
  }

  /**
   * The subscription's one item as Stripe holds it: its ID, its quantity, its own price and plan,
   * and the end of its paid period, on the item since API version 2025-03-31.basil
   * (docs.stripe.com/api/subscription_items/object, read 2026-11-27).
   */
  async function blockOf(subscriptionId: string) {
    const { subscription, item, quantity } = await itemOf(subscriptionId)
    const { price } = item
    if (price.unit_amount === null) {
      throw new Error(`The price of subscription ${subscriptionId} has no unit_amount`)
    }
    const plan = planOfPrice(price)
    if (plan === null) {
      throw new Error(
        `The price of subscription ${subscriptionId} bills neither monthly nor yearly`,
      )
    }
    const { schedule } = subscription
    return {
      itemId: item.id,
      quantity,
      plan,
      priceId: price.id,
      price: { amount: price.unit_amount, currency: price.currency },
      periodStart: item.current_period_start,
      periodEnd: new Date(item.current_period_end * 1000),
      // docs.stripe.com/api/subscriptions/object, read 2026-11-27: the ID of the schedule attached
      // to the subscription, or null.
      schedule: schedule && idOf(schedule),
      // The same object, and stripe-node 23.1.0's types at 2026-10-28.endive: whether it is set to
      // cancel at the end of the period, as the Customer Portal's cancel sets it, or at a date.
      cancelling: subscription.cancel_at_period_end || subscription.cancel_at !== null,
    }
  }

  // docs.stripe.com/api/subscription_schedules/object and /release, read 2026-11-27: a release
  // "will stop scheduling of its phases, but leave any existing subscription in place", while the
  // schedule is `not_started` or `active`. With `end_behavior=release` a removal's schedule stays
  // attached through the whole of its last phase, in which the Customer Portal can neither cancel
  // nor switch plans (#18), so Stillstats releases it once that phase has started. The marker is
  // on the schedule's own metadata, set by the phases' update, so a schedule Stillstats did not
  // make, or one whose phases are not set yet, is never released here.
  function isFinishedRemoval(schedule: Stripe.SubscriptionSchedule): boolean {
    const last = schedule.phases.at(-1)
    return (
      schedule.metadata?.[removalMetadataKey] === 'true' &&
      schedule.status === 'active' &&
      last !== undefined &&
      schedule.current_phase?.start_date === last.start_date
    )
  }

  /**
   * The second Stripe answered, by its own clock, which its events are stamped with: the answer's
   * Date header (RFC 9110, 6.6.1). Stripe documents none, so without a readable one it is this
   * process's clock.
   */
  function answeredAt({ lastResponse }: Stripe.Response<unknown>): Date {
    const stamped = Date.parse(lastResponse.headers.date ?? '')
    const at = Number.isNaN(stamped) ? now().getTime() : stamped
    return new Date(Math.floor(at / 1000) * 1000)
  }

  async function releaseIfFinished(schedule: Stripe.SubscriptionSchedule): Promise<boolean> {
    if (!isFinishedRemoval(schedule)) return false
    await stripe.subscriptionSchedules.release(schedule.id)
    return true
  }

  async function releaseFinishedRemoval(scheduleId: string): Promise<boolean> {
    return releaseIfFinished(await stripe.subscriptionSchedules.retrieve(scheduleId))
  }

  function isEnded({ status }: Stripe.SubscriptionSchedule): boolean {
    return status === 'released' || status === 'completed'
  }

  /**
   * Whether the schedule a subscription was read with leaves it free to change: a finished removal,
   * released here, or one released or completed since that read, by the webhook say.
   */
  async function clearSchedule(scheduleId: string): Promise<boolean> {
    const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId)
    if (isEnded(schedule)) return true
    return releaseIfFinished(schedule).catch(async (error: unknown) => {
      const latest = await stripe.subscriptionSchedules.retrieve(scheduleId).catch(() => null)
      if (latest && isEnded(latest)) return true
      throw error
    })
  }

  // docs.stripe.com/api/subscription_schedules/release, read 2026-11-27: a release is allowed
  // while the schedule is `not_started` or `active`.
  const isLive = ({ status }: Stripe.SubscriptionSchedule) =>
    status === 'not_started' || status === 'active'

  // A schedule released already, or ended, is left as it is.
  async function releaseRemoval(scheduleId: string): Promise<void> {
    const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId)
    if (isLive(schedule)) {
      await stripe.subscriptionSchedules.release(scheduleId)
    }
  }

  /**
   * Whether a removal's schedule that is released already was released after its cut. Its
   * `released_at` (docs.stripe.com/api/subscription_schedules/object, read 2026-11-28) falls in its
   * last phase then, where a keep released before the period end has one before that phase starts.
   * Stripe can enter the phase a moment after its start, and a release in between leaves the
   * quantity whole for good, so the subscription's own quantity says whether the cut was made.
   */
  async function wasReleasedAfterCut(schedule: Stripe.SubscriptionSchedule): Promise<boolean> {
    const last = schedule.phases.at(-1)
    if (
      schedule.metadata?.[removalMetadataKey] !== 'true' ||
      schedule.status !== 'released' ||
      last === undefined ||
      schedule.released_at === null ||
      schedule.released_at < last.start_date
    ) {
      return false
    }
    const released = schedule.released_subscription
    const cutTo = last.items[0]?.quantity ?? 1
    return released === null || (await itemOf(released)).quantity <= cutTo
  }

  async function releasedRemovalOf(scheduleId: string): Promise<ReleasedRemoval | null> {
    const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId)
    if (schedule.status !== 'released' || (await wasReleasedAfterCut(schedule))) return null
    return { schedule: scheduleId, subscription: schedule.released_subscription }
  }

  // A removal's schedule stays `active` through its last phase, so a release would still succeed
  // after Stripe cut the quantity, and the cut's event, recorded later, would find no chosen
  // channel and drop the newest picks instead. The cut can be made at any moment up to the release,
  // and a finished removal can be released already, by an earlier event or an add, before its cut's
  // event is recorded, so the schedule is read as it ends up. Another keep or event can release it
  // first, which Stripe answers with an error.
  async function keepBlock(scheduleId: string): Promise<'kept' | 'block_ended'> {
    let schedule = await stripe.subscriptionSchedules.retrieve(scheduleId)
    if (isFinishedRemoval(schedule)) return 'block_ended'
    if (isLive(schedule)) {
      schedule = await stripe.subscriptionSchedules.release(scheduleId).catch(async (error) => {
        const latest = await stripe.subscriptionSchedules.retrieve(scheduleId).catch(() => null)
        if (latest && !isLive(latest)) return latest
        throw error
      })
    }
    return (await wasReleasedAfterCut(schedule)) ? 'block_ended' : 'kept'
  }

  /**
   * The settings of a schedule's phase that an update must pass again, for the phase and for its
   * item. docs.stripe.com/billing/subscriptions/subscription-schedules, read 2026-12-27: "Any
   * parameters that were previously set are unset for the existing phase unless you pass those in",
   * and its table of what a schedule copies names these as the ones its `default_settings` do not
   * hold for a phase that leaves them out. Those it holds are left to it. Empty for a phase that
   * sets none.
   */
  function settingsOf(phase: Stripe.SubscriptionSchedule.Phase) {
    const discountsOf = (held: Pick<PhaseDiscount, DiscountSource>[] | null) => {
      const discounts = (held ?? []).flatMap(
        ({ discount, promotion_code: code, coupon }): Partial<Record<DiscountSource, string>>[] => {
          if (discount) return [{ discount: idOf(discount) }]
          if (code) return [{ promotion_code: idOf(code) }]
          return coupon ? [{ coupon: idOf(coupon) }] : []
        },
      )
      return discounts.length > 0 ? { discounts } : {}
    }
    const [item] = phase.items
    return {
      phase: {
        ...discountsOf(phase.discounts),
        ...(phase.default_tax_rates?.length
          ? { default_tax_rates: phase.default_tax_rates.map(idOf) }
          : {}),
      },
      item: {
        ...discountsOf(item?.discounts ?? null),
        ...(item?.tax_rates?.length ? { tax_rates: item.tax_rates.map(idOf) } : {}),
      },
    }
  }

  /**
   * The subscription's block as a removal reads it, or why it takes none: one block, or a
   * schedule attached that is not a finished removal of Stillstats', which is released first.
   */
  async function removableBlockOf(subscriptionId: string) {
    const block = await blockOf(subscriptionId)
    if (block.schedule !== null && !(await clearSchedule(block.schedule))) {
      return { kind: 'removal_pending' } as const
    }
    if (block.quantity <= 1) return { kind: 'last_block' } as const
    // docs.stripe.com/api/subscription_schedules/create, read 2026-11-27: a schedule made from the
    // subscription is "set to auto-renew", and the docs say nothing of a pending cancellation, so
    // a subscription set to cancel takes no removal, whose schedule could renew it.
    if (block.cancelling) return { kind: 'cancellation_pending' } as const
    return { kind: 'block', block } as const
  }

  /**
   * What became of an add Stripe holds as a pending update, read from its invoice now rather than
   * from the update's answer, which a retried key replays as it was. docs.stripe.com/billing/
   * subscriptions/pending-updates and /overview, "Payment statuses", read 2026-11-28: a pending
   * update "doesn't always mean that the payment failed", so the invoice's PaymentIntent says why:
   * `requires_payment_method` for a card error such as a decline, `requires_action` for a payment
   * the customer must authenticate. A decline voids the invoice at once, since "To cancel a
   * pending update, you need to void the invoice the update created", so it is never paid later
   * for a block the user was told was not added; the same confirm sent twice can void it between
   * two reads here, which is the same decline. A void that fails otherwise throws, and Stripe
   * voids the invoice itself once the update expires, within 23 hours. One that needs action keeps
   * the invoice, which the user pays on its hosted page, and the webhook records the raise once
   * Stripe applies it. Any other payment state throws, and voids nothing.
   */
  async function pendingAddOf(subscription: Stripe.Subscription) {
    const { latest_invoice: latest } = subscription
    const invoiceId = latest && idOf(latest)
    if (!invoiceId) {
      throw new Error(`Stripe's pending update of ${subscription.id} names no invoice`)
    }
    const invoice = await stripe.invoices.retrieve(invoiceId, { expand: ['payments'] })
    if (invoice.status === 'void') return { kind: 'payment_declined' } as const
    const payment = invoice.payments?.data.find(
      ({ payment }) => payment.type === 'payment_intent' && payment.payment_intent,
    )?.payment.payment_intent
    const paymentIntentId = payment && idOf(payment)
    if (!paymentIntentId) {
      throw new Error(`The invoice ${invoiceId} of a pending add names no PaymentIntent`)
    }
    const { status } = await stripe.paymentIntents.retrieve(paymentIntentId)
    if (status === 'requires_action') {
      if (!invoice.hosted_invoice_url) {
        throw new Error(`The invoice ${invoiceId} that needs action has no hosted page`)
      }
      return { kind: 'payment_action_required', url: invoice.hosted_invoice_url } as const
    }
    const voidedSince = async () => (await stripe.invoices.retrieve(invoiceId)).status === 'void'
    if (status === 'requires_payment_method') {
      await stripe.invoices.voidInvoice(invoiceId).catch(async (error: unknown) => {
        if (!(await voidedSince().catch(() => false))) throw error
      })
      return { kind: 'payment_declined' } as const
    }
    if (status === 'canceled' && (await voidedSince())) return { kind: 'payment_declined' } as const
    throw new Error(`The invoice ${invoiceId} of a pending add has a PaymentIntent ${status}`)
  }

  /**
   * Stillstats' own Customer Portal configuration, made through the API since the dashboard cannot
   * set `billing_cycle_anchor` (#18): the active one whose metadata carries the marker, updated to
   * these settings, or a new one. Answers its ID.
   */
  async function ensurePortalConfiguration(): Promise<string> {
    const [monthly, annual] = await Promise.all([
      stripe.prices.retrieve(settings.prices.monthly),
      stripe.prices.retrieve(settings.prices.annual),
    ])
    const product = idOf(monthly.product)
    if (idOf(annual.product) !== product) {
      throw new Error("Stripe's monthly and annual prices are not of one product")
    }
    // docs.stripe.com/api/customer_portal/configurations/create and /update, read 2026-11-27,
    // with stripe-node 23.1.0's types at 2026-10-28.endive, and the #18 spike (comments 3 and 4):
    //   - The card, the invoices and a cancellation at period end stay the owner's.
    //   - A plan switch is a change of price alone: `default_allowed_updates` leaves out
    //     `quantity`, and the product's `adjustable_quantity` is off, without which the product
    //     still lets the quantity change. The number of blocks changes only in Stillstats.
    //   - `always_invoice` with `billing_cycle_anchor=now` is the one pair that charged a monthly
    //     to annual switch at once and for a full year.
    const features = {
      payment_method_update: { enabled: true },
      invoice_history: { enabled: true },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ['price'],
        products: [
          {
            product,
            prices: [settings.prices.monthly, settings.prices.annual],
            adjustable_quantity: { enabled: false },
          },
        ],
        proration_behavior: 'always_invoice',
        billing_cycle_anchor: 'now',
      },
    } satisfies Stripe.BillingPortal.ConfigurationCreateParams.Features
    const metadata = { [portalMetadataKey]: 'true' }
    const listed = await stripe.billingPortal.configurations.list({ active: true, limit: 100 })
    const own = listed.data.find((each) => each.metadata?.[portalMetadataKey] === 'true')
    const configuration = own
      ? await stripe.billingPortal.configurations.update(own.id, { features })
      : await stripe.billingPortal.configurations.create({ features, metadata })
    return configuration.id
  }

  /** The live subscription a completed session's payment made; null for any other session. */
  function subscriptionPaidBy(session: Stripe.Checkout.Session): Stripe.Subscription | null {
    const { status, subscription } = session
    if (status !== 'complete' || subscription === null) return null
    if (typeof subscription === 'string') {
      throw new Error(`Stripe answered the Checkout Session ${session.id} without its subscription`)
    }
    return endedStatuses.includes(subscription.status) ? null : subscription
  }

  /**
   * Closes the open session, and answers the live subscription of one the user paid meanwhile.
   * docs.stripe.com/api/checkout/sessions/expire, read 2026-12-27: only an open session expires, and
   * no one can complete it after. So a refused expiry is read again, and one still open, or that
   * cannot be read, throws the refusal.
   */
  async function closeCheckout(sessionId: string): Promise<Stripe.Subscription | null> {
    try {
      await stripe.checkout.sessions.expire(sessionId)
      return null
    } catch (error) {
      const session = await stripe.checkout.sessions
        .retrieve(sessionId, { expand: ['subscription'] })
        .catch(() => {
          throw error
        })
      if (session.status === 'open') throw error
      return subscriptionPaidBy(session)
    }
  }

  /**
   * The user's Pro Checkout Sessions. Read from Stripe and stored nowhere:
   * docs.stripe.com/search, read 2026-12-27, names the list APIs for "read-after-write flows that
   * require immediate data availability", so of two requests at the same moment, the one whose
   * session came last always finds the other's.
   */
  async function checkoutsOf(userId: string): Promise<Stripe.Checkout.Session[]> {
    const sessions: Stripe.Checkout.Session[] = []
    for await (const session of stripe.checkout.sessions.list({
      created: { gte: Math.floor((now().getTime() - checkoutWindowMs) / 1000) },
      limit: 100,
      expand: ['data.subscription'],
    })) {
      if (session.metadata?.[userMetadataKey] === userId) sessions.push(session)
    }
    return sessions
  }

  /**
   * The user's live Pro subscriptions, however long ago they paid. docs.stripe.com/search, read
   * 2026-12-27: a payment of the last minute, or of the last hour in an outage, may be missing, and
   * `checkoutsOf` finds that one. An incomplete one is left out: it is an open session's, which ends
   * it when it closes, or a completed one's, which `checkoutsOf` finds.
   */
  async function liveSubscriptionsOf(userId: string): Promise<Stripe.Subscription[]> {
    const live: Stripe.Subscription[] = []
    for await (const subscription of stripe.subscriptions.search({
      query: `metadata['${userMetadataKey}']:'${userId}'`,
      limit: 100,
    })) {
      const { status } = subscription
      if (status !== 'incomplete' && !endedStatuses.includes(status)) live.push(subscription)
    }
    return live
  }

  // The last start each user has asked for, so two of one user never run at once in this process and
  // close each other's session. Two processes, as during a deploy, still leave at most one open.
  const starts = new Map<string, Promise<unknown>>()
  // The start of each user that may close sessions: one that ran past the wait loses it to the next.
  const running = new Map<string, symbol>()

  async function inTurn<T>(
    userId: string,
    start: (mayClose: () => boolean) => Promise<T>,
  ): Promise<T> {
    const own = Symbol(userId)
    const earlier = starts.get(userId)?.catch(() => {})
    const waited = earlier && Promise.race([earlier, delay(checkoutWaitMs, null, { ref: false })])
    const turn = (waited ?? Promise.resolve()).then(() => {
      running.set(userId, own)
      return start(() => running.get(userId) === own)
    })
    starts.set(userId, turn)
    try {
      return await turn
    } finally {
      if (starts.get(userId) === turn) starts.delete(userId)
      if (running.get(userId) === own) running.delete(userId)
    }
  }

  return {
    settings,
    startCheckout: ({ userId, plan, customerId }) =>
      inTurn(userId, async (mayClose) => {
        const metadata = { [userMetadataKey]: userId, plan }
        // Managed Payments' parameters, from docs.stripe.com/payments/managed-payments/set-up and
        // /update-checkout, checked 2026-11-17. It refuses a session that also sets automatic_tax,
        // tax_id_collection, payment_method_types, payment_method_options,
        // payment_method_configuration, subscription_data.default_tax_rates or invoice_settings,
        // invoice_creation, shipping or any Connect parameter, so none of them is set here. No email
        // or name: Stripe's page asks for them.
        const created = await stripe.checkout.sessions.create({
          mode: 'subscription',
          // One block: a user buys their first block here, and changes the count in the app.
          line_items: [{ price: settings.prices[plan], quantity: 1 }],
          managed_payments: { enabled: true },
          client_reference_id: userId,
          metadata,
          subscription_data: { metadata },
          ...(customerId !== null && { customer: customerId }),
          success_url: settingsPage,
          cancel_url: settingsPage,
        })
        const [sessions, live] = await Promise.all([
          checkoutsOf(userId),
          liveSubscriptionsOf(userId),
        ])
        const paid = [...live, ...sessions.map(subscriptionPaidBy)]
        // The list of a start that lost its turn can hold the session of the one that took over.
        const others = mayClose() ? sessions.filter(({ id }) => id !== created.id) : []
        for (const session of others) {
          if (session.status === 'open') paid.push(await closeCheckout(session.id))
        }
        const subscriptions = paid.filter((subscription) => subscription !== null)
        if (subscriptions.length > 0) {
          await closeCheckout(created.id)
          return { kind: 'already_subscribed', subscriptions }
        }
        if (!mayClose()) {
          await closeCheckout(created.id)
          throw new Error('A later Checkout of the same user took over')
        }
        if (!created.url) throw new Error('Stripe answered a Checkout Session with no URL')
        return { kind: 'open', url: created.url }
      }),
    async endAccount(userId, pend, reportFailure) {
      // In turn, so a Checkout this process is still opening for the user is closed too. One another
      // process opens after the list is read is only the webhook's to report, once it is paid.
      const ended = inTurn(userId, async () => {
        for (const session of await checkoutsOf(userId)) {
          try {
            const paid =
              session.status === 'open'
                ? await closeCheckout(session.id)
                : subscriptionPaidBy(session)
            if (paid) await pend(paid.id)
          } catch (error) {
            reportFailure(error)
          }
        }
      }).catch(reportFailure)
      await Promise.race([ended, delay(checkoutWaitMs, undefined, { ref: false })])
    },
    async openPortal({ customerId }) {
      // docs.stripe.com/api/customer_portal/sessions/create, checked 2026-11-17, and `configuration`
      // 2026-11-27: the session opens on Stillstats' own configuration, never the account's
      // default, whose quantity control the dashboard cannot be trusted to keep off. Under
      // Managed Payments the Portal is where the card changes, since the API may not update a
      // subscription's payment method.
      portalConfiguration ??= ensurePortalConfiguration().catch((error: unknown) => {
        portalConfiguration = null
        throw error
      })
      const configuration = await portalConfiguration
      const session = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: settingsPage,
        configuration,
      })
      if (!session.url) throw new Error('Stripe answered a Customer Portal session with no URL')
      return session.url
    },
    async previewBlock({ subscriptionId }) {
      const block = await blockOf(subscriptionId)
      // A finished removal is left for the add to release: a preview changes nothing at Stripe.
      if (block.schedule !== null) {
        const schedule = await stripe.subscriptionSchedules.retrieve(block.schedule)
        if (!isEnded(schedule) && !isFinishedRemoval(schedule)) return { kind: 'removal_pending' }
      }
      const blocks = block.quantity + 1
      // docs.stripe.com/api/invoices/create_preview, read 2026-11-27, and the #18 spike: the
      // preview of the next invoice with the item at one block more and `create_prorations`
      // carries the proration lines the raise would make, which Stripe names as the lines whose
      // `parent.subscription_item_details.proration` is true, and the add's `always_invoice`
      // invoices those lines at once. `GET /v1/invoices/upcoming` is gone at 2026-10-28.endive.
      // The preview also shows every pending invoice item, which the add's invoice leaves out
      // ("Existing pending invoice items", docs.stripe.com/billing/subscriptions/pending-updates,
      // read 2026-11-28), so only the lines whose period starts at the preview's own
      // `proration_date` are this add's (docs.stripe.com/billing/subscriptions/prorations,
      // "Preview a proration", read 2026-11-27). The add sends the same date back, "To ensure that
      // the actual proration is calculated exactly the same as the previewed proration"
      // (create_preview, read 2026-11-28).
      const prorationDate = Math.floor(now().getTime() / 1000)
      const preview = await stripe.invoices.createPreview({
        subscription: subscriptionId,
        subscription_details: {
          items: [{ id: block.itemId, quantity: blocks }],
          proration_behavior: 'create_prorations',
          proration_date: prorationDate,
        },
      })
      const prorated = preview.lines.data
        .filter(
          (line) =>
            line.parent?.subscription_item_details?.proration === true &&
            line.period.start === prorationDate,
        )
        .reduce((sum, line) => sum + line.amount, 0)
      return {
        kind: 'preview',
        blocks,
        plan: block.plan,
        price: block.price,
        prorated: { amount: prorated, currency: preview.currency },
        prorationDate,
        periodEnd: block.periodEnd,
      }
    },
    async addBlock({ subscriptionId, blocks, prorationDate }) {
      const block = await blockOf(subscriptionId)
      // docs.stripe.com/billing/subscriptions/subscription-schedules, "Subscription updates when a
      // schedule is attached", read 2026-11-27: a direct update "might be overwritten by the
      // subscription schedule when the next phase is entered", so no block is added while a
      // removal is pending. A finished one is released first.
      if (block.schedule !== null && !(await clearSchedule(block.schedule))) {
        return { kind: 'removal_pending' }
      }
      if (blocks !== block.quantity + 1) return { kind: 'blocks_changed' }
      if (prorationDate > Math.floor(now().getTime() / 1000) || prorationDate < block.periodStart) {
        return { kind: 'preview_expired' }
      }
      // docs.stripe.com/api/subscriptions/update, read 2026-11-28: "If you want to charge for an
      // upgrade immediately, pass proration_behavior as always_invoice", and with
      // `pending_if_incomplete` "If payment fails, Stripe creates a pending update, which applies
      // only if the payment eventually succeeds". Managed Payments allows `payment_behavior` on an
      // update (its changelog, 2026-02-09), and allowed an immediate charge in the #18 spike. A
      // charge on the next invoice instead would give an annual plan's block months for free. The
      // subscription, the preview's proration date and the count name one confirm, so a retry of
      // it, a network retry of stripe-node's included, is answered from Stripe's first, and an add
      // again after a decline, from a new preview, is a new attempt.
      const subscription = await stripe.subscriptions
        .update(
          subscriptionId,
          {
            items: [{ id: block.itemId, quantity: blocks }],
            proration_behavior: 'always_invoice',
            proration_date: prorationDate,
            payment_behavior: 'pending_if_incomplete',
          },
          { idempotencyKey: `add-block-${subscriptionId}-${prorationDate}-${blocks}` },
        )
        .catch((error: unknown) => {
          // docs.stripe.com/error-codes, /error-low-level and /rate-limits, read 2026-12-27: Stripe
          // answers 409 to a key another request still runs under, here the same confirm sent
          // twice, and 429 `lock_timeout` while another request holds the subscription, here a
          // confirm of another preview. It ran neither, and the other request settles the price.
          const busy = ['idempotency_key_in_use', 'lock_timeout']
          if (error instanceof Stripe.errors.StripeError && busy.includes(error.code ?? '')) {
            return null
          }
          throw error
        })
      if (subscription === null) return { kind: 'preview_expired' }
      if (subscription.pending_update !== null) return pendingAddOf(subscription)
      if (subscription.lastResponse.headers['idempotent-replayed'] !== 'true') {
        return { kind: 'added', subscription, at: answeredAt(subscription) }
      }
      // docs.stripe.com/error-low-level, read 2026-12-27: the header marks an earlier request's
      // answer, whose subscription can be older than what the webhook has recorded since.
      const current = await stripe.subscriptions.retrieve(subscriptionId)
      if (current.status !== 'active' && current.status !== 'past_due') {
        return { kind: 'blocks_changed' }
      }
      return { kind: 'added', subscription: current, at: answeredAt(current) }
    },
    async previewRemoval({ subscriptionId }) {
      const removable = await removableBlockOf(subscriptionId)
      if (removable.kind !== 'block') return removable
      const { block } = removable
      return {
        kind: 'preview',
        blocks: block.quantity - 1,
        periodEnd: block.periodEnd,
        plan: block.plan,
      }
    },
    async removeBlock({ subscriptionId, blocks }, reportLeft) {
      const removable = await removableBlockOf(subscriptionId)
      if (removable.kind !== 'block') return removable
      const { block } = removable
      if (blocks !== block.quantity - 1) return { kind: 'blocks_changed' }
      // docs.stripe.com/api/subscription_schedules/create and /update, read 2026-11-27, and the
      // #18 spike (comment 2): `from_subscription` takes no other parameter, so the schedule is
      // made from it alone, then updated with phase 0 copied back at the current quantity and
      // phase 1 at one block less, with `proration_behavior=none`; the renewal invoice then bills
      // the lower quantity with no proration line. Phase 1 lasts one period of the plan, and
      // `end_behavior=release` leaves the subscription running after it. The phases set no
      // metadata, so the subscription keeps `stillstats_user_id` ("Use phase metadata", same
      // docs). Both keep the subscription's own discounts and tax rates, and phase 0 a trial that
      // still runs. Each call carries a key made for this confirm, so stripe-node's retry of it is
      // answered from Stripe's first, and a removal made again after "Keep the block" in the same
      // period is never answered from the first one's. A second confirm is refused by the pending
      // check, and by Stripe, which attaches one schedule to a subscription.
      const confirm = randomUUID()
      const created = await stripe.subscriptionSchedules.create(
        { from_subscription: subscriptionId },
        { idempotencyKey: `remove-block-${confirm}` },
      )
      // A schedule left with its one phase would block the Portal's cancel and change nothing, and
      // carries no marker, so a failed release is reported with its ID.
      const releaseCreated = () =>
        stripe.subscriptionSchedules
          .release(created.id)
          .catch((releaseError: unknown) =>
            reportLeft({ schedule: created.id, error: releaseError }),
          )
      const [current] = created.phases
      const [held] = current?.items ?? []
      // The subscription as the schedule took it: a block added or a plan switched since the read
      // above would be undone by the phases below, with no credit.
      if (held && ((held.quantity ?? 1) !== block.quantity || idOf(held.price) !== block.priceId)) {
        await releaseCreated()
        return { kind: 'blocks_changed' }
      }
      try {
        if (!current) throw new Error(`Stripe's schedule ${created.id} carries no phase`)
        const kept = settingsOf(current)
        const { trial_end: trialEnd } = current
        const stripeNow = answeredAt(created).getTime()
        await stripe.subscriptionSchedules.update(
          created.id,
          {
            metadata: { [removalMetadataKey]: 'true' },
            end_behavior: 'release',
            proration_behavior: 'none',
            phases: [
              {
                start_date: current.start_date,
                end_date: current.end_date,
                items: [{ price: block.priceId, quantity: block.quantity, ...kept.item }],
                ...kept.phase,
                ...(trialEnd !== null && trialEnd * 1000 > stripeNow && { trial_end: trialEnd }),
              },
              {
                items: [{ price: block.priceId, quantity: blocks, ...kept.item }],
                ...kept.phase,
                duration: { interval: block.plan === 'annual' ? 'year' : 'month' },
                proration_behavior: 'none',
              },
            ],
          },
          { idempotencyKey: `remove-block-phases-${confirm}` },
        )
      } catch (error) {
        await releaseCreated()
        throw error
      }
      return { kind: 'scheduled', schedule: created.id, periodEnd: block.periodEnd }
    },
    keepBlock: ({ scheduleId }) => keepBlock(scheduleId),
    async abandonRemoval({ scheduleId }, reportLeft) {
      await releaseRemoval(scheduleId).catch((error: unknown) =>
        reportLeft({ schedule: scheduleId, error }),
      )
    },
    releaseFinishedRemoval,
    releasedRemovalOf,
    readSubscription: (subscriptionId) => stripe.subscriptions.retrieve(subscriptionId),
    async isSubscriptionLive(subscriptionId) {
      // docs.stripe.com/api/subscriptions/retrieve, read 2026-12-27: GET /v1/subscriptions/:id
      // gives the current status, even when the event names a Checkout Session.
      const { status } = await stripe.subscriptions.retrieve(subscriptionId)
      return !endedStatuses.includes(status)
    },
    readPrices(report) {
      if (failedAt !== null && now().getTime() - failedAt < priceFailureMs) {
        return Promise.resolve(null)
      }
      // One read for calls that arrive together, so a failure reports once. A success stays for
      // the process; a failure clears the read and starts its window.
      prices ??= Promise.all([readPrice('monthly'), readPrice('annual')]).then(
        ([monthly, annual]) => {
          failedAt = null
          return { monthly, annual }
        },
        (error: unknown) => {
          failedAt = now().getTime()
          prices = null
          report(error)
          return null
        },
      )
      return prices
    },
  }
}
