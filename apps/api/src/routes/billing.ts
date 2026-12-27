import {
  type BlockAddAnswer,
  type BlockPreviewAnswer,
  type BlockRemovalPreviewAnswer,
  billingPlans,
  type CheckoutStartAnswer,
  type EntitlementsAnswer,
  type ErrorAnswer,
  type PaymentActionRequiredAnswer,
  type PortalStartAnswer,
} from '@creator-analytics/api-types'
import { isInternalId, type Scoped } from '@creator-analytics/database'
import {
  blockRemovalOf,
  blockSubscriptionOf,
  cancelBlockRemoval,
  entitlementOf,
  heldChannelsOf,
  paidStatuses,
  pickProChannel,
  portalCustomerOf,
  proAccountOf,
  recordSubscription,
  scheduleBlockRemoval,
  stripeCustomerOf,
  unpickProChannel,
} from '@creator-analytics/entitlements'
import type { Context, Hono } from 'hono'
import type { ApiDependencies } from '../app.ts'
import type { LeftSchedule } from '../billing.ts'
import { channelIdOf, refuse, type SignedIn } from '../signed-in.ts'
import { subscriptionSnapshotOf } from '../stripe-events.ts'

/** The plan a Checkout request names, or undefined for a body that names none. */
async function requestedPlan(request: Request) {
  const body: unknown = await request.json().catch(() => null)
  const plan = typeof body === 'object' && body !== null && 'plan' in body ? body.plan : undefined
  return billingPlans.find((each) => each === plan)
}

/**
 * The add a confirm names: a positive integer `blocks` and an integer `prorationDate`, the
 * preview's; undefined for any other body.
 */
async function requestedAdd(request: Request) {
  const body: unknown = await request.json().catch(() => null)
  if (typeof body !== 'object' || body === null) return undefined
  const { blocks, prorationDate } = body as { blocks?: unknown; prorationDate?: unknown }
  if (typeof blocks !== 'number' || !Number.isInteger(blocks) || blocks < 1) return undefined
  if (typeof prorationDate !== 'number' || !Number.isInteger(prorationDate)) return undefined
  return { blocks, prorationDate }
}

/**
 * The removal a confirm names: a positive integer `blocks`, and `leaving`, an array of distinct
 * channel IDs; undefined for any other body.
 */
async function requestedRemoval(request: Request) {
  const body: unknown = await request.json().catch(() => null)
  if (typeof body !== 'object' || body === null) return undefined
  const { blocks, leaving } = body as { blocks?: unknown; leaving?: unknown }
  if (typeof blocks !== 'number' || !Number.isInteger(blocks) || blocks < 1) return undefined
  if (!Array.isArray(leaving)) return undefined
  const ids = leaving.filter((id): id is string => typeof id === 'string' && isInternalId(id))
  if (ids.length !== leaving.length || new Set(ids).size !== ids.length) return undefined
  return { blocks, leaving: ids }
}

/** Whether `chosen` is exactly the count of Pro picks that must leave, each one of them. */
function choiceHolds(chosen: string[], proPicks: string[], leave: number) {
  return chosen.length === leave && chosen.every((id) => proPicks.includes(id))
}

type Checked<T> =
  | { refusal: 'not_connected' | 'not_owner' | 'already_subscribed' | 'not_subscribed' }
  | T

/**
 * Whether the user may open Checkout: they own a channel, which only an owner may buy Pro for,
 * and hold no live subscription, which a second one would bill twice. Answers their customer, kept
 * from an ended subscription, so a return buys as the same customer.
 */
async function checkoutCheck(
  tx: Scoped<'user'>,
): Promise<Checked<{ customerId: string | null; checkedAt: Date }>> {
  const account = await proAccountOf(tx)
  if (account.ownedChannels.length === 0) return { refusal: 'not_owner' }
  if (account.subscribed) return { refusal: 'already_subscribed' }
  return { customerId: await stripeCustomerOf(tx), checkedAt: tx.now }
}

/** Whether the user may open the Customer Portal: they hold a live subscription. */
async function portalCheck(tx: Scoped<'user'>): Promise<Checked<{ customerId: string }>> {
  const customerId = await portalCustomerOf(tx)
  if (customerId === null) return { refusal: 'not_subscribed' }
  return { customerId }
}

/**
 * Whether the user holds the channel a route of the release before blocks names, and owns it, as
 * that route checked before it opened Checkout or the Portal for the channel.
 */
