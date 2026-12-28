import { randomUUID } from 'node:crypto'
import {
  accountCancellations,
  type JobData,
  jobDataOf,
  memberships,
  proEnds,
  proGrants,
  proPicks,
  type Scoped,
  setting,
  type subscriptionPlans,
  userSubscriptions,
} from '@creator-analytics/database'
import { and, asc, desc, eq, notInArray, sql } from 'drizzle-orm'

export type Tier = 'free' | 'paid'

/**
 * What a channel may use under its current plan, and, for an ended channel, when its stored
 * history is deleted: a free channel whose purge date is ahead still reads its history and
 * downloads none (CONTEXT.md, Purge date).
 */
export interface Entitlement {
  tier: Tier
  /** The purge date of an ended channel, while it is ahead; null for any other channel. */
  purgeDate: Date | null
}

export type Plan = (typeof subscriptionPlans)[number]

// A failed payment changes nothing until Stripe's retries end the subscription (ADR 0022): Stripe
// holds it `past_due` while it retries. record_user_subscription and pro_state hold the same two
// (migration 0041).
export const paidStatuses = new Set(['active', 'past_due'])

// Stripe's two statuses of a subscription that will never charge again. Any other, `past_due`,
// `unpaid` or `incomplete` included, can still take a payment, so it is live: a second Checkout
// would bill twice, and an account deletion cancels it.
export const endedStatuses = ['canceled', 'incomplete_expired']

/** The slots of Pro each block gives, the one place the number is written in code (ADR 0024). */
export const slotsPerBlock = 4

/** The channel's own purge date, from its pro_ends row; null with no row or a cleared date. */
async function storedPurgeDateOf(
  tx: Scoped<'user' | 'channel'>,
  channelId: string,
  { lock = false } = {},
): Promise<Date | null> {
  const query = tx.sql
    .select({ purgeAfter: proEnds.purgeAfter })
    .from(proEnds)
    .where(eq(proEnds.channelId, channelId))
  const [ended] = await (lock ? query.for('update') : query)
  return ended?.purgeAfter ?? null
}

/**
 * Whether the channel is Pro, as pro_state answers it (migration 0041): its owner picked it, the
 * pick ranks inside the owner's capacity, 4 slots for each live paid block, and the owner still
 * owns it. It answers false for a channel the scope does not admit.
 */
async function isPro(tx: Scoped<'user' | 'channel'>, channelId: string): Promise<boolean> {
  const result = await tx.sql.execute<{ pro: boolean }>(
    sql`select pro_state(${channelId}::uuid) as pro`,
  )
  return result.rows[0]?.pro === true
}

/**
 * The channel's Entitlement: paid while the channel is Pro, picked inside its owner's capacity
 * of a live paid subscription, and free otherwise. A free channel carries its own purge date, on
 * its pro_ends row, while the scope's clock is before it, the ended state. Only a channel the user
 * holds, or the channel scope's own, can read as paid; any other reads as free.
 */
export async function entitlementOf(
  tx: Scoped<'user' | 'channel'>,
  channelId: string,
): Promise<Entitlement> {
  if (await isPro(tx, channelId)) return { tier: 'paid', purgeDate: null }
  const purgeAfter = await storedPurgeDateOf(tx, channelId)
  return { tier: 'free', purgeDate: purgeAfter && purgeAfter > tx.now ? purgeAfter : null }
}

/** Whether the channel's stored history may be read: paid, or ended with its purge date ahead. */
export function historyReadable({ tier, purgeDate }: Entitlement): boolean {
  return tier === 'paid' || purgeDate !== null
}

const purgeWindowDays = 30

/**
 * The purge date of a channel that stopped being Pro at `endedAt`: 30 days later (ADR 0006,
 * ADR 0022), the one place the window is written in code.
 */
export function purgeDateOf(endedAt: Date): Date {
  return new Date(endedAt.getTime() + purgeWindowDays * 24 * 60 * 60 * 1000)
}

/**
 * Whether the channel's stored history is due for the purge: its purge date has come, at the same
 * instant `entitlementOf` stops answering it, and the channel is not Pro. Read in the purge's
 * channel scope, with the channel's pro_ends row locked first for the rest of the transaction.
 * record_user_subscription takes the user's subscription row, then the picks, then their pro_ends
 * rows, and never a lock the purge holds first, so a return it records at the same moment either
 * deletes the row first and nothing is purged, or waits for the purge to end.
 */
export async function purgeDueOf(tx: Scoped<'channel'>, channelId: string): Promise<boolean> {
  const purgeAfter = await storedPurgeDateOf(tx, channelId, { lock: true })
  if (!purgeAfter || purgeAfter > tx.now) return false
  return !(await isPro(tx, channelId))
}

