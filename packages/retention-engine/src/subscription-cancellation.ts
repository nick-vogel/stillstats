import Stripe from 'stripe'

/**
 * Cancels the Stripe subscription of a deleted account at once and refunds the unused part
 * (ADR 0022, ADR 0024), or of a deleted channel, a cancellation the release before blocks left
 * pending.
 */
export interface SubscriptionCanceller {
  /**
   * Safe to run again from any point: a canceled subscription is not canceled again, and a
   * refund this or another cancellation of the subscription already made is not made again. The
   * channel is a channel deletion's of the release before blocks, which the refund's metadata
   * names; an account deletion names none.
   */
  cancelAndRefund(
    subscriptionId: string,
    cancellation: { cancellationId: string; channelId?: string },
  ): Promise<void>
}

/** The fake Stripe server's address, which a test points the client at in place of Stripe's. */
export interface StripeApi {
  host: string
  port: number
  protocol: 'http' | 'https'
  maxNetworkRetries?: number
}

/**
 * The worker's Stripe key, or undefined when it has none. A key that is neither a secret key,
 * `sk_`, nor a restricted key, `rk_`, throws, so the worker refuses to start with it.
 */
export function stripeSecretKeyOf(
  env: Readonly<Record<string, string | undefined>>,
): string | undefined {
  const secretKey = env.STRIPE_SECRET_KEY
  if (!secretKey) return undefined
  if (!secretKey.startsWith('sk_') && !secretKey.startsWith('rk_'))
    throw new Error('STRIPE_SECRET_KEY is not a secret key, sk_, or a restricted key, rk_')
  return secretKey
}

// The API's metadata key for the channel a subscription made before blocks paid for
// (apps/api/src/billing.ts), and the one that ties a refund to the cancellation that made it.
const channelMetadataKey = 'stillstats_channel_id'
const cancellationMetadataKey = 'stillstats_cancellation_id'
// In its place on a refund that leaves more of the unused part to return: a worker from before
// stillstats#837 ends the cancellation at a refund that carries the key above, and would drop the
// rest, and the alarm with it. The key does not make that worker safe, since it can refund twice
// once a refund by hand is canceled, so no rollback goes back to it (docs/release-notes.md).
const partMetadataKey = 'stillstats_partial_cancellation_id'

/**
 * Stripe's rules here are from docs.stripe.com, checked 2026-11-17. Cancelling with `prorate` and
 * `invoice_now` false ends the subscription at once with no proration credit, which would only
 * land on the customer's credit balance; the cash return is a separate refund against each
 * PaymentIntent that paid the invoice of the current period, since Stripe refunds one at most what
 * is left of it. Under Adaptive Pricing the invoice and its PaymentIntents are in the price's
 * currency, and Stripe refunds that amount in the currency the customer paid at the original rate,
 * so the refund names no currency. Under Managed Payments Link tells the customer
 * of the refund, and the refund includes the tax they paid.
 */
