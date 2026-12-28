import { type SQL, type SQLWrapper, sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  integer,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import {
  billingRole,
  freePeriodRole,
  inScope,
  isScopeChannel,
  isScopeUser,
  proGrantPolicy,
  proPickRole,
  proStateRole,
  userChannelIds,
  userOwnedChannelIds,
  webPolicy,
  workerScopePolicy,
} from './access.ts'
import { users } from './auth.ts'
import { channelOwned } from './channel-owned.ts'
import { channelIdColumn } from './channels.ts'

export const subscriptionPlans = ['monthly', 'annual'] as const

function planCheck(name: string, plan: SQLWrapper) {
  return check(
    name,
    sql`${plan} in (${sql.raw(subscriptionPlans.map((each) => `'${each}'`).join(', '))})`,
  )
}

/** Admits every row to `app_billing` in the anonymous scope, where only its functions run. */
function billingPolicy(table: string) {
  return pgPolicy(`${table}_billing`, {
    to: billingRole,
    using: inScope('anonymous'),
    withCheck: inScope('anonymous'),
  })
}

/** Admits every row to `app_pro_state`, to read only, in the two scopes pro_state answers in. */
function proStatePolicy(table: string) {
  return pgPolicy(`${table}_pro_state`, {
    for: 'select',
    to: proStateRole,
    using: sql`(${inScope('user')} or ${inScope('channel')})`,
  })
}

/**
 * Admits to `app_pro_pick` in a user scope the rows the condition names, for the command given.
 * pick_pro_channel and unpick_pro_channel (migration 0042), schedule_block_removal and
 * cancel_block_removal (migrations 0045 and 0065) run as `app_pro_pick`, and nothing else does.
 */
function proPickPolicy(table: string, command: 'select' | 'update' | 'all', condition: SQL) {
  const admitted = inScope('user', condition)
  return pgPolicy(`${table}_pro_pick_${command}`, {
    for: command,
    to: proPickRole,
    using: admitted,
    ...(command === 'select' ? {} : { withCheck: admitted }),
  })
}

/**
 * A user's Subscription to Pro, at most one per user (stillstats#20, ADR 0024): its Stripe
 * customer and subscription, its plan, Stripe's status of it, its quantity, the number of Blocks
 * it pays for, and the end of its paid period. Each live paid block gives the user 4 channel
 * slots, which `proPicks` fills. Stripe's webhook, signed in by no one, writes it only through the
 * record_user_subscription function (migration 0041), which runs as `app_billing` in the anonymous
 * scope; the anonymous scope reads and writes no row of it itself, and the user reads their own.
 * The Stripe customer stays after the subscription ends, so a return buys as the same customer.
 * The plan and the period end stay null until the event that carries them lands, since Stripe
 * orders none of its events. It holds no email, name, card or amount.
 *
 * A block removal pending at the period end (stillstats#23) is the Stripe subscription schedule
 * that cuts the quantity then, and the quantity after the cut. Stripe keeps `quantity` until the
 * schedule's next phase, so the blocks stay usable until then; the owner sets and clears it
 * through schedule_block_removal and cancel_block_removal (migrations 0045 and 0065), as `app_pro_pick` in
 * the user scope, and record_user_subscription clears it on any change of quantity or an end. The
 * webhook clears one whose schedule was released outside Stillstats through
 * clear_released_removal (migration 0065), as `app_billing` in the anonymous scope, and keeps the
 * schedule in `releasedScheduleId` when the release comes before the removal's own record.
 */
export const userSubscriptions = pgTable(
  'user_subscriptions',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    stripeCustomerId: text('stripe_customer_id').notNull(),
    stripeSubscriptionId: text('stripe_subscription_id').notNull().unique(),
    plan: text('plan', { enum: subscriptionPlans }),
    /** Stripe's own status of the subscription, such as `active` or `past_due`. */
    status: text('status').notNull(),
    /** The number of Blocks, each 4 channel slots, the subscription pays for. */
    quantity: integer('quantity').notNull(),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    /**
     * When Stripe created the newest event the row holds, which orders the events it delivers
     * unordered: an older one of the same subscription only fills a null plan or period end, and
     * an older one of another subscription never replaces the row.
     */
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    /** The Stripe schedule of a pending block removal; null with none pending. */
    removalScheduleId: text('removal_schedule_id'),
    /** The number of blocks after a pending removal takes effect; null with none pending. */
    removalQuantity: integer('removal_quantity'),
    /**
     * When Stripe will end the subscription, while it is set to cancel; null while it renews, once
     * it has ended, and until an event says so (stillstats#57).
     */
    cancelsAt: timestamp('cancels_at', { withTimezone: true }),
    /**
     * The last schedule Stripe said was released while no removal of it was stored, so a removal
     * still on its way to being recorded is not; null for none (stillstats#57).
     */
    releasedScheduleId: text('released_schedule_id'),
  },
  (t) => [
    planCheck('user_subscriptions_plan', t.plan),
    check('user_subscriptions_quantity', sql`${t.quantity} >= 1`),
    check(
      'user_subscriptions_removal',
      sql`(${t.removalScheduleId} is null and ${t.removalQuantity} is null) or (${t.removalScheduleId} is not null and ${t.removalQuantity} >= 1)`,
    ),
    webPolicy('user_subscriptions', 'select', isScopeUser(t.userId)),
    billingPolicy('user_subscriptions'),
    proStatePolicy('user_subscriptions'),
    // The pick and the unpick lock the user's own row, which FOR UPDATE takes through an update
    // policy, and neither updates it; a block removal's schedule and cancel write its two removal
    // columns.
    proPickPolicy('user_subscriptions', 'select', isScopeUser(t.userId)),
    proPickPolicy('user_subscriptions', 'update', isScopeUser(t.userId)),
    // A grant's creation and end read the paid blocks and lock the row in the same order; neither
    // updates it.
    proGrantPolicy('user_subscriptions', 'select'),
    proGrantPolicy('user_subscriptions', 'update'),
  ],
)