/**
 * Clears the channel's purge date once its history is purged (#789). Its pro_ends row keeps when
 * the channel stopped being Pro, and its owner's subscription keeps its Stripe customer, so a later
 * subscription buys as the same customer.
 */
export async function clearPurgeDate(tx: Scoped<'channel'>, channelId: string): Promise<void> {
  await tx.sql.update(proEnds).set({ purgeAfter: null }).where(eq(proEnds.channelId, channelId))
}

/** A channel the scope's user holds, and whether they own it, which only its owner may buy for. */
export interface HeldChannel {
  channelId: string
  owner: boolean
}

/** Every channel the scope's user holds a membership to, the oldest membership first. */
export async function heldChannelsOf(tx: Scoped<'user'>): Promise<HeldChannel[]> {
  // The memberships policy admits only the scope user's own.
  const held = await tx.sql
    .select({ channelId: memberships.channelId, role: memberships.role })
    .from(memberships)
    .orderBy(memberships.createdAt)
  return held.map(({ channelId, role }) => ({ channelId, owner: role === 'owner' }))
}

/** The scope user's own subscription row, which the user scope's policy admits alone. */
async function ownSubscriptionOf(tx: Scoped<'user'>) {
  const [subscription] = await tx.sql
    .select({
      customer: userSubscriptions.stripeCustomerId,
      subscription: userSubscriptions.stripeSubscriptionId,
      status: userSubscriptions.status,
      quantity: userSubscriptions.quantity,
      periodEnd: userSubscriptions.currentPeriodEnd,
      removalSchedule: userSubscriptions.removalScheduleId,
      removalQuantity: userSubscriptions.removalQuantity,
      cancelsAt: userSubscriptions.cancelsAt,
      updatedAt: userSubscriptions.updatedAt,
    })
    .from(userSubscriptions)
  return subscription
}

/**
 * The scope user's Stripe customer, kept after their subscription ends, so a return to Pro buys
 * as the same customer. Null for a user who never subscribed.
 */
export async function stripeCustomerOf(tx: Scoped<'user'>): Promise<string | null> {
  return (await ownSubscriptionOf(tx))?.customer ?? null
}

/**
 * The Stripe customer whose Customer Portal the scope user may open: theirs while their
 * subscription is live, any status but an ended one, so an unpaid one can change its card; else
 * null, and an ended user subscribes again through Checkout.
 */
export async function portalCustomerOf(tx: Scoped<'user'>): Promise<string | null> {
  const subscription = await ownSubscriptionOf(tx)
  if (!subscription || endedStatuses.includes(subscription.status)) return null
  return subscription.customer
}

/** The scope user's own subscription a block is added to, and its blocks as Stillstats holds them. */
export interface BlockSubscription {
  /** Stripe's subscription ID. */
  subscription: string
  /** The number of blocks the stored row holds. */
  quantity: number
  /** Whether a block removal is pending at the period end (stillstats#23). */
  removalPending: boolean
  /** The second of the last recorded news of it; an older event changes nothing. */
  updatedAt: Date
}

/**
 * The scope user's own subscription while it is paid, `active` or `past_due`, which a block is
 * added to; else null, and a user without one subscribes through Checkout. The user scope's
 * policy admits the user's own row alone, so a member of a paid channel holds none.
 */
export async function blockSubscriptionOf(tx: Scoped<'user'>): Promise<BlockSubscription | null> {
  const subscription = await ownSubscriptionOf(tx)
  if (!subscription || !paidStatuses.has(subscription.status)) return null
  return {
    subscription: subscription.subscription,
    quantity: subscription.quantity,
    removalPending: subscription.removalSchedule !== null,
    updatedAt: subscription.updatedAt,
  }
}

/** One Pro grant the scope user holds: blocks given without a purchase, and when it ends. */
export interface OwnGrant {
  blocks: number
  /** When the grant ends; null for a grant with no end. */
  endsAt: Date | null
}

/**
 * What the scope user's Pro is: their paid blocks and grants, the slots in use, and each owned
 * channel's pick.
 */