export function createStripeCanceller({
  secretKey,
  stripeApi,
}: {
  secretKey: string
  stripeApi?: StripeApi
}): SubscriptionCanceller {
  const stripe = new Stripe(secretKey, stripeApi ?? {})

  return {
    async cancelAndRefund(subscriptionId, { cancellationId, channelId }) {
      let subscription = await stripe.subscriptions.retrieve(subscriptionId)
      if (subscription.status !== 'canceled') {
        subscription = await stripe.subscriptions.cancel(
          subscriptionId,
          {
            prorate: false,
            invoice_now: false,
            cancellation_details: {
              comment: channelId
                ? `Stillstats deleted the channel it paid for (cancellation ${cancellationId})`
                : `Stillstats deleted the account that paid for it (cancellation ${cancellationId})`,
            },
          },
          { idempotencyKey: `cancel-${cancellationId}` },
        )
      }
      const invoiceId = await periodInvoiceOf(subscription)
      const invoice = await stripe.invoices.retrieve(invoiceId, { expand: ['payments'] })
      if (invoice.status !== 'paid' || invoice.amount_paid <= 0) return

      const unused = unusedAmount(subscription, invoice.amount_paid)
      if (unused <= 0) return
      const payments = await paidPaymentsOf(invoice)

      // Stripe keeps an idempotency key for 24 hours, and a cancellation can be retried after
      // that, so what this cancellation refunded is looked for by its metadata first. A refund of
      // another cancellation of ours counts as made too: a deletion that finds the subscription at
      // Stripe can pend it again once the first cancellation is done (migration 0061). Every
      // payment is read before any is refunded, so a refund made on a later one is known by then.
      let returned = 0
      const open: { paymentIntent: string; left: number }[] = []
      const reopened: typeof open = []
      for (const { paymentIntent, amountPaid } of payments) {
        let left = amountPaid
        let refundedByUs = false
        let givenBack = 0
        for await (const refund of stripe.refunds.list({
          payment_intent: paymentIntent,
          limit: 100,
        })) {
          // docs.stripe.com/refunds ("Handle failed refunds" and "Cancel a refund") and
          // docs.stripe.com/api/refunds/object, read 2026-12-27: a refund whose status is `failed`
          // or `canceled` returned the money to the Stripe balance, so only other refunds lower
          // what is left to refund on the PaymentIntent. One of ours lowers it whatever its status,
          // since a person pays a failed one out (stillstats#671).
          if (refund.metadata?.[cancellationMetadataKey] || refund.metadata?.[partMetadataKey]) {
            returned += refund.amount
            refundedByUs = true
            left -= refund.amount
          } else if (refund.status === 'failed' || refund.status === 'canceled') {
            givenBack += refund.amount
          } else {
            left -= refund.amount
          }
        }
        if (!refundedByUs) open.push({ paymentIntent, left })
        // A payment of ours is refunded again only for what a refund made by hand gave back.
        else reopened.push({ paymentIntent, left: Math.min(left, givenBack) })
      }

      let due = unused - returned
      const planned: { paymentIntent: string; amount: number }[] = []
      for (const { paymentIntent, left } of [...open, ...reopened]) {
        const amount = Math.min(due, left)
        if (amount <= 0) continue
        planned.push({ paymentIntent, amount })
        due -= amount
      }
      // What the invoice took outside a PaymentIntent, such as a payment Stripe only recorded,
      // cannot be refunded here, so the alarm hands the share it covers to a person.
      const elsewhere =
        invoice.amount_paid - payments.reduce((sum, { amountPaid }) => sum + amountPaid, 0)
      const uncovered = Math.min(due, elsewhere)

      for (const [index, { paymentIntent, amount }] of planned.entries()) {
        const finishes = index === planned.length - 1 && uncovered <= 0
        // docs.stripe.com/api/idempotent_requests and docs.stripe.com/error-low-level, read
        // 2026-12-27: Stripe caches a POST's result once execution starts, including 500 errors,
        // and refuses the same idempotency key with different parameters. Including the amount
        // gives a retry a new key when a manual refund lowers the amount requested between
        // attempts. An unchanged amount keeps the same key and can replay a cached failure until
        // the alarm, rather than retrying under a fresh key, so an operator reconciles the original
        // request before attempting another payment. What this cancellation returned before, on every
        // payment, tells its refunds apart, and the PaymentIntent is no part of the key: when another
        // payment has room by then, Stripe refuses the key on it, rather than paying the same share
        // twice.
        const after = returned === 0 ? '' : `-after-${returned}`
        await stripe.refunds.create(
          {
            payment_intent: paymentIntent,
            amount,
            metadata: {
              [finishes ? cancellationMetadataKey : partMetadataKey]: cancellationId,
              ...(channelId && { [channelMetadataKey]: channelId }),
            },
          },
          { idempotencyKey: `refund-${cancellationId}-${amount}${after}` },
        )
        returned += amount
      }

      if (uncovered > 0) {
        throw new Error(
          `The paid invoice ${invoiceId} names no PaymentIntent to refund ${uncovered} of its unused part from`,
        )
      }
    },
  }

  /**
   * The payments that paid the invoice through a PaymentIntent, which a refund has to name one of.
   * docs.stripe.com/api/invoice-payment/object and /list, read 2026-12-28: an invoice's `payments`
   * hold every attempt, of which only a `paid` one took money, its `amount_paid`, and an invoice's
   * read holds "the first handful", so the rest are listed.
   */
  async function paidPaymentsOf(
    invoice: Stripe.Invoice,
  ): Promise<{ paymentIntent: string; amountPaid: number }[]> {
    const payments = invoice.payments?.has_more
      ? await stripe.invoicePayments
          .list({ invoice: invoice.id, limit: 100 })
          .autoPagingToArray({ limit: 10_000 })
      : (invoice.payments?.data ?? [])
    return payments.flatMap(({ status, amount_paid, payment }) => {
      const { payment_intent } = payment
      const paymentIntent = typeof payment_intent === 'string' ? payment_intent : payment_intent?.id
      return status === 'paid' && amount_paid && paymentIntent
        ? [{ paymentIntent, amountPaid: amount_paid }]
        : []
    })
  }

  /**
   * The invoice that charged the subscription's current period: the newest of its invoices with a
   * line of the item that is no proration and starts at the item's `current_period_start`, the
   * first payment, a renewal, or a plan switch that started a new period. Not `latest_invoice`,
   * which after a block added at once (stillstats#17) is that add's invoice of its proration
   * alone. docs.stripe.com/api/invoices/list, read 2026-11-28: a subscription's invoices list
   * "sorted by creation date, with the most recently created invoices appearing first", up to 100
   * a page, more than one period's adds hold; /api/invoices/create_preview names
   * `parent.subscription_item_details.proration` the mark of a proration line. A subscription
   * whose invoices hold no such line throws, so the cancellation stays pending and its alarm names
   * it.
   */
  async function periodInvoiceOf(subscription: Stripe.Subscription): Promise<string> {
    const item = subscription.items.data[0]
    if (!item) throw new Error(`The subscription ${subscription.id} has no item`)
    const invoices = await stripe.invoices.list({ subscription: subscription.id, limit: 100 })
    const charged = invoices.data.find((invoice) =>
      invoice.lines.data.some(
        (line) =>
          line.parent?.subscription_item_details?.proration === false &&
          line.period.start === item.current_period_start,
      ),
    )
    if (!charged) {
      throw new Error(`No invoice of ${subscription.id} charged its current period`)
    }
    return charged.id
  }
}

/**
 * The paid amount's share of the period left after the subscription ended, rounded to the
 * currency's smallest unit. Uses Stripe's time rather than the worker's clock, so retries agree on
 * the unused share. Stripe's `ended_at`, not its `canceled_at`: a subscription canceled at period
 * end keeps the time of the request as its `canceled_at` though it ran to the end of the period it
 * paid for.
 */
function unusedAmount(subscription: Stripe.Subscription, amountPaid: number): number {
  const item = subscription.items.data[0]
  const endedAt = subscription.ended_at
  if (!item || endedAt === null) {
    throw new Error(`The canceled subscription ${subscription.id} has no period or end time`)
  }
  const period = item.current_period_end - item.current_period_start
  if (period <= 0) return 0
  const unused = Math.min(Math.max(item.current_period_end - endedAt, 0), period)
  return Math.round((amountPaid * unused) / period)
}
