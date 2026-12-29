// Limits: these tests drive the fake with the real stripe-node client, so they show that the client
// reaches it and reads its answers. They cannot prove Stripe's own validation of a Checkout
// Session, the parameters Managed Payments accepts, its eligibility review, how Stripe stamps a
// cancellation or prorates one, or the refund rules of Managed Payments. Nick's walk of Pro
// on production (creator-analytics#791) covers those.
import Stripe from 'stripe'
import { describe, expect, onTestFinished, test } from 'vitest'
import { type FakeStripe, startFakeStripe } from './index.ts'

const periodStart = new Date('2026-11-01T00:00:00Z')
const periodEnd = new Date('2026-12-01T00:00:00Z')
const seconds = (date: Date) => date.getTime() / 1000

async function started(): Promise<{ stripe: FakeStripe; client: Stripe }> {
  const stripe = await startFakeStripe()
  onTestFinished(() => stripe.close())
  const { host, port, protocol } = stripe
  return {
    stripe,
    client: new Stripe('sk_test_fake', { host, port, protocol, maxNetworkRetries: 0 }),
  }
}

describe('fake Stripe SDK wire conformance', () => {
  test('a search finds a subscription by its metadata, once a minute has passed since it was made', async () => {
    const { stripe, client } = await started()
    stripe.addSubscription({
      id: 'sub_fake',
      customer: 'cus_fake',
      periodStart,
      periodEnd,
      amountPaid: 700,
      metadata: { user: 'user-1' },
    })
    const found = async (user: string) =>
      (await client.subscriptions.search({ query: `metadata['user']:'${user}'` })).data

    expect(await found('user-1')).toEqual([])
    stripe.setNow(new Date(Date.now() + 61_000))
    expect(await found('user-1')).toMatchObject([{ id: 'sub_fake' }])
    expect(await found('user-2')).toEqual([])
  })

  test('Checkout Session, Customer Portal, and idempotency key replay/conflict match stripe-node expectations', async () => {
    const { stripe, client } = await started()
    stripe.addSubscription({
      id: 'sub_fake',
      customer: 'cus_fake',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })

    const session = await client.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: 'price_test_monthly', quantity: 1 }],
      success_url: 'http://localhost/app/settings',
    })
    expect(session.url).toBe(`${stripe.origin}/c/pay/${session.id}`)

    // The list is newest first, in pages, from a creation time on; only an open session expires or
    // takes a payment, and neither leaves it a URL.
    stripe.setNow(new Date((session.created + 1) * 1000))
    const second = await client.checkout.sessions.create({ mode: 'subscription' })
    const listed: string[] = []
    for await (const each of client.checkout.sessions.list({ limit: 1 })) listed.push(each.id)
    expect(listed).toEqual([second.id, session.id])
    const none = await client.checkout.sessions.list({ created: { gte: second.created + 1 } })
    expect(none.data).toEqual([])
    const expired = await client.checkout.sessions.expire(second.id)
    expect([expired.status, expired.url]).toEqual(['expired', null])
    await expect(client.checkout.sessions.expire(second.id)).rejects.toMatchObject({
      statusCode: 400,
    })
    expect(stripe.completeCheckout(second.id, 'sub_fake')).toBe(false)
    expect(stripe.completeCheckout(session.id, 'sub_fake')).toBe(true)
    expect(
      await client.checkout.sessions.retrieve(session.id, { expand: ['subscription'] }),
    ).toMatchObject({ status: 'complete', url: null, subscription: { id: 'sub_fake' } })

    const portal = await client.billingPortal.sessions.create({
      customer: 'cus_fake',
      return_url: 'http://localhost/app/settings',
    })
    expect(portal.url).toBe(`${stripe.origin}/p/session/${portal.id}`)

    // Same key on same route replays without running twice; same key on another route is refused.
    const createSchedule = () =>
      client.subscriptionSchedules.create(
        { from_subscription: 'sub_fake' },
        { idempotencyKey: 'idem-1' },
      )
    const [first, replay] = [await createSchedule(), await createSchedule()]
    expect(replay.id).toBe(first.id)
    expect(first.lastResponse.headers).not.toHaveProperty('idempotent-replayed')
    expect(replay.lastResponse.headers).toMatchObject({ 'idempotent-replayed': 'true' })
    expect(stripe.scheduleRequests.map(({ action }) => action)).toEqual(['create'])
    await expect(
      client.checkout.sessions.create(
        { mode: 'subscription', success_url: 'http://localhost/' },
        { idempotencyKey: 'idem-1' },
      ),
    ).rejects.toMatchObject({ statusCode: 400, type: 'StripeIdempotencyError' })
    await expect(
      client.subscriptionSchedules.create(
        { from_subscription: 'sub_other' },
        { idempotencyKey: 'idem-1' },
      ),
    ).rejects.toMatchObject({ statusCode: 400, type: 'StripeIdempotencyError' })

    // A 500 response on an idempotency key is cached and rejects different parameters on retry.
    const sub = await client.subscriptions.retrieve('sub_fake', {
      expand: ['latest_invoice.payments'],
    })
    const paymentIntent = (sub.latest_invoice as Stripe.Invoice).payments?.data[0]?.payment
      .payment_intent as string
    stripe.failRefunds(500)
    await expect(
      client.refunds.create(
        { payment_intent: paymentIntent, amount: 400 },
        { idempotencyKey: 'idem-500' },
      ),
    ).rejects.toMatchObject({ statusCode: 500 })
    stripe.failRefunds(null)
    await expect(
      client.refunds.create(
        { payment_intent: paymentIntent, amount: 400 },
        { idempotencyKey: 'idem-500' },
      ),
    ).rejects.toMatchObject({ statusCode: 500 })
    await expect(
      client.refunds.create(
        { payment_intent: paymentIntent, amount: 200 },
        { idempotencyKey: 'idem-500' },
      ),
    ).rejects.toMatchObject({ statusCode: 400, type: 'StripeIdempotencyError' })
  })

  test('Prices, Subscriptions, cancellation, and refunds deserialize cleanly via stripe-node', async () => {
    const { stripe, client } = await started()
    stripe.addPrice({ id: 'price_test_annual', unitAmount: 7000, interval: 'year' })
    stripe.addSubscription({
      id: 'sub_fake',
      customer: 'cus_fake',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })

    const price = await client.prices.retrieve('price_test_annual')
    expect(price).toMatchObject({
      id: 'price_test_annual',
      currency: 'usd',
      unit_amount: 7000,
      recurring: { interval: 'year', interval_count: 1 },
    })
    await expect(client.prices.retrieve('price_missing')).rejects.toMatchObject({ statusCode: 404 })

    const sub = await client.subscriptions.retrieve('sub_fake', {
      expand: ['latest_invoice.payments'],
    })
    expect(sub.status).toBe('active')
    const invoice = sub.latest_invoice as Stripe.Invoice
    const paymentIntent = invoice.payments?.data[0]?.payment.payment_intent as string
    const failedId = stripe.addRefund({ paymentIntent, amount: 300, status: 'failed' })
    const canceledId = stripe.addRefund({ paymentIntent, amount: 300, status: 'canceled' })
    const listedRefunds = await client.refunds.list({ payment_intent: paymentIntent })
    expect(listedRefunds.data.map(({ id, amount, status }) => ({ id, amount, status }))).toEqual([
      { id: canceledId, amount: 300, status: 'canceled' },
      { id: failedId, amount: 300, status: 'failed' },
    ])
    expect(listedRefunds.has_more).toBe(false)
    const firstPage = await client.refunds.list({ payment_intent: paymentIntent, limit: 1 })
    expect(firstPage.data.map(({ id }) => id)).toEqual([canceledId])
    expect(firstPage.has_more).toBe(true)
    stripe.failLaterRefundPages(503)
    expect(
      (await client.refunds.list({ payment_intent: paymentIntent, limit: 1 })).data.map(
        ({ id }) => id,
      ),
    ).toEqual([canceledId])
    await expect(
      client.refunds.list({ payment_intent: paymentIntent, limit: 1, starting_after: canceledId }),
    ).rejects.toMatchObject({ statusCode: 503 })
    stripe.failLaterRefundPages(null)
    const secondPage = await client.refunds.list({
      payment_intent: paymentIntent,
      limit: 1,
      starting_after: canceledId,
    })
    expect(secondPage.data.map(({ id }) => id)).toEqual([failedId])
    expect(secondPage.has_more).toBe(false)
    await expect(
      client.refunds.list({ payment_intent: paymentIntent, starting_after: 're_missing' }),
    ).rejects.toMatchObject({ statusCode: 400 })
    const refund = await client.refunds.create({ payment_intent: paymentIntent, amount: 700 })
    expect(refund.status).toBe('succeeded')
    await expect(
      client.refunds.create({ payment_intent: paymentIntent, amount: 1 }),
    ).rejects.toMatchObject({ statusCode: 400 })

    const canceled = await client.subscriptions.cancel('sub_fake')
    expect(canceled.status).toBe('canceled')
  })

  test('proration preview and always_invoice block add (paid, declined + void, action required)', async () => {
    const { stripe, client } = await started()
    stripe.addPrice({ id: 'price_test_block', unitAmount: 700 })
    stripe.addSubscription({
      id: 'sub_fake',
      customer: 'cus_fake',
      periodStart,
      periodEnd,
      amountPaid: 700,
      price: 'price_test_block',
      quantity: 1,
    })
    stripe.setProration('sub_fake', 350)

    const prorationDate = seconds(periodStart) + 86_400
    // Pin the fake clock away from the preview's proration_date so the paid invoice cannot pass
    // by silently billing from the clock instead of the update's proration_date.
    stripe.setNow(new Date('2026-11-15T00:00:00Z'))

    const sub = await client.subscriptions.retrieve('sub_fake')
    const itemId = sub.items.data[0]?.id ?? ''
    const preview = await client.invoices.createPreview({
      subscription: 'sub_fake',
      subscription_details: {
        items: [{ id: itemId, quantity: 2 }],
        proration_date: prorationDate,
      },
    })
    expect(preview.lines.data.some((line) => line.amount === 350)).toBe(true)

    stripe.setCard('sub_fake', 'declines')
    const declined = await client.subscriptions.update('sub_fake', {
      items: [{ id: itemId, quantity: 2 }],
      payment_behavior: 'pending_if_incomplete',
      proration_behavior: 'always_invoice',
      expand: ['latest_invoice.payments'],
    })
    expect(declined.pending_update).toBeTruthy()
    const openInvoiceId = (declined.latest_invoice as Stripe.Invoice).id
    const voided = await client.invoices.voidInvoice(openInvoiceId)
    expect(voided.status).toBe('void')
    expect((await client.subscriptions.retrieve('sub_fake')).pending_update).toBeNull()

    stripe.setCard('sub_fake', 'needs_authentication')
    const waiting = await client.subscriptions.update('sub_fake', {
      items: [{ id: itemId, quantity: 2 }],
      payment_behavior: 'pending_if_incomplete',
      proration_behavior: 'always_invoice',
      expand: ['latest_invoice.payments'],
    })
    expect(waiting.pending_update).toBeTruthy()
    expect(waiting.items.data[0]?.quantity).toBe(1)
    const waitingInvoice = waiting.latest_invoice as Stripe.Invoice
    expect(waitingInvoice.status).toBe('open')
    const waitingIntent = waitingInvoice.payments?.data[0]?.payment.payment_intent as string
    expect((await client.paymentIntents.retrieve(waitingIntent)).status).toBe('requires_action')
    await client.invoices.voidInvoice(waitingInvoice.id)

    stripe.setCard('sub_fake', 'pays')
    const paid = await client.subscriptions.update('sub_fake', {
      items: [{ id: itemId, quantity: 2 }],
      payment_behavior: 'pending_if_incomplete',
      proration_behavior: 'always_invoice',
      proration_date: prorationDate,
      expand: ['latest_invoice.payments'],
    })
    expect(paid.pending_update).toBeNull()
    expect(paid.items.data[0]?.quantity).toBe(2)
    const paidInvoice = paid.latest_invoice as Stripe.Invoice
    expect(paidInvoice).toMatchObject({ status: 'paid', amount_paid: 350 })
    expect(
      paidInvoice.lines.data.map(({ amount, period, parent }) => ({
        amount,
        period,
        proration: parent?.subscription_item_details?.proration,
      })),
    ).toEqual([
      {
        amount: 350,
        period: { start: prorationDate, end: seconds(periodEnd) },
        proration: true,
      },
    ])
  })

  test('Customer Portal configurations and Subscription Schedule lifecycle (create, update, advance, release)', async () => {
    const { stripe, client } = await started()
    const config = await client.billingPortal.configurations.create({
      business_profile: { headline: 'Stillstats' },
      features: { invoice_history: { enabled: true } },
    })
    const listed = await client.billingPortal.configurations.list({ active: true })
    expect(listed.data.map((c) => c.id)).toContain(config.id)

    stripe.addPrice({ id: 'price_test_block', unitAmount: 900 })
    stripe.addSubscription({
      id: 'sub_fake',
      customer: 'cus_fake',
      periodStart,
      periodEnd,
      amountPaid: 1800,
      price: 'price_test_block',
      quantity: 2,
    })

    const created = await client.subscriptionSchedules.create({ from_subscription: 'sub_fake' })
    const updated = await client.subscriptionSchedules.update(created.id, {
      metadata: { stillstats_block_removal: 'true' },
      end_behavior: 'release',
      proration_behavior: 'none',
      phases: [
        {
          start_date: seconds(periodStart),
          end_date: seconds(periodEnd),
          items: [{ price: 'price_test_block', quantity: 2 }],
        },
        {
          items: [{ price: 'price_test_block', quantity: 1 }],
          duration: { interval: 'month' },
          proration_behavior: 'none',
        },
      ],
    })
    expect(updated.phases).toHaveLength(2)

    stripe.enterNextPhase(created.id)
    const [first, second] = updated.phases
    expect((await client.subscriptionSchedules.retrieve(created.id)).current_phase).toEqual({
      start_date: first?.end_date,
      end_date: second?.end_date,
    })
    const [advanced] = (await client.subscriptions.retrieve('sub_fake')).items.data
    expect(advanced).toMatchObject({
      quantity: 1,
      current_period_start: seconds(periodEnd),
      current_period_end: seconds(new Date('2027-01-01T00:00:00Z')),
    })

    const released = await client.subscriptionSchedules.release(created.id)
    expect(released.status).toBe('released')
    expect((await client.subscriptions.retrieve('sub_fake')).schedule).toBeNull()
  })

  test('a second cancellation of a canceled subscription is refused', async () => {
    const { stripe, client } = await started()
    stripe.addSubscription({
      id: 'sub_fake',
      customer: 'cus_fake',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    await client.subscriptions.cancel('sub_fake')

    await expect(client.subscriptions.cancel('sub_fake')).rejects.toMatchObject({ statusCode: 400 })
    expect(stripe.cancellations).toHaveLength(1)
  })

  test('an update that names another item is refused and changes nothing', async () => {
    const { stripe, client } = await started()
    stripe.addPrice({ id: 'price_test_block', unitAmount: 700 })
    stripe.addSubscription({
      id: 'sub_fake',
      customer: 'cus_fake',
      periodStart,
      periodEnd,
      amountPaid: 700,
      itemId: 'si_fake',
      price: 'price_test_block',
      quantity: 1,
    })

    const updating = client.subscriptions.update('sub_fake', {
      items: [{ id: 'si_other', quantity: 2 }],
    })

    await expect(updating).rejects.toMatchObject({ statusCode: 400 })
    expect(
      (await client.subscriptions.retrieve('sub_fake')).items.data.map(({ quantity }) => quantity),
    ).toEqual([1])
  })

  test('voiding an invoice that is not open is refused', async () => {
    const { stripe, client } = await started()
    stripe.addSubscription({
      id: 'sub_fake',
      customer: 'cus_fake',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    const sub = await client.subscriptions.retrieve('sub_fake')
    const paidInvoiceId = String(sub.latest_invoice)

    await expect(client.invoices.voidInvoice(paidInvoiceId)).rejects.toMatchObject({
      statusCode: 400,
    })
  })

  test('updating or releasing a released or canceled schedule is refused', async () => {
    const { stripe, client } = await started()
    stripe.addPrice({ id: 'price_test_block', unitAmount: 900 })
    stripe.addSubscription({
      id: 'sub_fake',
      customer: 'cus_fake',
      periodStart,
      periodEnd,
      amountPaid: 900,
      price: 'price_test_block',
      quantity: 1,
    })

    const releasedSchedule = await client.subscriptionSchedules.create({
      from_subscription: 'sub_fake',
    })
    await client.subscriptionSchedules.release(releasedSchedule.id)
    await expect(client.subscriptionSchedules.release(releasedSchedule.id)).rejects.toMatchObject({
      statusCode: 400,
    })
    await expect(
      client.subscriptionSchedules.update(releasedSchedule.id, { end_behavior: 'release' }),
    ).rejects.toMatchObject({ statusCode: 400 })

    const canceledSchedule = await client.subscriptionSchedules.create({
      from_subscription: 'sub_fake',
    })
    await client.subscriptions.cancel('sub_fake')
    await expect(
      client.subscriptionSchedules.update(canceledSchedule.id, { end_behavior: 'release' }),
    ).rejects.toMatchObject({ statusCode: 400 })
  })
})