export interface ProAccount {
  /** The blocks of the user's live paid subscription; 0 without one. A grant is not among them. */
  blocks: number
  /** The user's Pro grants, the oldest first, each 4 slots for each block beside the paid ones. */
  grants: OwnGrant[]
  /** The picks that count inside the capacity, at most 4 for each paid or granted block. */
  slotsInUse: number
  /** Whether the user holds a live subscription, which a second Checkout would bill twice. */
  subscribed: boolean
  /**
   * Each channel the user owns, the oldest connection first, whether they picked it, and whether
   * it loses Pro with a pending block removal: the owner chose it to leave, or it is Pro now and
   * ranks outside the slots left after the cut, as a pick made after the confirm can.
   */
  ownedChannels: { channelId: string; picked: boolean; leaving: boolean }[]
  /**
   * The user's pending block removal (stillstats#23): the blocks after it, and the end of the paid
   * period, when it takes effect, null until Stripe's event carrying it lands. Null with none.
   */
  removal: { blocks: number; endsAt: Date | null } | null
  /** When the user's paid subscription ends, while it is set to cancel (stillstats#57); else null. */
  cancelsAt: Date | null
}

/**
 * The scope user's Pro account, as pro_state counts it: a pick counts while the user owns its
 * channel, and the picks rank by when they were picked, then by connection, inside 4 slots for
 * each block of a live paid subscription and each granted block.
 */
export async function proAccountOf(tx: Scoped<'user'>): Promise<ProAccount> {
  const subscription = await ownSubscriptionOf(tx)
  const blocks = subscription && paidStatuses.has(subscription.status) ? subscription.quantity : 0
  // The grants policy admits the scope user's own alone.
  const grants = await tx.sql
    .select({ blocks: proGrants.blocks, endsAt: proGrants.endsAt })
    .from(proGrants)
    .orderBy(asc(proGrants.createdAt), asc(proGrants.id))
  const granted = grants.reduce((sum, grant) => sum + grant.blocks, 0)
  // Both policies admit the scope user's own rows: their memberships, and their own picks.
  const owned = await tx.sql
    .select({
      channelId: memberships.channelId,
      pickedAt: proPicks.pickedAt,
      leaving: proPicks.leavesWithRemoval,
    })
    .from(memberships)
    .leftJoin(
      proPicks,
      and(eq(proPicks.channelId, memberships.channelId), eq(proPicks.userId, memberships.userId)),
    )
    .where(eq(memberships.role, 'owner'))
    .orderBy(asc(memberships.createdAt), asc(memberships.channelId))
  const picks = owned.filter(({ pickedAt }) => pickedAt !== null).length
  const removalBlocks = blocks > 0 ? (subscription?.removalQuantity ?? null) : null
  const losing =
    removalBlocks === null
      ? new Set<string>()
      : await losingAtCut(tx, blocks + granted, granted + removalBlocks)
  return {
    blocks,
    grants,
    slotsInUse: Math.min(picks, (blocks + granted) * slotsPerBlock),
    subscribed: subscription !== undefined && !endedStatuses.includes(subscription.status),
    ownedChannels: owned.map(({ channelId, pickedAt, leaving }) => ({
      channelId,
      picked: pickedAt !== null,
      leaving: leaving === true || losing.has(channelId),
    })),
    removal:
      removalBlocks !== null
        ? { blocks: removalBlocks, endsAt: subscription?.periodEnd ?? null }
        : null,
    cancelsAt: blocks > 0 ? (subscription?.cancelsAt ?? null) : null,
  }
}

/**
 * The scope user's picks that lose Pro at a block removal's cut, as record_user_subscription's cut
 * (migration 0045) drops them: of the picks Pro now, inside `blocksNow` blocks of slots by
 * pro_state's order (picked, then connected, then the channel's ID), each marked to leave, and
 * each other that ranks outside `blocksAfter` blocks of slots once the marked ones are unpicked.
 */
async function losingAtCut(
  tx: Scoped<'user'>,
  blocksNow: number,
  blocksAfter: number,
): Promise<Set<string>> {
  // Both policies admit the scope user's own rows: their memberships, and their own picks.
  const ranked = await tx.sql
    .select({ channelId: proPicks.channelId, marked: proPicks.leavesWithRemoval })
    .from(proPicks)
    .innerJoin(
      memberships,
      and(eq(memberships.channelId, proPicks.channelId), eq(memberships.userId, proPicks.userId)),
    )
    .where(eq(memberships.role, 'owner'))
    .orderBy(asc(proPicks.pickedAt), asc(memberships.createdAt), asc(proPicks.channelId))
  const pro = ranked.slice(0, blocksNow * slotsPerBlock)
  const kept = pro.filter(({ marked }) => !marked)
  return new Set([
    ...pro.filter(({ marked }) => marked).map(({ channelId }) => channelId),
    ...kept.slice(blocksAfter * slotsPerBlock).map(({ channelId }) => channelId),
  ])
}