/**
 * Blocks of Pro given to a user without a purchase (stillstats#24, ADR 0024): its user, its
 * blocks, each 4 channel slots beside the paid ones, and its optional end. A grant is never a
 * Subscription: it has no Stripe customer, no invoice and no revenue, and it cascades from its
 * user. A user may hold several, and their granted blocks are the sum. A grant counts while its
 * row exists; its end, at the end date through the worker's proGrantEnd job or at once through
 * the admin's removal, deletes the row and gives the picks that fall out of the capacity, the
 * newest first, their purge date. Only the grant functions write it (migration 0044), as
 * `app_pro_grant` in the admin scope, and the system scope for the end; the user reads their own.
 */
export const proGrants = pgTable(
  'pro_grants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blocks: integer('blocks').notNull(),
    /** When the grant ends; null for a grant with no end. */
    endsAt: timestamp('ends_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    check('pro_grants_blocks', sql`${t.blocks} >= 1`),
    index('pro_grants_user_id_idx').on(t.userId),
    webPolicy('pro_grants', 'select', isScopeUser(t.userId)),
    // Each role that counts a user's capacity reads their grants through granted_blocks, and each
    // that changes their picks locks them, after the subscription row and before the picks.
    proStatePolicy('pro_grants'),
    billingPolicy('pro_grants'),
    proPickPolicy('pro_grants', 'select', isScopeUser(t.userId)),
    proPickPolicy('pro_grants', 'update', isScopeUser(t.userId)),
    proGrantPolicy('pro_grants', 'all'),
  ],
)

/**
 * A channel its owner picked to take one of their Pro slots, at most one pick per channel. A
 * channel is Pro while its pick counts, its user still holding the channel's owner membership,
 * and ranks inside its user's capacity, 4 slots for each live paid block, by `pickedAt` and then
 * the order the channels were connected (pro_state, migration 0041). A disconnect ends the
 * membership at once, so the slot frees before the deletion cascades the pick away. Three paths
 * write it: the webhook, through record_user_subscription; the owner's own pick, unpick and block
 * removal, through the four functions that run as `app_pro_pick` in the user scope; and a Pro
 * grant's creation and end, through create_pro_grant and end_pro_grant, which run as
 * `app_pro_grant`. The channel's members and the picking user read it, and the channel scope reads
 * its own channel's.
 */