async function ownedChannelCheck(tx: Scoped<'user'>, channelId: string) {
  const held = (await heldChannelsOf(tx)).find((each) => each.channelId === channelId)
  if (!held) return { refusal: 'not_connected' } as const
  if (!held.owner) return { refusal: 'not_owner' } as const
  return null
}

/**
 * The user's Pro as Settings draws it: whether Pro is offered, their paid blocks, their grants and
 * slots in use,
 * whether they may start a Checkout or open the Customer Portal, and each channel they hold, its
 * tier, whether they own and picked it, and its purge date.
 */
export async function entitlementsAnswerOf(
  tx: Scoped<'user'>,
  billing: ApiDependencies['billing'],
): Promise<EntitlementsAnswer> {
  const account = await proAccountOf(tx)
  const canSubscribe =
    billing !== undefined && account.ownedChannels.length > 0 && !account.subscribed
  const canManage = billing !== undefined && account.subscribed
  const block = await blockSubscriptionOf(tx)
  const canAddBlock = billing !== undefined && block !== null && !block.removalPending
  const canRemoveBlock =
    billing !== undefined && block !== null && block.quantity >= 2 && !block.removalPending
  const endsAt = account.removal?.endsAt?.toISOString() ?? null
  const channels: EntitlementsAnswer['channels'] = []
  for (const { channelId, owner } of await heldChannelsOf(tx)) {
    const { tier, purgeDate } = await entitlementOf(tx, channelId)
    const picked = account.ownedChannels.some((each) => each.channelId === channelId && each.picked)
    channels.push({
      channelId,
      tier,
      owner,
      picked,
      purgeDate: purgeDate?.toISOString() ?? null,
      canSubscribe: canSubscribe && owner && tier === 'free',
      canManage: canManage && owner && tier === 'paid',
      leavesAt:
        account.removal &&
        account.ownedChannels.some((each) => each.channelId === channelId && each.leaving)
          ? endsAt
          : null,
    })
  }
  return {
    paidTierOffered: billing !== undefined,
    canSubscribe,
    canManage,
    canAddBlock,
    canRemoveBlock,
    removal: account.removal && { blocks: account.removal.blocks, endsAt },
    blocks: account.blocks,
    grants: account.grants.map(({ blocks, endsAt }) => ({
      blocks,
      endsAt: endsAt?.toISOString() ?? null,
    })),
    slotsInUse: account.slotsInUse,
    channels,
  }
}