/** What a block removal starts from: the scope user's paid subscription and their Pro picks. */
export interface BlockRemoval {
  /** Stripe's subscription ID. */
  subscription: string
  /** The number of blocks the stored row holds. */
  quantity: number
  /** The schedule of the pending removal; null with none pending. */
  schedule: string | null
  /**
   * The user's picks that are Pro now, the newest first, by pro_state's own order of picks
   * (picked, then connected, then the channel's ID) reversed: the first `leave` are the default
   * choice of the channels that leave.
   */
  proPicks: string[]
  /** How many Pro picks the slots left after one block less cannot hold: 0 for none. */
  leave: number
}

/**
 * The scope user's block removal while their subscription is paid; else null, and a user without
 * one has no block to remove. Their grants count in the slots left, as pro_state counts them.
 */
export async function blockRemovalOf(tx: Scoped<'user'>): Promise<BlockRemoval | null> {
  const subscription = await ownSubscriptionOf(tx)
  if (!subscription || !paidStatuses.has(subscription.status)) return null
  const granted = await tx.sql
    .select({ blocks: proGrants.blocks })
    .from(proGrants)
    .then((rows) => rows.reduce((sum, { blocks }) => sum + blocks, 0))
  // The memberships policy admits the scope user's own alone, so the join keeps their own picks.
  const picks = await tx.sql
    .select({ channelId: proPicks.channelId })
    .from(proPicks)
    .innerJoin(
      memberships,
      and(eq(memberships.channelId, proPicks.channelId), eq(memberships.userId, proPicks.userId)),
    )
    .where(eq(memberships.role, 'owner'))
    .orderBy(desc(proPicks.pickedAt), desc(memberships.createdAt), desc(proPicks.channelId))
  const pro: string[] = []
  for (const { channelId } of picks) if (await isPro(tx, channelId)) pro.push(channelId)
  const slotsLeft = (granted + subscription.quantity - 1) * slotsPerBlock
  return {
    subscription: subscription.subscription,
    quantity: subscription.quantity,
    schedule: subscription.removalSchedule,
    proPicks: pro,
    leave: Math.max(0, pro.length - slotsLeft),
  }
}

/** What recording a block removal answers. */
export type ScheduledRemoval = 'scheduled' | 'not_subscribed' | 'released'

/**
 * Records the block removal Stripe has scheduled, through the schedule_block_removal function
 * (migrations 0045 and 0065): its schedule, the blocks after the cut, and the channels that leave
 * then, marked on their picks. Stripe's change cannot roll back with the transaction, so it never
 * refuses a channel: one no longer the user's counting pick is skipped, and the cut's rank rule
 * covers it. It records nothing, and answers so, for a user with no paid subscription and for a
 * schedule the webhook already knows was released.
 */
export async function scheduleBlockRemoval(
  tx: Scoped<'user'>,
  { schedule, blocks, leaving }: { schedule: string; blocks: number; leaving: string[] },
): Promise<ScheduledRemoval> {
  const result = await tx.sql.execute<{ outcome: ScheduledRemoval }>(
    sql`select outcome from schedule_block_removal(${schedule}, ${blocks}::integer, ${`{${leaving.join(',')}}`}::uuid[])`,
  )
  const [answer] = result.rows
  if (!answer?.outcome) throw new Error('schedule_block_removal answered no outcome')
  return answer.outcome
}

/**
 * Clears the scope user's pending block removal once its schedule is `released`, through the
 * cancel_block_removal function (migrations 0045 and 0065), and answers that schedule; null with
 * none pending, or with another, made since the release, which stays.
 */
export async function cancelBlockRemoval(
  tx: Scoped<'user'>,
  released: string,
): Promise<string | null> {
  const result = await tx.sql.execute<{
    outcome: 'cancelled' | 'unchanged'
    schedule: string | null
  }>(sql`select outcome, schedule from cancel_block_removal(${released})`)
  const [answer] = result.rows
  if (!answer?.outcome) throw new Error('cancel_block_removal answered no outcome')
  return answer.outcome === 'cancelled' ? answer.schedule : null
}

/** Why the owner's pick of a channel was refused; an unpick is never `no_free_slot`. */
export type PickRefusal = 'not_connected' | 'not_owner' | 'no_free_slot'

/** What a pick or an unpick answers: whether it changed the picks, or why it was refused. */
export type PickAnswer<TRefusal extends PickRefusal = PickRefusal> =
  | { ok: true; changed: boolean }
  | { ok: false; refusal: TRefusal }

type PickOutcome = 'picked' | 'unpicked' | 'unchanged' | PickRefusal