export const proPicks = pgTable(
  'pro_picks',
  {
    channelId: channelIdColumn(),
    /** The owner who picked it, whose slots it takes. */
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pickedAt: timestamp('picked_at', { withTimezone: true }).notNull(),
    /**
     * Whether the owner chose the pick to leave with a pending block removal (stillstats#23): at
     * the cut, record_user_subscription unpicks it, with its purge date 30 days after the period
     * end. A pick that goes takes its mark with it.
     */
    leavesWithRemoval: boolean('leaves_with_removal').notNull().default(false),
  },
  (t) => [
    primaryKey({ name: 'pro_picks_pkey', columns: [t.channelId] }),
    index('pro_picks_user_id_idx').on(t.userId),
    webPolicy(
      'pro_picks',
      'select',
      sql`(${t.channelId} in ${userChannelIds} or ${isScopeUser(t.userId)})`,
    ),
    workerScopePolicy('pro_picks', 'channel', 'select', isScopeChannel(t.channelId)),
    billingPolicy('pro_picks'),
    proStatePolicy('pro_picks'),
    // The user's own picks, and an earlier owner's pick of a channel the user owns now, which a
    // pick takes over as the fill does.
    proPickPolicy(
      'pro_picks',
      'all',
      sql`(${isScopeUser(t.userId)} or ${t.channelId} in ${userOwnedChannelIds})`,
    ),
    // A new pick is of a channel the user owns (stillstats#55). An update keeps the wider rule: a
    // block removal's schedule and cancel mark every pick of the user, and a disconnected channel's
    // pick, owned by no one, stays until the worker deletes the channel. Migration 0064 grants the
    // role no update of `channel_id`, so none moves a pick to another channel.
    pgPolicy('pro_picks_pro_pick_insert_owned', {
      as: 'restrictive',
      for: 'insert',
      to: proPickRole,
      withCheck: sql`${t.channelId} in ${userOwnedChannelIds}`,
    }),
    // A grant's creation fills the user's free slots, as a turn to paid does.
    proGrantPolicy('pro_picks', 'all'),
  ],
)

/**
 * The fact of a paid invoice of a user's Subscription, one row per Stripe invoice, so a repeated
 * delivery of `invoice.paid` sends OpenPanel no second `revenue`. Stripe's webhook writes it only
 * through the record_user_subscription_payment function (migration 0041), as `app_billing` in the
 * anonymous scope; no scope writes a row of it itself, and the user reads their own. It cascades
 * from its user, as the subscription does. It holds no amount, currency, customer or subscription.
 */