/**
 * GET /api/me/entitlements: whether Pro is offered, the user's blocks and slots in use, whether
 * they may start a Checkout or open the Customer Portal, and each channel they hold, its tier,
 * whether they own and picked it, and its purge date.
 * POST /api/me/checkout: opens Stripe's Checkout for the user's Pro subscription, one block, and
 * answers its URL, which the web app goes to, as it goes to Google's consent. Only a user who owns
 * a channel may, and only without a live subscription, an ended one's subscribe-again included
 * (ADR 0022, ADR 0024). A user is left with one open Checkout, so two tabs never pay twice, and one
 * paid before its event landed is recorded at once and refused 409 `already_subscribed`
 * (stillstats#645).
 * POST /api/me/portal: opens Stripe's Customer Portal for the user's customer and answers its URL.
 * Only a user with a live subscription may: an ended one subscribes again through Checkout.
 * POST /api/channels/:channelId/checkout and /portal: the routes of the release before blocks,
 * kept for a tab opened before the deploy. Each checks the user holds and owns the channel, as it
 * did, then does what the user's route does.
 * GET /api/me/block-preview: what one more block costs, read from Stripe: the subscription's own
 * price, the prorated charge for the rest of the paid period, before tax, and the proration date.
 * POST /api/me/blocks `{ blocks, prorationDate }`: raises the user's subscription to the block
 * count the preview answered and charges the card at once, prorated from the preview's date
 * (stillstats#17), and once Stripe has applied the raise records its answer at once, so the new
 * slots fill and count before it answers `{ blocks }`. A charge that does not go through records
 * nothing: 402 `payment_declined` for a declined card, whose invoice is voided, and 402
 * `payment_action_required` with the invoice's hosted page as `url` for a payment the user must
 * authenticate, whose raise the webhook records once they pay. 409 `blocks_changed` for a count
 * other than one more than Stripe holds, or once Stripe answers that the subscription is no longer
 * paid, whose end it records, and 409 `preview_expired` for a proration date after now
 * or before the paid period, or a second confirm while Stripe still runs another. Both are only
 * for the user's own live paid subscription: a member of a paid channel holds none, and a user
 * without one is refused 409 `not_subscribed` and subscribes through Checkout instead
 * (stillstats#22).
 * GET /api/me/block-removal: what one block less means (stillstats#23): the blocks after it, the end
 * of the paid period, read from Stripe, when it takes effect, the user's Pro channels, the newest
 * picks first, and how many of them the slots left cannot hold. POST /api/me/block-removal
 * `{ blocks, leaving }`: cuts the subscription to that count at the period end, with no proration,
 * through a Stripe subscription schedule, and records the pending removal and the channels that
 * leave then, which must be exactly `leave` of the Pro channels (409 `picks_changed`); the blocks
 * stay usable until the cut. A record that fails after Stripe made the schedule, or that finds
 * the subscription no longer paid (409 `not_subscribed`), releases the schedule.
 * DELETE /api/me/block-removal: "Keep the block", which releases the schedule and clears the
 * pending removal (409 `no_removal` with none); one already released is cleared as it is, and
 * one whose cut Stripe has made, before its event is recorded, is refused 409 `block_ended`. The
 * last block is refused 409 `last_block`, and cancels in the Customer Portal; a second removal,
 * or an add, while one is pending 409 `removal_pending`; a removal of a subscription set to cancel
 * in the Portal 409 `cancellation_pending`. Each answers the entitlements answer but
 * the GET.
 * PUT /api/channels/:channelId/pro-pick: the owner picks the channel for one of their Pro slots;
 * 409 `no_free_slot` without a free slot of a live paid subscription, so a swap takes another
 * channel out first.
 * DELETE /api/channels/:channelId/pro-pick: the owner takes the channel out, which frees its slot
 * and, for a channel that was Pro, starts its 30 days to its purge date. Both answer 404
 * `not_connected` for a channel the user does not hold and 403 `not_owner` for one they do not
 * own, and otherwise the GET's answer after the change, so Settings redraws from it.
 * Without Pro's settings, every route but the answer answers 404 as an unknown route does, and no
 * one may subscribe, manage or pick.
 */