/**
 * The scope user picks the channel for one of their Pro slots, through the pick_pro_channel
 * function (migration 0042): only its owner may, and only into a free slot of a live paid
 * subscription, so swapping a channel in takes another out first. A pick that turns the channel
 * Pro clears its purge date, so a pick before it keeps the history, and sends its history
 * download now, which stores no day the channel was Free (`freePeriods`); after the purge, the
 * download starts again from the reports YouTube still holds, as a return does, and stores only
 * the days the channel was Pro. A channel already picked answers unchanged.
 */
export async function pickProChannel(tx: Scoped<'user'>, channelId: string): Promise<PickAnswer> {
  const result = await tx.sql.execute<{ outcome: PickOutcome; turned_pro: string[] }>(
    sql`select outcome, turned_pro from pick_pro_channel(${channelId}::uuid)`,
  )
  return pickAnswerOf(tx, result.rows[0], 'pick_pro_channel')
}

/**
 * The scope user unpicks the channel, through the unpick_pro_channel function (migration 0042),
 * which frees its slot. A channel that was Pro turns free and gets its purge date 30 days on, so
 * its history is deleted then unless it is picked again; one already free keeps the date it holds.
 * The freed slot fills with nothing. A pick beyond the capacity that ranks inside it once this one
 * leaves turns Pro, and its history download is sent, as a pick's is.
 */
export async function unpickProChannel(
  tx: Scoped<'user'>,
  channelId: string,
): Promise<PickAnswer<'not_connected' | 'not_owner'>> {
  const result = await tx.sql.execute<{ outcome: PickOutcome; turned_pro: string[] }>(
    sql`select outcome, turned_pro from unpick_pro_channel(${channelId}::uuid, ${purgeDateOf(tx.now).toISOString()}::timestamptz)`,
  )
  const answer = await pickAnswerOf(tx, result.rows[0], 'unpick_pro_channel')
  if (!answer.ok && answer.refusal === 'no_free_slot') {
    throw new Error('unpick_pro_channel answered no_free_slot')
  }
  return answer as PickAnswer<'not_connected' | 'not_owner'>
}

/**
 * Fills a free slot of the scope user with the channel they just connected, so a new channel is
 * Pro while a slot is free, and stays free when every slot is in use, or without a live paid
 * subscription, so the bill never grows without the creator's action. Answers whether it picked
 * the channel. The claim already sent the channel's history download.
 */
export async function fillFreeSlot(tx: Scoped<'user'>, channelId: string): Promise<boolean> {
  const result = await tx.sql.execute<{ outcome: PickOutcome; turned_pro: string[] }>(
    sql`select outcome, turned_pro from pick_pro_channel(${channelId}::uuid)`,
  )
  const [answer] = result.rows
  if (!answer?.outcome) throw new Error('pick_pro_channel answered no outcome')
  return answer.outcome === 'picked'
}

async function pickAnswerOf(
  tx: Scoped<'user'>,
  answer: { outcome: PickOutcome; turned_pro: string[] } | undefined,
  name: string,
): Promise<PickAnswer> {
  if (!answer?.outcome) throw new Error(`${name} answered no outcome`)
  await sendTurnedProDownloads(tx, answer.turned_pro ?? [])
  switch (answer.outcome) {
    case 'picked':
    case 'unpicked':
      return { ok: true, changed: true }
    case 'unchanged':
      return { ok: true, changed: false }
    default:
      return { ok: false, refusal: answer.outcome }
  }
}

const hourMs = 60 * 60 * 1000

// Well inside a day, so a cancellation Stripe keeps refusing is reported while the user can still
// be told, and after the cancellation queue's last retry (packages/database/src/jobs.ts).
const accountCancellationAlarmMs = 12 * hourMs

/**
 * Pends the cancellation of the scope user's live subscription, any status but an ended one, for
 * their account deletion (ADR 0022, ADR 0024), in the caller's transaction, before the user row
 * goes and takes the subscription row with it. The worker's job cancels it now and refunds the
 * unused part, and its alarm at 12 hours reports one still pending. Job data holds the
 * cancellation's uuid only. Null when it pends nothing: no live subscription, or one already
 * pended. It holds the user's subscription lock to the end of the transaction, so call it right
 * before the user row goes, and after any call to Google.
 */