export const userSubscriptionPayments = pgTable(
  'user_subscription_payments',
  {
    stripeInvoiceId: text('stripe_invoice_id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [
    index('user_subscription_payments_user_id_idx').on(t.userId),
    webPolicy('user_subscription_payments', 'select', isScopeUser(t.userId)),
    billingPolicy('user_subscription_payments'),
  ],
)

/**
 * A channel's Subscription to Pro, as the release before blocks kept it (stillstats#20). This
 * release reads and writes none of it: the previous release's images still read it during and
 * after a deploy (docs/deploy.md, "The release step"), migration 0041 copied its rows onto their
 * owners' `userSubscriptions`, and the remove release drops it.
 */
export const subscriptions = channelOwned(
  'subscriptions',
  {
    stripeCustomerId: text('stripe_customer_id').notNull(),
    stripeSubscriptionId: text('stripe_subscription_id').notNull().unique(),
    plan: text('plan', { enum: subscriptionPlans }),
    /** Stripe's own status of the subscription, such as `active` or `past_due`. */
    status: text('status').notNull(),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    /**
     * A copy of the channel's purge date for the previous images, which still read it here
     * during and after a deploy (docs/deploy.md, "The release step"). No code of this release
     * reads or writes it, and the remove release drops it. The channel's purge date is
     * `proEnds.purgeAfter`.
     */
    purgeAfter: timestamp('purge_after', { withTimezone: true }),
    /**
     * When Stripe created the newest event the row holds (#787). Migration 0041 copied it as
     * the time the channel was picked.
     */
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  {
    onePerChannel: true,
    extraConfig: (t) => [planCheck('subscriptions_plan', t.plan), billingPolicy('subscriptions')],
  },
)

/**
 * When a channel stopped being Pro and when its stored history is deleted, at most one row per
 * channel (#787, stillstats#19). The channel owns it, not its subscription, so each channel a
 * subscription covers can end Pro at its own time. Stripe's webhook writes it through the
 * record_user_subscription function (migration 0041), as `app_billing` in the anonymous scope: an
 * end event sets the purge date 30 days after the end on every pick inside the user's capacity,
 * and a turn to paid deletes the row of every pick inside it, so a return before the date keeps
 * the history. The owner's unpick of a Pro channel, through unpick_pro_channel (migration 0042),
 * sets its purge date 30 days on, and a pick that turns it Pro again deletes the row. A Pro
 * grant's end or removal, through end_pro_grant (migration 0044), sets the purge date of each pick
 * that falls out of the capacity, and a grant's fill deletes the row of each it turns Pro. The history
 * purge's channel scope clears the purge date once it has deleted the channel's history (#789),
 * and keeps the end. Each insert, new end and delete also writes the channel's `freePeriods`,
 * through the record_free_period trigger (migration 0049).
 */
export const proEnds = channelOwned(
  'pro_ends',
  {
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
    /** When the channel's stored history is deleted; null once the purge has deleted it. */
    purgeAfter: timestamp('purge_after', { withTimezone: true }),
  },
  {
    onePerChannel: true,
    extraConfig: (t) => [
      billingPolicy('pro_ends'),
      proPickPolicy('pro_ends', 'all', sql`${t.channelId} in ${userOwnedChannelIds}`),
      // A grant's end gives the picks that fall out of the capacity their purge date, and its
      // creation deletes the row of each pick it turns Pro again.
      proGrantPolicy('pro_ends', 'all'),
    ],
  },
)

/**
 * Each time a channel was Free after being Pro (stillstats#17): when it left Pro, and when it
 * returned, null while it is still Free. A return to Pro stores no reach report of a Pacific day
 * any part of which falls inside one (`downloadReachHistory`), so a channel taken out of its Block
 * and picked again gains no history of the days between, and a channel with none, never Pro or
 * Pro since its connection, stores every report Google still holds.
 *
 * Only the record_free_period trigger on pro_ends writes it (migration 0049), as
 * `app_free_period`, since every leave of Pro writes the channel's pro_ends row and every return
 * deletes it, in whichever scope the change runs. A leave opens a period at the row's `ended_at`,
 * unless one is open; a return closes it at the scope's clock, the time of the turn, which a pick
 * kept through an end and turned Pro again by a payment or a grant never carries. The history
 * purge's clearing of the purge date touches neither. Each write deletes the channel's periods
 * that closed more than 60 days before, since Google holds a report 60 days. The channel scope
 * reads its own channel's periods, as the members' user scopes may; no code of either writes one.
 * They cascade from the channel, so a channel connected again after its deletion has none.
 */
export const freePeriods = channelOwned(
  'free_periods',
  {
    leftAt: timestamp('left_at', { withTimezone: true }).notNull(),
    /** When the channel turned Pro again; null while it is Free. */
    returnedAt: timestamp('returned_at', { withTimezone: true }),
  },
  {
    extraConfig: (t) => [
      uniqueIndex('free_periods_open_idx').on(t.channelId).where(sql`${t.returnedAt} is null`),
      check('free_periods_returned', sql`${t.returnedAt} >= ${t.leftAt}`),
      // Every row, in every scope and in none: pro_ends is written in each scope a Pro change runs
      // in, and only record_free_period runs as the role.
      pgPolicy('free_periods_free_period', {
        to: freePeriodRole,
        using: sql`true`,
        withCheck: sql`true`,
      }),
    ],
  },
)

/**
 * The paid invoices of a channel's Subscription, as the release before blocks kept them
 * (stillstats#20). This release writes none: the previous images read it, migration 0041 copied
 * its rows onto their owners' `userSubscriptionPayments`, and the remove release drops it. The
 * channel's members and its channel scope only read it, the channel scope so a deletion counts
 * its rows. It cascades from its channel (ADR 0006).
 */
export const subscriptionPayments = pgTable(
  'subscription_payments',
  {
    stripeInvoiceId: text('stripe_invoice_id').primaryKey(),
    channelId: channelIdColumn(),
  },
  (t) => [
    index('subscription_payments_channel_id_idx').on(t.channelId),
    webPolicy('subscription_payments', 'select', sql`${t.channelId} in ${userChannelIds}`),
    workerScopePolicy('subscription_payments', 'channel', 'select', isScopeChannel(t.channelId)),
    billingPolicy('subscription_payments'),
  ],
)