export function billingRoute(
  signedIn: Hono<SignedIn>,
  { billing, database, reporter }: Pick<ApiDependencies, 'billing' | 'database' | 'reporter'>,
): void {
  // A schedule a failed release left attached blocks the Portal's cancel until someone releases
  // it in Stripe's dashboard; this report is the only place that names it.
  const reportLeft = ({ schedule, error }: LeftSchedule) =>
    reporter.report({
      message: 'A block removal left its subscription schedule attached',
      context: { schedule },
      error,
    })

  signedIn.get('/me/entitlements', async (c) => {
    const answer = await database.asUser(c.get('user').id, (tx) =>
      entitlementsAnswerOf(tx, billing),
    )
    return c.json(answer satisfies EntitlementsAnswer)
  })

  async function startCheckout(c: Context<SignedIn>, channelId?: string) {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
    const plan = await requestedPlan(c.req.raw)
    if (!plan) return c.json({ error: 'invalid_plan' } satisfies ErrorAnswer, 400)
    const userId = c.get('user').id
    const checked = await database.asUser(userId, async (tx) => {
      const refused = channelId && (await ownedChannelCheck(tx, channelId))
      return refused || checkoutCheck(tx)
    })
    if ('refusal' in checked) return refuse(c, checked.refusal)
    // Outside the transaction, so a slow Stripe never holds one open.
    const started = await billing.startCheckout({ userId, plan, customerId: checked.customerId })
    if (started.kind === 'open') return c.json({ url: started.url } satisfies CheckoutStartAnswer)
    // Paid, and its event has not landed: stamped at creation first so late events of it, a
    // cancellation before the press included, still land. If a newer ended row refuses that, a
    // second pass stamps at the pre-Stripe check floored to the second, so changes from then on land.
    const { subscriptions } = started
    const withoutUser = new Set<string>()
    const recordAll = async (stamp: (subscription: (typeof subscriptions)[number]) => Date) => {
      for (const subscription of subscriptions) {
        const fields = subscriptionSnapshotOf(subscription, stamp(subscription))
        if (!fields) continue
        const outcome = await database.asAnonymous((tx) => recordSubscription(tx, fields))
        if (outcome === 'no_user') withoutUser.add(fields.subscription)
      }
    }
    await recordAll((subscription) => new Date(subscription.created * 1000))
    const subscribed = await database.asUser(
      userId,
      async (tx) => (await proAccountOf(tx)).subscribed,
    )
    if (!subscribed) {
      const at = new Date(Math.floor(checked.checkedAt.getTime() / 1000) * 1000)
      await recordAll(() => at)
    }
    // Reported as the webhook reports it, and never cancelled: only a deletion may cancel.
    for (const stripeObject of withoutUser) {
      reporter.report({
        message: 'A paid Stripe subscription names no user',
        context: { stripeObject },
      })
    }
    return refuse(c, 'already_subscribed')
  }

  async function openPortal(c: Context<SignedIn>, channelId?: string) {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
    const checked = await database.asUser(c.get('user').id, async (tx) => {
      const refused = channelId && (await ownedChannelCheck(tx, channelId))
      return refused || portalCheck(tx)
    })
    if ('refusal' in checked) return refuse(c, checked.refusal)
    // Outside the transaction, as the Checkout's.
    const url = await billing.openPortal({ customerId: checked.customerId })
    return c.json({ url } satisfies PortalStartAnswer)
  }

  signedIn.post('/me/checkout', (c) => startCheckout(c))
  signedIn.post('/me/portal', (c) => openPortal(c))

  signedIn.post('/channels/:channelId/checkout', (c) => {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
    const channelId = channelIdOf(c)
    if (!channelId) return refuse(c, 'not_connected')
    return startCheckout(c, channelId)
  })
  signedIn.post('/channels/:channelId/portal', (c) => {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
    const channelId = channelIdOf(c)
    if (!channelId) return refuse(c, 'not_connected')
    return openPortal(c, channelId)
  })

  async function changePick(c: Context<SignedIn>, change: typeof pickProChannel) {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
    const channelId = channelIdOf(c)
    if (!channelId) return refuse(c, 'not_connected')
    const answer = await database.asUser(c.get('user').id, async (tx) => {
      const changed = await change(tx, channelId)
      return changed.ok ? entitlementsAnswerOf(tx, billing) : changed
    })
    if ('refusal' in answer) return refuse(c, answer.refusal)
    return c.json(answer satisfies EntitlementsAnswer)
  }

  signedIn.get('/me/block-preview', async (c) => {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
    const block = await database.asUser(c.get('user').id, blockSubscriptionOf)
    if (!block) return refuse(c, 'not_subscribed')
    if (block.removalPending) return refuse(c, 'removal_pending')
    // Outside the transaction, as the Checkout's.
    const preview = await billing.previewBlock({ subscriptionId: block.subscription })
    return c.json({
      blocks: preview.blocks,
      plan: preview.plan,
      price: preview.price,
      prorated: preview.prorated,
      prorationDate: preview.prorationDate,
      periodEnd: preview.periodEnd.toISOString(),
    } satisfies BlockPreviewAnswer)
  })

  signedIn.post('/me/blocks', async (c) => {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
    const requested = await requestedAdd(c.req.raw)
    if (!requested) return c.json({ error: 'invalid_blocks' } satisfies ErrorAnswer, 400)
    const block = await database.asUser(c.get('user').id, blockSubscriptionOf)
    if (!block) return refuse(c, 'not_subscribed')
    // Refused from the stored removal, not Stripe's: an add after Stripe made the cut but before
    // its event is recorded would record the raise past that event, which then reads as stale and
    // leaves the removal stored for good.
    if (block.removalPending) return refuse(c, 'removal_pending')
    // Outside the transaction, as the Checkout's.
    const added = await billing.addBlock({ subscriptionId: block.subscription, ...requested })
    if (added.kind === 'payment_action_required') {
      const { kind: refusal, url } = added
      return c.json({ refusal, url } satisfies PaymentActionRequiredAnswer, 402)
    }
    if (added.kind !== 'added') return refuse(c, added.kind)
    // Stripe's answer, recorded now through the webhook's own write and its own reading of the
    // subscription, so the raise, the fill of the new slots and each newly Pro channel's history
    // download land before the answer. Stamped with the second Stripe answered, by Stripe's clock,
    // as its events are: the raise's own event then changes nothing, an earlier one at the old
    // quantity reads as older and takes nothing back, and a later one, a cancellation say, still
    // lands when this host's clock runs ahead (stillstats#40). Never before the news the row held
    // when Stripe was asked, which this answer follows even where its second reads as earlier.
    const at = new Date(Math.max(added.at.getTime(), block.updatedAt.getTime()))
    const recorded = await database.asAnonymous(async (tx) => {
      const fields = subscriptionSnapshotOf(added.subscription, at)
      if (!fields) throw new Error(`Stripe's answer to the add of a block is not a Stillstats one`)
      await recordSubscription(tx, fields)
      return fields
    })
    // Stripe answered that the subscription is no longer paid, so the record ended it, and no block
    // was added.
    if (recorded.status !== null && !paidStatuses.has(recorded.status)) {
      return refuse(c, 'blocks_changed')
    }
    return c.json({ blocks: recorded.quantity ?? requested.blocks } satisfies BlockAddAnswer)
  })

  signedIn.get('/me/block-removal', async (c) => {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
    const removal = await database.asUser(c.get('user').id, blockRemovalOf)
    if (!removal) return refuse(c, 'not_subscribed')
    if (removal.schedule !== null) return refuse(c, 'removal_pending')
    if (removal.quantity <= 1) return refuse(c, 'last_block')
    // Outside the transaction, as the Checkout's.
    const preview = await billing.previewRemoval({ subscriptionId: removal.subscription })
    if (preview.kind !== 'preview') return refuse(c, preview.kind)
    return c.json({
      blocks: preview.blocks,
      periodEnd: preview.periodEnd.toISOString(),
      leave: removal.leave,
      channels: removal.proPicks,
    } satisfies BlockRemovalPreviewAnswer)
  })

  signedIn.post('/me/block-removal', async (c) => {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
    const requested = await requestedRemoval(c.req.raw)
    if (!requested) return c.json({ error: 'invalid_removal' } satisfies ErrorAnswer, 400)
    const userId = c.get('user').id
    const removal = await database.asUser(userId, blockRemovalOf)
    if (!removal) return refuse(c, 'not_subscribed')
    if (removal.schedule !== null) return refuse(c, 'removal_pending')
    if (removal.quantity <= 1) return refuse(c, 'last_block')
    if (!choiceHolds(requested.leaving, removal.proPicks, removal.leave)) {
      return refuse(c, 'picks_changed')
    }
    // Outside the transaction, as the Checkout's. Stripe's change cannot roll back with a
    // transaction, so the record after it never refuses a channel.
    const scheduled = await billing.removeBlock(
      { subscriptionId: removal.subscription, blocks: requested.blocks },
      reportLeft,
    )
    if (scheduled.kind !== 'scheduled') return refuse(c, scheduled.kind)
    // A record that fails, or finds the subscription no longer paid, releases the schedule just
    // made, so none is left that Settings neither shows nor can undo, whose cut would then drop
    // the newest picks rather than the chosen ones. The record's failure is the one thrown.
    const abandon = () => billing.abandonRemoval({ scheduleId: scheduled.schedule }, reportLeft)
    let answer: EntitlementsAnswer | null
    try {
      answer = await database.asUser(userId, async (tx) => {
        const recorded = await scheduleBlockRemoval(tx, {
          schedule: scheduled.schedule,
          blocks: requested.blocks,
          leaving: requested.leaving,
        })
        return recorded ? entitlementsAnswerOf(tx, billing) : null
      })
    } catch (error) {
      await abandon()
      throw error
    }
    if (!answer) {
      await abandon()
      return refuse(c, 'not_subscribed')
    }
    return c.json(answer satisfies EntitlementsAnswer)
  })

  signedIn.delete('/me/block-removal', async (c) => {
    if (!billing) return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
    const userId = c.get('user').id
    const removal = await database.asUser(userId, blockRemovalOf)
    if (removal?.schedule == null) return refuse(c, 'no_removal')
    // Outside the transaction, as the Checkout's.
    if ((await billing.keepBlock({ scheduleId: removal.schedule })) === 'block_ended') {
      return refuse(c, 'block_ended')
    }
    const answer = await database.asUser(userId, async (tx) => {
      await cancelBlockRemoval(tx)
      return entitlementsAnswerOf(tx, billing)
    })
    return c.json(answer satisfies EntitlementsAnswer)
  })

  signedIn.put('/channels/:channelId/pro-pick', (c) => changePick(c, pickProChannel))
  signedIn.delete('/channels/:channelId/pro-pick', (c) => changePick(c, unpickProChannel))
}