export async function requestAccountCancellation(
  tx: Scoped<'user'>,
): Promise<{ cancellationId: string } | null> {
  // Whatever records the user's subscription, picks a channel, or makes or ends a grant takes this
  // lock first (migration 0063): a user with no subscription yet has no row to lock.
  await tx.sql.execute(
    sql`select pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(${setting('app.user_id')}))`,
  )
  const [live] = await tx.sql
    .select({ subscription: userSubscriptions.stripeSubscriptionId })
    .from(userSubscriptions)
    .where(notInArray(userSubscriptions.status, endedStatuses))
  if (!live) return null
  // The id is written here, not returned by the insert: the user scope may pend a cancellation and
  // read none back.
  const cancellationId = randomUUID()
  const { rowCount } = await tx.sql
    .insert(accountCancellations)
    .values({ id: cancellationId, stripeSubscriptionId: live.subscription, createdAt: tx.now })
    .onConflictDoNothing()
  if (!rowCount) return null
  await sendAccountCancellation(tx, cancellationId)
  return { cancellationId }
}

/** Sends a pended cancellation's job now and its alarm at 12 hours, in the caller's transaction. */
async function sendAccountCancellation(
  tx: Scoped<'user' | 'anonymous'>,
  cancellationId: string,
): Promise<void> {
  await tx.enqueue('cancelAccountSubscription', { cancellationId }, { startAfter: tx.now })
  await tx.enqueue(
    'accountCancellationAlarm',
    { cancellationId },
    { startAfter: new Date(tx.now.getTime() + accountCancellationAlarmMs) },
  )
}

/**
 * Pends the cancellation of a live subscription a deletion finds at Stripe once its user is gone,
 * paid on a Checkout open at the deletion, through the pend_account_cancellation function
 * (migration 0061), and sends the same job and alarm as the deletion does. One already pended is
 * not pended twice, and one a user's row names is never pended. Only a deletion may call it: a
 * missing user alone is no proof of one, since a database restored from a backup holds no one who
 * signed up after it. The caller has read at Stripe that the subscription is live: an ended one
 * would have its unused share refunded.
 */
export async function pendDeletedAccountCancellation(
  tx: Scoped<'anonymous'>,
  subscription: string,
): Promise<void> {
  const cancellationId = randomUUID()
  const result = await tx.sql.execute<{ pended: boolean }>(
    sql`select pend_account_cancellation(${cancellationId}::uuid, ${subscription}, ${tx.now.toISOString()}::timestamptz) as pended`,
  )
  if (result.rows[0]?.pended) await sendAccountCancellation(tx, cancellationId)
}

/** What one Stripe event says of a user's subscription; a null is what it does not carry. */
export interface SubscriptionFields {
  /** The user the metadata names; null for a subscription made before blocks. */
  userId: string | null
  /**
   * The channel a subscription made before blocks names, which records onto its owner; null for
   * one that names a user.
   */
  legacyChannelId: string | null
  customer: string
  subscription: string
  plan: Plan | null
  status: string | null
  periodEnd: Date | null
  /** The number of blocks, the first item's quantity; null for an event that carries none. */
  quantity: number | null
  /**
   * The purge date an end event sets on each picked channel's pro_ends row, 30 days after the
   * end; null for an event that ends nothing.
   */
  purgeAfter: Date | null
  /**
   * When the subscription ends, its `at` null while it renews; null for an event that says neither,
   * which keeps the stored day.
   */
  cancellation: { at: Date | null } | null
  /** When Stripe created the event, which orders it against the others it sends unordered. */
  eventCreated: Date
}

export type RecordedSubscription =
  | 'recorded'
  | 'unchanged'
  | 'no_user'
  | 'other_subscription'
  | 'late_other_subscription'

/** What recording an event answers. */
export interface SubscriptionRecord {
  outcome: RecordedSubscription
  /** The schedule of the subscription's block removal still pending after it; null for none. */
  pendingSchedule: string | null
  /**
   * Whether an event already recorded for the same second says another day, or none, for the
   * subscription's end. That one's stays until `settleCancellation` stores what Stripe holds.
   */
  cancellationConflict: boolean
}

// The short throttle per channel of the shape agreed on #1034. It is not what stops a repeated or
// a late delivery from sending a second download: record_user_subscription reports the channels it
// turned Pro once, for the statement that changed the row. The slot caps at one the downloads of a
// channel that turns Pro more than once in it.
const subscribedSlotSeconds = 10 * 60

/**
 * Records what a Stripe event says of the user's subscription, through the
 * record_user_subscription function (migrations 0041, 0060, 0062, 0063 and 0065). It answers `recorded`
 * for a write, `unchanged` for a repeat or an event that adds nothing, and `no_user` for a missing
 * user or a legacy channel with no owner. Two answers leave the row alone and tell the webhook
 * about another subscription. A paid row answers `other_subscription` unless the event says
 * canceled. A row that is not paid answers `late_other_subscription` for an older event that
 * says active or past due. Only Stripe can say whether that subscription has since ended.
 *
 * When the stored row turns paid, the function fills the user's free slots with their owned
 * channels in connection order and answers every channel that turned Pro; each one's
 * ensureReportingJob job is sent in the same transaction, so its history downloads now and not at
 * the next daily roster run (#1034). The row, not the event, decides: Stripe delivers its events in
 * no fixed order (docs.stripe.com/webhooks, "Event ordering", read 2026-11-22). Each job is
 * throttled to one per channel in each `subscribedSlotSeconds` slot, under its own purpose, so the
 * roster's daily slot for the channel neither blocks it nor is taken by it. The job resumes from
 * the newest stored report, as the roster's does, and stores no day the channel was Free
 * (`freePeriods`), so a return before the purge date leaves the gap empty.
 */
export async function recordSubscription(
  tx: Scoped<'anonymous'>,
  {
    userId,
    legacyChannelId,
    customer,
    subscription,
    plan,
    status,
    periodEnd,
    quantity,
    purgeAfter,
    cancellation,
    eventCreated,
  }: SubscriptionFields,
): Promise<SubscriptionRecord> {
  const result = await tx.sql.execute<{
    outcome: RecordedSubscription
    turned_pro: string[]
    pending_schedule: string | null
    cancel_conflict: boolean
  }>(
    sql`select outcome, turned_pro, pending_schedule, cancel_conflict from record_user_subscription(${userId}, ${legacyChannelId}::uuid, ${customer}, ${subscription}, ${plan}, ${status}, ${periodEnd?.toISOString() ?? null}::timestamptz, ${quantity}::integer, ${purgeAfter?.toISOString() ?? null}::timestamptz, ${eventCreated.toISOString()}::timestamptz, ${cancellation !== null}::boolean, ${cancellation?.at?.toISOString() ?? null}::timestamptz)`,
  )
  const [answer] = result.rows
  if (!answer?.outcome) throw new Error('record_user_subscription answered no outcome')
  await sendTurnedProDownloads(tx, answer.turned_pro ?? [])
  return {
    outcome: answer.outcome,
    pendingSchedule: answer.pending_schedule,
    cancellationConflict: answer.cancel_conflict,
  }
}

/**
 * Stores when the subscription ends, `at` null while it renews, as Stripe holds it after two events
 * of the second `asOf` disagreed, through the settle_cancellation function (migration 0065). A
 * newer event recorded meanwhile says more, and stays.
 */
export async function settleCancellation(
  tx: Scoped<'anonymous'>,
  { subscription, asOf, at }: { subscription: string; asOf: Date; at: Date | null },
): Promise<void> {
  await tx.sql.execute(
    sql`select settled from settle_cancellation(${subscription}, ${asOf.toISOString()}::timestamptz, ${at?.toISOString() ?? null}::timestamptz)`,
  )
}

/**
 * Clears the block removal of a schedule released outside Stillstats, whoever holds it, through the
 * clear_released_removal function (migration 0065). One already cleared, or replaced, is left. With
 * none stored, the subscription it was released from keeps the schedule, so that a record of it
 * still on its way answers `released`.
 */
export async function clearReleasedRemoval(
  tx: Scoped<'anonymous'>,
  { schedule, subscription }: { schedule: string; subscription: string | null },
): Promise<void> {
  await tx.sql.execute(
    sql`select cleared from clear_released_removal(${schedule}, ${subscription})`,
  )
}

/**
 * Sends the ensureReportingJob job of each channel that turned Pro, in the caller's transaction,
 * so its history downloads now and not at the next daily roster run (#1034), throttled to one per
 * channel in each `subscribedSlotSeconds` slot under its own purpose, so the roster's daily slot
 * for the channel neither blocks it nor is taken by it.
 */
async function sendTurnedProDownloads(
  tx: Scoped<'anonymous' | 'user' | 'admin'>,
  channelIds: string[],
): Promise<void> {
  for (const channelId of channelIds) {
    await tx.enqueue(
      'ensureReportingJob',
      { channelId },
      { throttle: { key: channelId, seconds: subscribedSlotSeconds, purpose: 'subscribed' } },
    )
  }
}

/** A Pro grant as the admin screen lists it, with its user's email and blocks beside it. */
export interface ProGrantRow {
  id: string
  email: string
  blocks: number
  /** When the grant ends; null for a grant with no end. */
  endsAt: Date | null
  createdAt: Date
  /** The blocks of the user's live paid subscription; 0 without one. */
  paidBlocks: number
  /** The sum of every grant the user holds, this one included. */
  grantedBlocks: number
}

/**
 * Every Pro grant, newest first, through the pro_grants_list function (migration 0044), the admin
 * scope's one read of the grants and their users' emails and paid blocks.
 */
export async function proGrantsOf(tx: Scoped<'admin'>): Promise<ProGrantRow[]> {
  const result = await tx.sql.execute<{
    id: string
    email: string
    blocks: number
    ends_at: string | Date | null
    created_at: string | Date
    paid_blocks: number
    granted_blocks: number
  }>(sql`select * from pro_grants_list()`)
  return result.rows.map((row) => ({
    id: row.id,
    email: row.email,
    blocks: row.blocks,
    endsAt: row.ends_at === null ? null : new Date(row.ends_at),
    createdAt: new Date(row.created_at),
    paidBlocks: row.paid_blocks,
    grantedBlocks: row.granted_blocks,
  }))
}

/** What a grant answers: its ID, or that no user holds the email. */
export type GrantAnswer = { ok: true; grantId: string } | { ok: false; refusal: 'no_user' }

/**
 * The admin gives the user whose email is given `blocks` blocks of Pro, ending at `endsAt` or
 * never, through the create_pro_grant function (migrations 0044, 0048 and 0063). The email is
 * compared lower-cased. A grant is no subscription: it calls no Stripe and sends OpenPanel nothing. Its
 * blocks fill the user's free slots with their unpicked owned channels in connection order, as a
 * purchase does, and each channel that turns Pro has its history download sent now. A grant with
 * an end sends its proGrantEnd job for that time, in the same transaction.
 */
export async function createProGrant(
  tx: Scoped<'admin'>,
  { email, blocks, endsAt }: { email: string; blocks: number; endsAt: Date | null },
): Promise<GrantAnswer> {
  const result = await tx.sql.execute<{
    outcome: 'granted' | 'no_user'
    grant_id: string | null
    turned_pro: string[]
  }>(
    sql`select outcome, grant_id, turned_pro from create_pro_grant(${email}, ${blocks}::integer, ${endsAt?.toISOString() ?? null}::timestamptz)`,
  )
  const [answer] = result.rows
  if (!answer?.outcome) throw new Error('create_pro_grant answered no outcome')
  if (answer.outcome === 'no_user' || !answer.grant_id) return { ok: false, refusal: 'no_user' }
  await sendTurnedProDownloads(tx, answer.turned_pro ?? [])
  if (endsAt) await tx.enqueue('proGrantEnd', { grantId: answer.grant_id }, { startAfter: endsAt })
  return { ok: true, grantId: answer.grant_id }
}

async function endGrant(
  tx: Scoped<'admin' | 'system'>,
  grantId: string,
  purgeAfter: Date,
): Promise<boolean> {
  const result = await tx.sql.execute<{ outcome: 'ended' | 'no_grant' }>(
    sql`select outcome from end_pro_grant(${grantId}::uuid, ${purgeAfter.toISOString()}::timestamptz)`,
  )
  const [answer] = result.rows
  if (!answer?.outcome) throw new Error('end_pro_grant answered no outcome')
  return answer.outcome === 'ended'
}

/**
 * The admin removes the grant at once, through the end_pro_grant function (migration 0044): the
 * user's capacity shrinks by its blocks, and the picks that fall out of it, the newest first,
 * turn free with their purge date 30 days on. Answers whether a grant was removed; false for one
 * already gone. Its proGrantEnd job, if any, later finds it gone and ends nothing.
 */
export async function removeProGrant(tx: Scoped<'admin'>, grantId: string): Promise<boolean> {
  return endGrant(tx, grantId, purgeDateOf(tx.now))
}

/** The proGrantEnd job's data: the grant's uuid. */
export function proGrantEndJobData(data: JobData): { grantId: string } {
  return jobDataOf('proGrantEnd', data, 'grantId')
}

/**
 * The proGrantEnd job, sent for a grant's end date: ends the grant as a removal does, with the
 * purge date 30 days after the end date, so a late run moves no date. A grant already gone, or one
 * with no end, ends nothing. A job that finds its grant's end still ahead of the clock sends itself
 * again for that time and ends nothing.
 */
export async function endProGrant(
  tx: Scoped<'system'>,
  { grantId }: { grantId: string },
): Promise<void> {
  const result = await tx.sql.execute<{ ends: string | Date | null }>(
    sql`select pro_grant_end_of(${grantId}::uuid) as ends`,
  )
  const ends = result.rows[0]?.ends
  if (ends === null || ends === undefined) return
  const endsAt = new Date(ends)
  if (endsAt > tx.now) {
    await tx.enqueue('proGrantEnd', { grantId }, { startAfter: endsAt })
    return
  }
  await endGrant(tx, grantId, purgeDateOf(endsAt))
}
