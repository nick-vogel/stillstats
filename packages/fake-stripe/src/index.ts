import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

/**
 * Stripe's API at the HTTP level, for every test that would otherwise call Stripe, as the real
 * stripe-node client calls it: point the client's `host`, `port` and `protocol` here. It answers
 * `POST /v1/checkout/sessions` with a Checkout Session whose URL is on this server, the sessions'
 * list, a session's read and its expiry;
 * `POST /v1/billing_portal/sessions` with a Customer Portal session whose URL is on this server;
 * the Customer Portal configurations' list, creation and update; a seeded subscription's reads,
 * its quantity update, the preview of its next invoice, its immediate cancellation, which cancels
 * an attached schedule too, the list of its
 * invoices, an invoice's read and void, the list of an invoice's payments, a PaymentIntent's read,
 * and refunds of an invoice's payment; a subscription schedule made from it, its update, read and release (stillstats#23); a
 * seeded price's read; and 400 to any route it does not serve. A request repeated under its
 * idempotency key with the same route and parameters answers the first one's answer (including a
 * 400 or 500), and with another route or different parameters answers 400 `idempotency_error`, as
 * Stripe does. A change made in the Portal, a
 * schedule's next phase, or a payment on an invoice's hosted page, reaches the API only through
 * Stripe's webhook, so a test builds that event itself; the update it serves is the one a block of
 * Pro sends (stillstats#22, stillstats#17).
 *
 * It checks none of Stripe's own rules for a session, a configuration, an update or a
 * cancellation, and prorates nothing of its own: a preview answers the proration a test seeds; a
 * change of quantity with `create_prorations` leaves that amount pending for the next preview, as
 * Stripe leaves a pending proration invoice item; and one with `always_invoice` invoices it at once
 * and charges the card the test set (`setCard`), with `pending_if_incomplete` keeping the quantity
 * as a pending update until a void of the invoice discards it. It refuses a refund only over its
 * payment's unrefunded remainder (ignoring refunds whose status is `failed` or `canceled`), so it
 * cannot prove Stripe accepts what the client sends, that Managed Payments takes it, the tax
 * Stripe adds to an invoice, or what a real card or bank does.
 * The walk of Pro on production (creator-analytics#791) covers those.
 */
export interface FakeStripe {
  readonly origin: string
  readonly host: string
  readonly port: number
  readonly protocol: 'http'
  /** Every request it answered, in the order they arrived, an outage's included. */
  readonly requests: FakeStripeRequest[]
  /** The form body of every Checkout Session creation, in the order they arrived. */
  readonly checkoutSessions: URLSearchParams[]
  /** The form body of every Customer Portal session request, in the order they arrived. */
  readonly portalSessions: URLSearchParams[]
  /**
   * The form body of every Customer Portal configuration it created or updated, in the order they
   * arrived, with the ID of the one updated, or null for a creation.
   */
  readonly portalConfigurations: { configuration: string | null; params: URLSearchParams }[]
  /** The parameters and idempotency key of every subscription update it accepted. */
  readonly subscriptionUpdates: {
    subscription: string
    params: URLSearchParams
    idempotencyKey: string | null
  }[]
  /** The form body of every invoice preview request it answered. */
  readonly invoicePreviews: URLSearchParams[]
  /** The parameters of every cancellation it accepted. */
  readonly cancellations: { subscription: string; params: URLSearchParams }[]
  /** The form body of every refund it accepted. */
  readonly refunds: URLSearchParams[]
  /**
   * Every subscription schedule creation, update and release it accepted, in the order they
   * arrived: the schedule's ID (null for a creation), the form body and the idempotency key.
   */
  readonly scheduleRequests: FakeScheduleRequest[]
  /**
   * Seeds a subscription with its latest invoice, which bills its period in one line of the
   * amount paid, and, when that took a payment, its PaymentIntent, whose id it answers, or null
   * for an invoice that took nothing. `paymentIntents` answers one ID for each of `payments`, null
   * for one Stripe did not collect.
   */
  addSubscription(subscription: FakeSubscription): {
    paymentIntent: string | null
    paymentIntents: (string | null)[]
  }
  /** Seeds a price, which `GET /v1/prices/:id` reads back; a price it does not hold answers 404. */
  addPrice(price: FakePrice): void
  /**
   * Seeds an earlier refund against a seeded PaymentIntent, such as one made by hand or one that
   * later failed, and answers its ID. Does not record in `refunds`, which holds only accepted
   * `POST /v1/refunds` calls.
   */
  addRefund(refund: FakeRefund): string
  /** Moves a refund it holds to another status, such as one a person canceled in the Dashboard. */
  setRefundStatus(id: string, status: FakeRefundStatus): void
  /**
   * The amount, in the currency's smallest unit, of the proration line a preview of the
   * subscription's next invoice answers for the change it previews, and of the proration an
   * accepted change of quantity leaves pending or invoices at once: 0 until a test sets it.
   */
  setProration(subscriptionId: string, amount: number): void
  /** How the card of the subscription's customer answers a charge: `pays` until a test sets it. */
  setCard(subscriptionId: string, card: FakeCard): void
  /** Seeds a Customer Portal configuration, active unless given, and answers its ID. */
  addPortalConfiguration(configuration: {
    metadata: Record<string, string>
    active?: boolean
  }): string
  /**
   * A test control for the customer who pays on Stripe's page: completes the session with the
   * seeded subscription, and answers whether Stripe took it. An expired or a completed session
   * takes no payment, so it answers false and changes nothing. It sends no event, so the test
   * delivers the webhook's itself.
   */
  completeCheckout(sessionId: string, subscriptionId: string): boolean
  /** Runs the action once, before the session's next expiry is handled, as a request that lands first. */
  beforeCheckoutExpiry(sessionId: string, action: () => unknown): void
  /** Runs the action once, before the next list of Checkout Sessions is read. */
  beforeCheckoutList(action: () => unknown): void
  /**
   * The clock a Checkout Session, a cancellation, a schedule's release and each answer's Date
   * header are stamped with: system time until a test sets it.
   */
  setNow(now: Date): void
  /** Every later expiry of a Checkout Session answers this HTTP status with a Stripe error; null ends it. */
  failCheckoutExpiries(status: number | null): void
  /** Every later read of one Checkout Session answers this HTTP status with a Stripe error; null ends it. */
  failCheckoutReads(status: number | null): void
  /**
   * Every later refund request answers this HTTP status with a Stripe error, or only those of one
   * PaymentIntent when it is given; null ends it.
   */
  failRefunds(status: number | null, paymentIntent?: string): void
  /** Every later refund list page after the first answers this HTTP status with a Stripe error; null ends it. */
  failLaterRefundPages(status: number | null): void
  /** Every later subscription update answers this HTTP status with a Stripe error; null ends it. */
  failUpdates(status: number | null): void
  /** Every later void of an invoice answers this HTTP status with a Stripe error; null ends it. */
  failVoids(status: number | null): void
  /**
   * Every later subscription schedule request answers this HTTP status with a Stripe error, or
   * only those of the actions named, whose message names the action; null ends it.
   */
  failSchedules(status: number | null, ...actions: FakeScheduleAction[]): void
  /**
   * A test control for a schedule's phase transition, which Stripe makes at the period end: the
   * schedule's next phase becomes its current one, and its subscription's item takes that phase's
   * quantity and period. It sends no event, so the test delivers the subscription's update itself.
   */
  enterNextPhase(scheduleId: string): void
  /**
   * Every later Customer Portal configuration request, a list, a creation or an update, answers
   * this HTTP status with a Stripe error; null ends it.
   */
  failPortalConfigurations(status: number | null): void
  /** Every later request answers this HTTP status with a Stripe error, an outage; null ends it. */
  failAll(status: number | null): void
  /**
   * Every later request waits this many milliseconds before it is answered, a slow or hanging
   * Stripe; null ends it.
   */
  delay(ms: number | null): void
  close(): Promise<void>
}

/**
 * A card as a charge finds it: one that pays, one its bank declines, whose PaymentIntent then
 * requires a payment method, and one that needs 3D Secure, whose PaymentIntent requires action
 * (docs.stripe.com/billing/subscriptions/overview, "Payment statuses", read 2026-11-28).
 */
export type FakeCard = 'pays' | 'declines' | 'needs_authentication'

export interface FakeStripeRequest {
  method: string
  path: string
  idempotencyKey: string | null
}

/** What a subscription schedule request does: `retrieve` is its read. */
export type FakeScheduleAction = 'create' | 'update' | 'retrieve' | 'release'

export interface FakeScheduleRequest {
  action: Exclude<FakeScheduleAction, 'retrieve'>
  /** The schedule's ID; null for a creation. */
  schedule: string | null
  params: URLSearchParams
  idempotencyKey: string | null
}

export interface FakeSubscription {
  id: string
  customer: string
  /** Stripe's status of it, `active` unless given. */
  status?: string
  periodStart: Date
  periodEnd: Date
  /**
   * What its latest invoice's payment took, in the currency's smallest unit: for an unpaid invoice,
   * a partial payment, or 0 for none.
   */
  amountPaid: number
  /** Whether its latest invoice is paid in full, true unless given; an unpaid one is open. */
  invoicePaid?: boolean
  /**
   * The payments of its latest invoice, in the order Stripe lists them, for one paid by more than
   * one: a single payment of `amountPaid` unless given.
   */
  payments?: FakeInvoicePayment[]
  /** When Stripe canceled it, for one seeded as already canceled; null unless given. */
  canceledAt?: Date
  /** When it ended, for one seeded as already ended; null unless given. */
  endedAt?: Date
  /** Its metadata, none unless given. */
  metadata?: Record<string, string>
  /** Its one item's ID, `si_` and its own ID unless given. */
  itemId?: string
  /**
   * What the phase of a schedule made from it answers beside its dates and its item's price and
   * quantity, such as `discounts`, and what that item does: none unless given.
   */
  phaseSettings?: { phase?: object; item?: object }
  /**
   * The ID of its one item's price, which the test seeded with `addPrice` and the item reads back
   * whole; none unless given, an item with no price.
   */
  price?: string
  /** Its one item's quantity, the number of blocks: 1 unless given. */
  quantity?: number
  /**
   * Whether it is set to cancel at the end of its paid period, as the Customer Portal's cancel
   * sets it, which also sets `cancel_at` to that end: false unless given.
   */
  cancelAtPeriodEnd?: boolean
}

/** One payment of an invoice (docs.stripe.com/api/invoice-payment/object, read 2026-12-28). */
export interface FakeInvoicePayment {
  amount: number
  /** Stripe's status of it, `paid` unless given. */
  status?: 'open' | 'paid' | 'canceled'
  /** Whether Stripe only recorded it (`payment_record`), so no PaymentIntent took it: false unless given. */
  recordedOnly?: boolean
}

export interface FakePrice {
  id: string
  /**
   * In the currency's smallest unit; null reads back as a tiered price, which Stripe gives no
   * `unit_amount`.
   */
  unitAmount: number | null
  /** `month` unless given. */
  interval?: 'week' | 'month' | 'year'
}

interface HeldPrice extends Required<FakePrice> {
  currency: string
  product: string
}

/** How many of an invoice's payments its own read holds, Stripe's "first handful" of them. */
const embeddedPayments = 10

/**
 * Stripe's refund statuses (docs.stripe.com/api/refunds/object, read 2026-12-27). A `failed` or
 * `canceled` refund returned the money to the Stripe balance and does not reduce what is left to
 * refund.
 */
export type FakeRefundStatus = 'pending' | 'requires_action' | 'succeeded' | 'failed' | 'canceled'

export interface FakeRefund {
  paymentIntent: string
  amount: number
  /** Stripe's status of it, `succeeded` unless given. */
  status?: FakeRefundStatus
  /** Its metadata, none unless given. */
  metadata?: Record<string, string>
}

interface HeldCheckoutSession {
  id: string
  mode: string | null
  clientReferenceId: string | null
  customer: string | null
  metadata: Record<string, string>
  status: 'open' | 'complete' | 'expired'
  /** The ID of the subscription its payment made; null until it completes. */
  subscription: string | null
  created: number
}

interface HeldSubscription {
  id: string
  /** When the server took it, which is when search starts to index it. */
  addedAt: number
  customer: string
  status: string
  canceledAt: number | null
  endedAt: number | null
  periodStart: number
  periodEnd: number
  invoiceId: string
  metadata: Record<string, string>
  itemId: string
  price: string | null
  quantity: number
  cancelAtPeriodEnd: boolean
  phaseSettings: { phase?: object; item?: object }
  /** The ID of the schedule attached to it; null for none. */
  schedule: string | null
  /** The quantity a failed payment of an update holds back, and its invoice; null for none. */
  pendingUpdate: { quantity: number; invoice: string; expiresAt: number } | null
}

interface HeldPhase {
  start: number
  end: number
  items: { price: string | null; quantity: number }[]
  prorationBehavior: string | null
  settings: { phase?: object; item?: object }
}

interface HeldSchedule {
  id: string
  customer: string
  subscription: string
  status: 'active' | 'released' | 'canceled'
  releasedSubscription: string | null
  releasedAt: number | null
  canceledAt: number | null
  phases: HeldPhase[]
  /** The index in `phases` of the current one. */
  current: number
  endBehavior: string
  metadata: Record<string, string>
  created: number
}

interface HeldPortalConfiguration {
  id: string
  active: boolean
  metadata: Record<string, string>
  created: number
}

interface HeldLine {
  amount: number
  proration: boolean
  start: number
  end: number
}

interface HeldInvoicePayment {
  id: string
  /** Null for a payment Stripe only recorded. */
  paymentIntent: string | null
  amount: number
  status: 'open' | 'paid' | 'canceled'
}

interface HeldInvoice {
  id: string
  subscription: string
  status: 'paid' | 'open' | 'void'
  amountPaid: number
  currency: string
  payments: HeldInvoicePayment[]
  lines: HeldLine[]
  created: number
}

interface HeldRefund {
  id: string
  paymentIntent: string
  amount: number
  currency: string
  metadata: Record<string, string>
  status: FakeRefundStatus
}

function canonicalParams(params: URLSearchParams): string {
  return new URLSearchParams(
    [...params].sort(([aKey, aValue], [bKey, bValue]) =>
      aKey === bKey ? aValue.localeCompare(bValue) : aKey.localeCompare(bKey),
    ),
  ).toString()
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
}

async function formBody(req: IncomingMessage): Promise<URLSearchParams> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  return new URLSearchParams(Buffer.concat(chunks).toString())
}

/** Stripe's error body, which stripe-node reads into a `StripeError` with the status. */
function stripeError(res: ServerResponse, status: number, message: string): void {
  json(res, status, { error: { type: 'invalid_request_error', message } })
}

/** The `metadata[key]` fields of a form body, as Stripe reads them into its metadata hash. */
function metadataOf(params: URLSearchParams): Record<string, string> {
  const metadata: Record<string, string> = {}
  for (const [key, value] of params) {
    const field = /^metadata\[(.+)\]$/.exec(key)?.[1]
    if (field) metadata[field] = value
  }
  return metadata
}

/** Whether the request's `expand` names the field; stripe-node sends `expand[0]`, `expand[1]`. */
function expands(params: URLSearchParams, field: string): boolean {
  return [...params].some(([key, value]) => key.startsWith('expand[') && value === field)
}

const seconds = (date: Date) => Math.floor(date.getTime() / 1000)

// docs.stripe.com/api/invoice-line-item/object, read 2026-11-27 at 2026-10-28.endive: a line names
// its subscription item under `parent.subscription_item_details`, whose `proration` is true for a
// proration, and its price by ID under `pricing.price_details`.
function lineObject(
  id: string,
  { amount, proration, start, end }: HeldLine,
  {
    currency,
    quantity,
    subscription,
    itemId,
    price,
  }: {
    currency: string
    quantity: number
    subscription: string
    itemId: string
    price: HeldPrice | undefined
  },
) {
  return {
    id,
    object: 'line_item',
    amount,
    currency,
    quantity,
    period: { start, end },
    parent: {
      type: 'subscription_item_details',
      invoice_item_details: null,
      subscription_item_details: {
        invoice_item: null,
        proration,
        proration_details: null,
        subscription,
        subscription_item: itemId,
      },
    },
    pricing: {
      type: 'price_details',
      price_details: { price: price?.id ?? null, product: price?.product ?? null },
    },
  }
}

/** The time `count` calendar months or years after `start`, as a phase's `duration` runs. */
function after(start: number, interval: string, count: number): number {
  const date = new Date(start * 1000)
  if (interval === 'year') date.setUTCFullYear(date.getUTCFullYear() + count)
  else date.setUTCMonth(date.getUTCMonth() + count)
  return seconds(date)
}

/**
 * The `phases[n]` of a schedule update's form body, as Stripe reads them: each phase's
 * `start_date`, then `end_date`, else `duration` from the start, which is the end of the phase
 * before it when unset, its `items` and its `proration_behavior`.
 */
function phasesOf(params: URLSearchParams, firstStart: number): HeldPhase[] | null {
  const indexes = new Set<number>()
  for (const [key] of params) {
    const index = /^phases\[(\d+)\]/.exec(key)?.[1]
    if (index !== undefined) indexes.add(Number(index))
  }
  if (indexes.size === 0) return null
  const phases: HeldPhase[] = []
  for (const index of [...indexes].sort((a, b) => a - b)) {
    const field = (name: string) => params.get(`phases[${index}]${name}`)
    const start = Number(field('[start_date]') ?? phases.at(-1)?.end ?? firstStart)
    const endDate = field('[end_date]')
    const interval = field('[duration][interval]') ?? 'month'
    const count = Number(field('[duration][interval_count]') ?? 1)
    const items: HeldPhase['items'] = []
    for (let item = 0; field(`[items][${item}][price]`) !== null; item++) {
      items.push({
        price: field(`[items][${item}][price]`),
        quantity: Number(field(`[items][${item}][quantity]`) ?? 1),
      })
    }
    phases.push({
      start,
      end: endDate !== null ? Number(endDate) : after(start, interval, count),
      items,
      prorationBehavior: field('[proration_behavior]'),
      settings: {},
    })
  }
  return phases
}

export async function startFakeStripe(): Promise<FakeStripe> {
  const requests: FakeStripeRequest[] = []
  const checkoutSessions: URLSearchParams[] = []
  const portalSessions: URLSearchParams[] = []
  const cancellations: { subscription: string; params: URLSearchParams }[] = []
  const portalConfigurations: { configuration: string | null; params: URLSearchParams }[] = []
  const subscriptionUpdates: {
    subscription: string
    params: URLSearchParams
    idempotencyKey: string | null
  }[] = []
  const invoicePreviews: URLSearchParams[] = []
  const prorations = new Map<string, number>()
  // The proration invoice items each accepted change of quantity left pending, by subscription:
  // their amount and the start of the period they prorate, the update's `proration_date` or now.
  const pendingProrations = new Map<string, { amount: number; start: number }[]>()
  const heldConfigurations: HeldPortalConfiguration[] = []
  const refunds: URLSearchParams[] = []
  const scheduleRequests: FakeScheduleRequest[] = []
  const schedules = new Map<string, HeldSchedule>()
  const subscriptions = new Map<string, HeldSubscription>()
  const invoices = new Map<string, HeldInvoice>()
  const paymentIntents = new Map<string, { status: string }>()
  const cards = new Map<string, FakeCard>()
  const heldRefunds: HeldRefund[] = []
  const prices = new Map<string, HeldPrice>()
  let expiryFailure: number | null = null
  let checkoutReadFailure: number | null = null
  let refundFailure: { status: number; paymentIntent: string | undefined } | null = null
  let laterRefundPageFailure: number | null = null
  let updateFailure: number | null = null
  let voidFailure: number | null = null
  let scheduleFailure: { status: number; actions: FakeScheduleAction[] } | null = null
  let configurationFailure: number | null = null
  let outage: number | null = null
  let latency: number | null = null
  let now: Date | null = null
  const heldSessions: HeldCheckoutSession[] = []
  const beforeExpiry = new Map<string, () => unknown>()
  let beforeList: (() => unknown) | null = null
  let objectCount = 0
  let origin = ''
  const nextId = (prefix: string) => `${prefix}_fake_${++objectCount}`

  function createCheckoutSession(body: URLSearchParams, res: ServerResponse) {
    checkoutSessions.push(body)
    const session: HeldCheckoutSession = {
      id: `cs_test_fake_${heldSessions.length + 1}`,
      mode: body.get('mode'),
      clientReferenceId: body.get('client_reference_id'),
      customer: body.get('customer'),
      metadata: metadataOf(body),
      status: 'open',
      subscription: null,
      created: seconds(now ?? new Date()),
    }
    heldSessions.push(session)
    json(res, 200, checkoutSessionObject(session, false))
  }

  // docs.stripe.com/api/checkout/sessions/object, read 2026-12-27: a session expires 24 hours after
  // its creation unless its request says otherwise, and has a URL only while it is open.
  function checkoutSessionObject(session: HeldCheckoutSession, expandsSubscription: boolean) {
    const paid = session.subscription === null ? undefined : subscriptions.get(session.subscription)
    return {
      id: session.id,
      object: 'checkout.session',
      mode: session.mode,
      client_reference_id: session.clientReferenceId,
      customer: paid?.customer ?? session.customer,
      metadata: session.metadata,
      status: session.status,
      payment_status: session.status === 'complete' ? 'paid' : 'unpaid',
      subscription: expandsSubscription && paid ? subscriptionObject(paid) : session.subscription,
      created: session.created,
      expires_at: session.created + 24 * 60 * 60,
      url: session.status === 'open' ? `${origin}/c/pay/${session.id}` : null,
    }
  }

  // docs.stripe.com/api/checkout/sessions/list and /expire, read 2026-12-27: the list is newest
  // first, `created` filters it, and only an open session can be expired. The docs give no order for
  // two sessions of one second, so those come oldest first, for no caller to lean on their order.
  async function checkoutSessionRoute(
    res: ServerResponse,
    url: URL,
    sessionId: string | null,
    action: 'list' | 'retrieve' | 'expire',
  ) {
    if (action === 'list') {
      const act = beforeList
      beforeList = null
      await act?.()
      const since = Number(url.searchParams.get('created[gte]') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 10)
      const after = url.searchParams.get('starting_after')
      const all = heldSessions
        .filter(({ created }) => created >= since)
        .sort((a, b) => b.created - a.created)
      const start = after === null ? 0 : all.findIndex(({ id }) => id === after) + 1
      const data = all.slice(start, start + limit)
      return json(res, 200, {
        object: 'list',
        data: data.map((each) =>
          checkoutSessionObject(each, expands(url.searchParams, 'data.subscription')),
        ),
        has_more: start + data.length < all.length,
        url: '/v1/checkout/sessions',
      })
    }
    if (action === 'expire' && expiryFailure !== null) {
      return stripeError(res, expiryFailure, 'The fake Stripe server failed this expiry')
    }
    if (action === 'retrieve' && checkoutReadFailure !== null) {
      return stripeError(res, checkoutReadFailure, 'The fake Stripe server failed this read')
    }
    const session = heldSessions.find(({ id }) => id === sessionId)
    if (!session) return stripeError(res, 404, `No such checkout.session: '${sessionId}'`)
    if (action === 'expire') {
      const act = beforeExpiry.get(session.id)
      beforeExpiry.delete(session.id)
      await act?.()
      if (session.status !== 'open') {
        return stripeError(res, 400, `The session ${session.id} is ${session.status}, not open`)
      }
      session.status = 'expired'
    }
    json(res, 200, checkoutSessionObject(session, expands(url.searchParams, 'subscription')))
  }

  // docs.stripe.com/search, read 2026-12-27: a subscription is searchable "in under 1 minute", so one
  // added in the last minute is left out. Only a match on one metadata value is answered.
  function searchSubscriptions(url: URL, res: ServerResponse) {
    const query = url.searchParams.get('query') ?? ''
    const [, key = '', value] = /^metadata\['([^']+)'\]:'([^']*)'$/.exec(query) ?? []
    if (value === undefined) return stripeError(res, 400, `The query ${query} is not supported`)
    const indexedBy = seconds(now ?? new Date()) - 60
    const data = [...subscriptions.values()].filter(
      ({ addedAt, metadata }) => addedAt <= indexedBy && metadata[key] === value,
    )
    json(res, 200, {
      object: 'search_result',
      data: data.map((each) => subscriptionObject(each)),
      has_more: false,
      next_page: null,
      url: '/v1/subscriptions/search',
    })
  }

  function createPortalSession(body: URLSearchParams, res: ServerResponse) {
    portalSessions.push(body)
    const id = nextId('bps')
    json(res, 200, {
      id,
      object: 'billing_portal.session',
      customer: body.get('customer'),
      return_url: body.get('return_url'),
      url: `${origin}/p/session/${id}`,
    })
  }

  // docs.stripe.com/billing/subscriptions/pending-updates, read 2026-11-28: a pending update
  // carries the items it would change, and expires at the period end or 23 hours on, whichever
  // comes first. `latest_invoice` is the invoice's ID unless the request expands it.
  function subscriptionObject(
    subscription: HeldSubscription,
    params: URLSearchParams = new URLSearchParams(),
  ) {
    const price = subscription.price === null ? undefined : prices.get(subscription.price)
    const latest = invoices.get(subscription.invoiceId)
    const expandsLatest =
      expands(params, 'latest_invoice') || expands(params, 'latest_invoice.payments')
    const pending = subscription.pendingUpdate
    return {
      id: subscription.id,
      object: 'subscription',
      created: subscription.periodStart,
      customer: subscription.customer,
      status: subscription.status,
      cancel_at_period_end: subscription.cancelAtPeriodEnd,
      cancel_at: subscription.cancelAtPeriodEnd ? subscription.periodEnd : null,
      canceled_at: subscription.canceledAt,
      ended_at: subscription.endedAt,
      latest_invoice:
        expandsLatest && latest
          ? invoiceObject(latest, expands(params, 'latest_invoice.payments'))
          : subscription.invoiceId,
      pending_update: pending && {
        expires_at: pending.expiresAt,
        subscription_items: [
          { id: subscription.itemId, object: 'subscription_item', quantity: pending.quantity },
        ],
      },
      metadata: subscription.metadata,
      schedule: subscription.schedule,
      items: {
        object: 'list',
        data: [
          {
            id: subscription.itemId,
            object: 'subscription_item',
            quantity: subscription.quantity,
            current_period_start: subscription.periodStart,
            current_period_end: subscription.periodEnd,
            ...(price && { price: priceObject(price) }),
          },
        ],
      },
    }
  }

  // The update a block of Pro sends: `items[0][id]` and `items[0][quantity]`, with whatever
  // `proration_behavior` it names, which it records. A change of quantity under `always_invoice`
  // invoices the seeded proration at once, from its `proration_date` or now, and charges the card;
  // under any other behaviour but `none` it leaves that proration pending.
  function updateSubscription(
    subscription: HeldSubscription,
    body: URLSearchParams,
    res: ServerResponse,
    idempotencyKey: string | null,
  ) {
    if (updateFailure !== null) {
      return stripeError(res, updateFailure, 'The fake Stripe server failed this update')
    }
    const itemId = body.get('items[0][id]')
    const quantity = body.get('items[0][quantity]')
    if (itemId !== null && itemId !== subscription.itemId) {
      return stripeError(res, 400, `No such subscription item: '${itemId}'`)
    }
    if (quantity !== null && Number(quantity) !== subscription.quantity) {
      const behavior = body.get('proration_behavior')
      const start = Number(body.get('proration_date') ?? seconds(now ?? new Date()))
      const amount = prorations.get(subscription.id) ?? 0
      if (behavior === 'always_invoice') {
        const paid = invoiceAtOnce(subscription, {
          amount,
          proration: true,
          start,
          end: subscription.periodEnd,
        })
        if (!paid && body.get('payment_behavior') === 'pending_if_incomplete') {
          const created = seconds(now ?? new Date())
          subscription.pendingUpdate = {
            quantity: Number(quantity),
            invoice: subscription.invoiceId,
            expiresAt: Math.min(subscription.periodEnd, created + 23 * 60 * 60),
          }
        } else {
          subscription.quantity = Number(quantity)
        }
      } else {
        if (behavior !== 'none') {
          pendingProrations.set(subscription.id, [
            ...(pendingProrations.get(subscription.id) ?? []),
            { amount, start },
          ])
        }
        subscription.quantity = Number(quantity)
      }
    }
    subscriptionUpdates.push({ subscription: subscription.id, params: body, idempotencyKey })
    json(res, 200, subscriptionObject(subscription, body))
  }

  /**
   * Finalizes an invoice of the one line for the subscription now, names it the latest, and
   * charges the card the test set; answers whether it paid.
   */
  function invoiceAtOnce(subscription: HeldSubscription, line: HeldLine): boolean {
    const card = cards.get(subscription.id) ?? 'pays'
    const price = subscription.price === null ? undefined : prices.get(subscription.price)
    const paymentIntent = nextId('pi')
    paymentIntents.set(paymentIntent, {
      status:
        card === 'pays'
          ? 'succeeded'
          : card === 'declines'
            ? 'requires_payment_method'
            : 'requires_action',
    })
    const invoice: HeldInvoice = {
      id: nextId('in'),
      subscription: subscription.id,
      status: card === 'pays' ? 'paid' : 'open',
      amountPaid: card === 'pays' ? line.amount : 0,
      currency: price?.currency ?? 'usd',
      payments: [
        {
          id: nextId('inpay'),
          paymentIntent,
          amount: line.amount,
          status: card === 'pays' ? 'paid' : 'open',
        },
      ],
      lines: [line],
      created: seconds(now ?? new Date()),
    }
    invoices.set(invoice.id, invoice)
    subscription.invoiceId = invoice.id
    return card === 'pays'
  }

  // docs.stripe.com/api/invoices/create_preview and the invoice line item object, read 2026-11-27
  // at 2026-10-28.endive: a line is a proration when `parent.subscription_item_details.proration`
  // is true, which Stripe names the way to find the prorations a preview shows; a preview also
  // shows every pending invoice item. It answers a proration line for each pending proration,
  // from its own start, one proration line of the seeded amount from the preview's
  // `subscription_details[proration_date]`, or now, and one line for the next period at the
  // previewed quantity times the item's price. A proration line runs to the period's end.
  function previewInvoice(body: URLSearchParams, res: ServerResponse) {
    const subscriptionId = body.get('subscription') ?? ''
    const subscription = subscriptions.get(subscriptionId)
    if (!subscription) return stripeError(res, 404, `No such subscription: '${subscriptionId}'`)
    invoicePreviews.push(body)
    const price = subscription.price === null ? undefined : prices.get(subscription.price)
    const quantity = Number(
      body.get('subscription_details[items][0][quantity]') ?? subscription.quantity,
    )
    const currency = price?.currency ?? 'usd'
    const context = {
      currency,
      quantity,
      subscription: subscription.id,
      itemId: subscription.itemId,
      price,
    }
    const line = (
      id: string,
      amount: number,
      proration: boolean,
      period: { start: number; end: number },
    ) => lineObject(id, { amount, proration, ...period }, context)
    const proration = prorations.get(subscription.id) ?? 0
    const next = quantity * (price?.unitAmount ?? 0)
    const end = subscription.periodEnd
    const pending = (pendingProrations.get(subscription.id) ?? []).map(({ amount, start }) =>
      line(nextId('il'), amount, true, { start, end }),
    )
    const previewedStart = Number(
      body.get('subscription_details[proration_date]') ?? seconds(now ?? new Date()),
    )
    const lines = [
      ...pending,
      line(nextId('il'), proration, true, { start: previewedStart, end }),
      line(nextId('il'), next, false, { start: end, end: end + (end - subscription.periodStart) }),
    ]
    json(res, 200, {
      id: `upcoming_${nextId('in')}`,
      object: 'invoice',
      currency,
      customer: subscription.customer,
      status: 'draft',
      total: lines.reduce((sum, { amount }) => sum + amount, 0),
      lines: {
        object: 'list',
        data: lines,
        has_more: false,
        url: '/v1/invoices/upcoming/lines',
      },
    })
  }

  function scheduleObject(schedule: HeldSchedule) {
    const phase = schedule.phases[schedule.current]
    return {
      id: schedule.id,
      object: 'subscription_schedule',
      created: schedule.created,
      customer: schedule.customer,
      status: schedule.status,
      subscription: schedule.status === 'released' ? null : schedule.subscription,
      released_subscription: schedule.releasedSubscription,
      released_at: schedule.releasedAt,
      canceled_at: schedule.canceledAt,
      end_behavior: schedule.endBehavior,
      metadata: schedule.metadata,
      current_phase:
        schedule.status === 'active' && phase
          ? { start_date: phase.start, end_date: phase.end }
          : null,
      phases: schedule.phases.map((each) => ({
        start_date: each.start,
        end_date: each.end,
        items: each.items.map(({ price, quantity }) => ({
          price,
          quantity,
          discounts: [],
          tax_rates: [],
          ...each.settings.item,
        })),
        proration_behavior: each.prorationBehavior ?? 'create_prorations',
        discounts: [],
        default_tax_rates: [],
        trial_end: null,
        ...each.settings.phase,
      })),
    }
  }

  // docs.stripe.com/api/subscription_schedules, read 2026-11-27: a schedule made with
  // `from_subscription` alone takes the subscription's item, current period and settings as its one
  // phase, and a subscription holds one schedule at a time. An update replaces the phases it names,
  // dropping the settings it does not pass (the request's params show those it does), its
  // `end_behavior` and its metadata; a release detaches it and leaves the subscription in place.
  // It checks none of Stripe's other rules for the phases.
  function scheduleRoute(
    body: URLSearchParams,
    res: ServerResponse,
    scheduleId: string | null,
    action: FakeScheduleAction,
    idempotencyKey: string | null,
  ) {
    if (
      scheduleFailure !== null &&
      (scheduleFailure.actions.length === 0 || scheduleFailure.actions.includes(action))
    ) {
      return stripeError(
        res,
        scheduleFailure.status,
        `The fake Stripe server failed this ${action}`,
      )
    }
    if (action === 'create') {
      const subscriptionId = body.get('from_subscription') ?? ''
      const subscription = subscriptions.get(subscriptionId)
      if (!subscription) return stripeError(res, 400, `No such subscription: '${subscriptionId}'`)
      if (subscription.schedule !== null) {
        return stripeError(
          res,
          400,
          `The subscription ${subscriptionId} is already attached to a schedule`,
        )
      }
      const schedule: HeldSchedule = {
        id: nextId('sub_sched'),
        customer: subscription.customer,
        subscription: subscription.id,
        status: 'active',
        releasedSubscription: null,
        releasedAt: null,
        canceledAt: null,
        phases: [
          {
            start: subscription.periodStart,
            end: subscription.periodEnd,
            items: [{ price: subscription.price, quantity: subscription.quantity }],
            prorationBehavior: null,
            settings: subscription.phaseSettings,
          },
        ],
        current: 0,
        endBehavior: 'release',
        metadata: metadataOf(body),
        created: seconds(now ?? new Date()),
      }
      schedules.set(schedule.id, schedule)
      subscription.schedule = schedule.id
      scheduleRequests.push({ action, schedule: null, params: body, idempotencyKey })
      return json(res, 200, scheduleObject(schedule))
    }
    const schedule = schedules.get(scheduleId ?? '')
    if (!schedule) return stripeError(res, 404, `No such subscription schedule: '${scheduleId}'`)
    if (action === 'retrieve') return json(res, 200, scheduleObject(schedule))
    if (schedule.status !== 'active') {
      return stripeError(res, 400, `The subscription schedule ${schedule.id} is ${schedule.status}`)
    }
    if (action === 'release') {
      schedule.status = 'released'
      schedule.releasedSubscription = schedule.subscription
      schedule.releasedAt = seconds(now ?? new Date())
      const subscription = subscriptions.get(schedule.subscription)
      if (subscription) subscription.schedule = null
    } else {
      const phases = phasesOf(body, schedule.phases[schedule.current]?.start ?? 0)
      if (phases) {
        schedule.phases = phases
        schedule.current = 0
      }
      const endBehavior = body.get('end_behavior')
      if (endBehavior !== null) schedule.endBehavior = endBehavior
      schedule.metadata = { ...schedule.metadata, ...metadataOf(body) }
    }
    scheduleRequests.push({ action, schedule: schedule.id, params: body, idempotencyKey })
    json(res, 200, scheduleObject(schedule))
  }

  function portalConfigurationObject(configuration: HeldPortalConfiguration) {
    return {
      id: configuration.id,
      object: 'billing_portal.configuration',
      active: configuration.active,
      is_default: false,
      livemode: false,
      created: configuration.created,
      metadata: configuration.metadata,
    }
  }

  function portalConfigurationRoute(
    req: IncomingMessage,
    body: URLSearchParams,
    res: ServerResponse,
    url: URL,
    configurationId: string | null,
  ) {
    if (configurationFailure !== null) {
      return stripeError(res, configurationFailure, 'The fake Stripe server failed this call')
    }
    if (req.method === 'GET' && configurationId === null) {
      const active = url.searchParams.get('active')
      const data = heldConfigurations.filter(
        (held) => active === null || String(held.active) === active,
      )
      return json(res, 200, {
        object: 'list',
        data: data.map(portalConfigurationObject),
        has_more: false,
        url: '/v1/billing_portal/configurations',
      })
    }
    if (req.method !== 'POST') {
      return stripeError(res, 400, `The fake Stripe server does not serve ${req.method} here`)
    }
    let configuration: HeldPortalConfiguration
    if (configurationId === null) {
      configuration = {
        id: nextId('bpc'),
        active: true,
        metadata: {},
        created: seconds(now ?? new Date()),
      }
      heldConfigurations.push(configuration)
    } else {
      const held = heldConfigurations.find(({ id }) => id === configurationId)
      if (!held) return stripeError(res, 404, `No such configuration: '${configurationId}'`)
      configuration = held
    }
    configuration.metadata = { ...configuration.metadata, ...metadataOf(body) }
    if (body.has('active')) configuration.active = body.get('active') === 'true'
    portalConfigurations.push({ configuration: configurationId, params: body })
    json(res, 200, portalConfigurationObject(configuration))
  }

  // docs.stripe.com/api/invoice-payment/object, read 2026-12-28: `amount_paid` is null until the
  // payment is paid.
  function invoicePaymentList(
    invoice: HeldInvoice,
    from: HeldInvoicePayment[],
    limit: number,
  ): object {
    return {
      object: 'list',
      data: from.slice(0, limit).map((payment) => ({
        id: payment.id,
        object: 'invoice_payment',
        invoice: invoice.id,
        status: payment.status,
        amount_requested: payment.amount,
        amount_paid: payment.status === 'paid' ? payment.amount : null,
        currency: invoice.currency,
        payment:
          payment.paymentIntent === null
            ? { type: 'payment_record', payment_record: `pr_${payment.id}` }
            : { type: 'payment_intent', payment_intent: payment.paymentIntent },
      })),
      has_more: from.length > limit,
      url: '/v1/invoice_payments',
    }
  }

  // docs.stripe.com/api/invoices/object, read 2026-11-28: an invoice carries its lines, the URL of
  // its hosted page, and its subscription under `parent.subscription_details`.
  function invoiceObject(invoice: HeldInvoice, withPayments: boolean) {
    const subscription = subscriptions.get(invoice.subscription)
    const price =
      subscription?.price === null || subscription?.price === undefined
        ? undefined
        : prices.get(subscription.price)
    const context = {
      currency: invoice.currency,
      quantity: subscription?.quantity ?? 1,
      subscription: invoice.subscription,
      itemId: subscription?.itemId ?? '',
      price,
    }
    return {
      id: invoice.id,
      object: 'invoice',
      status: invoice.status,
      amount_paid: invoice.amountPaid,
      currency: invoice.currency,
      created: invoice.created,
      hosted_invoice_url: `${origin}/i/${invoice.id}`,
      parent: {
        type: 'subscription_details',
        subscription_details: { subscription: invoice.subscription },
      },
      lines: {
        object: 'list',
        data: invoice.lines.map((line, index) =>
          lineObject(`il_${invoice.id}_${index}`, line, context),
        ),
        has_more: false,
        url: `/v1/invoices/${invoice.id}/lines`,
      },
      ...(withPayments && {
        payments: invoicePaymentList(invoice, invoice.payments, embeddedPayments),
      }),
    }
  }

  // The fields of docs.stripe.com/api/prices/object that a Stillstats read touches, checked
  // 2026-11-19: `unit_amount` and `unit_amount_decimal` are set only for `billing_scheme=per_unit`.
  function priceObject(price: HeldPrice) {
    const perUnit = price.unitAmount !== null
    return {
      id: price.id,
      object: 'price',
      active: true,
      billing_scheme: perUnit ? 'per_unit' : 'tiered',
      currency: price.currency,
      custom_unit_amount: null,
      livemode: false,
      product: price.product,
      recurring: {
        interval: price.interval,
        interval_count: 1,
        trial_period_days: null,
        usage_type: 'licensed',
      },
      tiers_mode: perUnit ? null : 'graduated',
      type: 'recurring',
      unit_amount: price.unitAmount,
      unit_amount_decimal: perUnit ? String(price.unitAmount) : null,
    }
  }

  function refundObject(refund: HeldRefund) {
    return {
      id: refund.id,
      object: 'refund',
      payment_intent: refund.paymentIntent,
      amount: refund.amount,
      currency: refund.currency,
      metadata: refund.metadata,
      status: refund.status,
    }
  }

  // docs.stripe.com/api/invoices/void and /billing/subscriptions/pending-updates, read 2026-11-28:
  // only an open invoice can be voided, and a void of a pending update's invoice discards the
  // update.
  function voidInvoice(invoiceId: string, res: ServerResponse) {
    if (voidFailure !== null) {
      return stripeError(res, voidFailure, 'The fake Stripe server failed this void')
    }
    const invoice = invoices.get(invoiceId)
    if (!invoice) return stripeError(res, 404, `No such invoice: '${invoiceId}'`)
    if (invoice.status !== 'open') {
      return stripeError(res, 400, `The invoice ${invoiceId} is ${invoice.status}, not open`)
    }
    invoice.status = 'void'
    for (const payment of invoice.payments) {
      payment.status = 'canceled'
      const paymentIntent = payment.paymentIntent && paymentIntents.get(payment.paymentIntent)
      if (paymentIntent) paymentIntent.status = 'canceled'
    }
    for (const subscription of subscriptions.values()) {
      if (subscription.pendingUpdate?.invoice === invoiceId) subscription.pendingUpdate = null
    }
    json(res, 200, invoiceObject(invoice, false))
  }

  function cancelSubscription(subscription: HeldSubscription, url: URL, res: ServerResponse) {
    if (subscription.status === 'canceled') {
      return stripeError(res, 400, `The subscription ${subscription.id} is already canceled`)
    }
    subscription.status = 'canceled'
    subscription.canceledAt = seconds(now ?? new Date())
    subscription.endedAt = subscription.canceledAt
    // Stripe sandbox, stillstats#56 check C (2026-11-30): the cancellation cancels an attached
    // schedule at its own time, and the subscription still names the schedule.
    const schedule = subscription.schedule && schedules.get(subscription.schedule)
    if (schedule && schedule.status === 'active') {
      schedule.status = 'canceled'
      schedule.canceledAt = subscription.canceledAt
    }
    cancellations.push({ subscription: subscription.id, params: url.searchParams })
    json(res, 200, subscriptionObject(subscription))
  }

  function paymentOf(paymentIntent: string) {
    for (const invoice of invoices.values()) {
      const payment = invoice.payments.find((held) => held.paymentIntent === paymentIntent)
      if (payment) return { invoice, payment }
    }
    return undefined
  }

  function createRefund(body: URLSearchParams, res: ServerResponse) {
    const paymentIntent = body.get('payment_intent') ?? ''
    if (refundFailure && (refundFailure.paymentIntent ?? paymentIntent) === paymentIntent) {
      return stripeError(res, refundFailure.status, 'The fake Stripe server failed this refund')
    }
    const held = paymentOf(paymentIntent)
    if (!held) return stripeError(res, 404, `No such payment_intent: '${paymentIntent}'`)
    const refunded = heldRefunds
      .filter(
        (refund) =>
          refund.paymentIntent === paymentIntent &&
          refund.status !== 'failed' &&
          refund.status !== 'canceled',
      )
      .reduce((sum, refund) => sum + refund.amount, 0)
    const remainder = (held.payment.status === 'paid' ? held.payment.amount : 0) - refunded
    const amount = body.has('amount') ? Number(body.get('amount')) : remainder
    if (amount > remainder) {
      return stripeError(
        res,
        400,
        `Refund amount ${amount} is greater than unrefunded ${remainder}`,
      )
    }
    const refund: HeldRefund = {
      id: nextId('re'),
      paymentIntent,
      amount,
      currency: held.invoice.currency,
      metadata: metadataOf(body),
      status: 'succeeded',
    }
    heldRefunds.push(refund)
    refunds.push(body)
    json(res, 200, refundObject(refund))
  }

  function route(
    req: IncomingMessage,
    body: URLSearchParams,
    res: ServerResponse,
    url: URL,
    idempotencyKey: string | null,
  ) {
    const route = `${req.method} ${url.pathname}`
    if (route === 'POST /v1/checkout/sessions') return createCheckoutSession(body, res)
    if (route === 'GET /v1/checkout/sessions') return checkoutSessionRoute(res, url, null, 'list')
    const sessionPath = /^\/v1\/checkout\/sessions\/([^/]+)(\/expire)?$/.exec(url.pathname)
    if (sessionPath?.[1] && req.method === (sessionPath[2] ? 'POST' : 'GET')) {
      return checkoutSessionRoute(res, url, sessionPath[1], sessionPath[2] ? 'expire' : 'retrieve')
    }
    if (route === 'POST /v1/billing_portal/sessions') return createPortalSession(body, res)
    if (route === 'POST /v1/invoices/create_preview') return previewInvoice(body, res)
    const configurationPath = /^\/v1\/billing_portal\/configurations(?:\/([^/]+))?$/.exec(
      url.pathname,
    )
    if (configurationPath) {
      return portalConfigurationRoute(req, body, res, url, configurationPath[1] ?? null)
    }
    if (route === 'POST /v1/subscription_schedules') {
      return scheduleRoute(body, res, null, 'create', idempotencyKey)
    }
    const schedulePath = /^\/v1\/subscription_schedules\/([^/]+)(\/release)?$/.exec(url.pathname)
    if (schedulePath?.[1] && (req.method === 'GET' || req.method === 'POST')) {
      const action = schedulePath[2]
        ? req.method === 'POST'
          ? 'release'
          : null
        : req.method === 'GET'
          ? 'retrieve'
          : 'update'
      if (action) return scheduleRoute(body, res, schedulePath[1], action, idempotencyKey)
    }
    if (route === 'POST /v1/refunds') return createRefund(body, res)
    if (route === 'GET /v1/refunds') {
      const startingAfter = url.searchParams.get('starting_after')
      if (startingAfter !== null && laterRefundPageFailure !== null) {
        return stripeError(
          res,
          laterRefundPageFailure,
          'The fake Stripe server failed this refund list page',
        )
      }
      const paymentIntent = url.searchParams.get('payment_intent')
      const limitParam = url.searchParams.get('limit')
      const limit = limitParam === null ? 10 : Number(limitParam)
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        return stripeError(res, 400, `Invalid limit: ${limitParam}`)
      }
      const all = heldRefunds
        .filter((refund) => paymentIntent === null || refund.paymentIntent === paymentIntent)
        .reverse()
      let start = 0
      if (startingAfter !== null) {
        const cursorIndex = all.findIndex((refund) => refund.id === startingAfter)
        if (cursorIndex === -1) {
          return stripeError(res, 400, `No such refund: '${startingAfter}'`)
        }
        start = cursorIndex + 1
      }
      const data = all.slice(start, start + limit)
      return json(res, 200, {
        object: 'list',
        data: data.map(refundObject),
        has_more: start + data.length < all.length,
        url: '/v1/refunds',
      })
    }
    if (route === 'GET /v1/subscriptions/search') return searchSubscriptions(url, res)
    const subscriptionId = /^\/v1\/subscriptions\/([^/]+)$/.exec(url.pathname)?.[1]
    if (subscriptionId && ['GET', 'POST', 'DELETE'].includes(req.method ?? '')) {
      const subscription = subscriptions.get(subscriptionId)
      if (!subscription) return stripeError(res, 404, `No such subscription: '${subscriptionId}'`)
      if (req.method === 'DELETE') return cancelSubscription(subscription, url, res)
      if (req.method === 'POST') {
        return updateSubscription(subscription, body, res, idempotencyKey)
      }
      return json(res, 200, subscriptionObject(subscription, url.searchParams))
    }
    const priceId = /^\/v1\/prices\/([^/]+)$/.exec(url.pathname)?.[1]
    if (priceId && req.method === 'GET') {
      const price = prices.get(priceId)
      if (!price) return stripeError(res, 404, `No such price: '${priceId}'`)
      return json(res, 200, priceObject(price))
    }
    if (route === 'GET /v1/invoices') {
      const subscriptionId = url.searchParams.get('subscription')
      // Newest first, as Stripe lists them (docs.stripe.com/api/invoices/list, read 2026-11-28);
      // the Map keeps them in the order they were made, which breaks a tie of one second.
      const data = [...invoices.values()]
        .filter((invoice) => subscriptionId === null || invoice.subscription === subscriptionId)
        .reverse()
        .sort((a, b) => b.created - a.created)
      return json(res, 200, {
        object: 'list',
        data: data.map((invoice) => invoiceObject(invoice, false)),
        has_more: false,
        url: '/v1/invoices',
      })
    }
    if (route === 'GET /v1/invoice_payments') {
      const invoiceId = url.searchParams.get('invoice') ?? ''
      const invoice = invoices.get(invoiceId)
      if (!invoice) return stripeError(res, 404, `No such invoice: '${invoiceId}'`)
      const startingAfter = url.searchParams.get('starting_after')
      const cursor = invoice.payments.findIndex((payment) => payment.id === startingAfter)
      if (startingAfter !== null && cursor === -1) {
        return stripeError(res, 400, `No such invoice_payment: '${startingAfter}'`)
      }
      const limit = Number(url.searchParams.get('limit') ?? 10)
      return json(res, 200, invoicePaymentList(invoice, invoice.payments.slice(cursor + 1), limit))
    }
    const invoicePath = /^\/v1\/invoices\/([^/]+)(\/void)?$/.exec(url.pathname)
    const invoiceId = invoicePath?.[1]
    if (invoiceId && req.method === 'POST' && invoicePath?.[2]) {
      return voidInvoice(invoiceId, res)
    }
    if (invoiceId && req.method === 'GET') {
      const invoice = invoices.get(invoiceId)
      if (!invoice) return stripeError(res, 404, `No such invoice: '${invoiceId}'`)
      return json(res, 200, invoiceObject(invoice, expands(url.searchParams, 'payments')))
    }
    const paymentIntentId = /^\/v1\/payment_intents\/([^/]+)$/.exec(url.pathname)?.[1]
    if (paymentIntentId && req.method === 'GET') {
      const paymentIntent = paymentIntents.get(paymentIntentId)
      if (!paymentIntent) {
        return stripeError(res, 404, `No such payment_intent: '${paymentIntentId}'`)
      }
      return json(res, 200, {
        id: paymentIntentId,
        object: 'payment_intent',
        status: paymentIntent.status,
      })
    }
    stripeError(res, 400, `The fake Stripe server does not serve ${route}`)
  }

  // Stripe sandbox, stillstats#56 checks D and G (2026-11-30), and docs.stripe.com/api/
  // idempotent_requests (read 2026-12-27): a request repeated under its idempotency key answers
  // the first answer (including 400 and 500 results once execution ran, not 503 outages) and does
  // not run again, and refuses the key when the route or parameters differ.
  const replays = new Map<string, { route: string; params: string; status: number; body: string }>()

  const server = createServer((req, res) => {
    if (now !== null) res.setHeader('date', now.toUTCString())
    const url = new URL(req.url ?? '/', 'http://fake')
    const header = req.headers['idempotency-key']
    const idempotencyKey = typeof header === 'string' ? header : null
    requests.push({ method: req.method ?? '', path: url.pathname, idempotencyKey })
    const handled = (async () => {
      if (latency !== null) {
        // Unref'd, so a test that ends while an answer is held never waits on it.
        await new Promise((resolve) => setTimeout(resolve, latency ?? 0).unref())
        if (res.destroyed) return
      }
      if (outage !== null) return stripeError(res, outage, 'The fake Stripe server is down')
      const body = req.method === 'POST' ? await formBody(req) : new URLSearchParams()
      const requestRoute = `${req.method} ${url.pathname}`
      const requestParams = `${canonicalParams(url.searchParams)}\n${canonicalParams(body)}`
      const replay = idempotencyKey === null ? undefined : replays.get(idempotencyKey)
      if (replay && (replay.route !== requestRoute || replay.params !== requestParams)) {
        return json(res, 400, {
          error: {
            type: 'idempotency_error',
            message:
              replay.route !== requestRoute
                ? `The key ${idempotencyKey} was first used on ${replay.route}`
                : `The key ${idempotencyKey} was first used with different parameters`,
          },
        })
      }
      if (replay) {
        // docs.stripe.com/error-low-level, read 2026-12-27: how a replay is told from a first answer.
        res.writeHead(replay.status, {
          'content-type': 'application/json',
          'idempotent-replayed': 'true',
        })
        res.end(replay.body)
        return
      }
      if (idempotencyKey !== null && req.method !== 'GET') {
        const end = res.end.bind(res)
        res.end = ((responseBody: string) => {
          if (res.statusCode < 300 || res.statusCode === 400 || res.statusCode === 500) {
            replays.set(idempotencyKey, {
              route: requestRoute,
              params: requestParams,
              status: res.statusCode,
              body: responseBody,
            })
          }
          return end(responseBody)
        }) as typeof res.end
      }
      return route(req, body, res, url, idempotencyKey)
    })()
    handled.catch((error: unknown) => {
      json(res, 500, { error: { type: 'api_error', message: String(error) } })
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  origin = `http://127.0.0.1:${port}`

  return {
    origin,
    host: '127.0.0.1',
    port,
    protocol: 'http',
    requests,
    checkoutSessions,
    portalSessions,
    portalConfigurations,
    subscriptionUpdates,
    invoicePreviews,
    cancellations,
    refunds,
    scheduleRequests,
    addSubscription({
      id,
      customer,
      status = 'active',
      periodStart,
      periodEnd,
      amountPaid,
      invoicePaid = true,
      canceledAt,
      endedAt,
      metadata = {},
      itemId = `si_${id}`,
      price,
      quantity = 1,
      cancelAtPeriodEnd = false,
      phaseSettings = {},
      payments = amountPaid > 0
        ? [{ amount: amountPaid, status: invoicePaid ? 'paid' : 'open' }]
        : [],
    }) {
      const invoiceId = nextId('in')
      const heldPayments = payments.map(({ amount, status = 'paid', recordedOnly = false }) => {
        const paymentIntent = recordedOnly ? null : nextId('pi')
        if (paymentIntent) {
          paymentIntents.set(paymentIntent, {
            status: { paid: 'succeeded', open: 'requires_payment_method', canceled: 'canceled' }[
              status
            ],
          })
        }
        return { id: nextId('inpay'), paymentIntent, amount, status }
      })
      invoices.set(invoiceId, {
        id: invoiceId,
        subscription: id,
        status: invoicePaid ? 'paid' : 'open',
        amountPaid,
        currency: 'usd',
        payments: heldPayments,
        lines: [
          {
            amount: amountPaid,
            proration: false,
            start: seconds(periodStart),
            end: seconds(periodEnd),
          },
        ],
        created: seconds(periodStart),
      })
      subscriptions.set(id, {
        id,
        addedAt: seconds(now ?? new Date()),
        customer,
        status,
        canceledAt: canceledAt ? seconds(canceledAt) : null,
        endedAt: endedAt ? seconds(endedAt) : null,
        periodStart: seconds(periodStart),
        periodEnd: seconds(periodEnd),
        invoiceId,
        metadata,
        itemId,
        price: price ?? null,
        quantity,
        cancelAtPeriodEnd,
        phaseSettings,
        schedule: null,
        pendingUpdate: null,
      })
      const taken = heldPayments.map((payment) => payment.paymentIntent)
      return { paymentIntent: taken[0] ?? null, paymentIntents: taken }
    },
    addPrice({ id, unitAmount, interval = 'month' }) {
      const product = 'prod_fake_stillstats'
      prices.set(id, { id, unitAmount, currency: 'usd', interval, product })
    },
    addRefund({ paymentIntent, amount, status = 'succeeded', metadata = {} }) {
      const held = paymentOf(paymentIntent)
      if (!held) {
        throw new Error(`The fake Stripe server holds no payment_intent ${paymentIntent}`)
      }
      const id = nextId('re')
      heldRefunds.push({
        id,
        paymentIntent,
        amount,
        currency: held.invoice.currency,
        metadata,
        status,
      })
      return id
    },
    setRefundStatus(id, status) {
      const refund = heldRefunds.find((held) => held.id === id)
      if (!refund) throw new Error(`The fake Stripe server holds no refund ${id}`)
      refund.status = status
    },
    setProration(subscriptionId, amount) {
      prorations.set(subscriptionId, amount)
    },
    setCard(subscriptionId, card) {
      cards.set(subscriptionId, card)
    },
    addPortalConfiguration({ metadata, active = true }) {
      const id = nextId('bpc')
      heldConfigurations.push({ id, active, metadata, created: seconds(now ?? new Date()) })
      return id
    },
    setNow(date) {
      now = date
    },
    completeCheckout(sessionId, subscriptionId) {
      const session = heldSessions.find(({ id }) => id === sessionId)
      if (!session) throw new Error(`The fake Stripe server holds no session ${sessionId}`)
      if (session.status !== 'open') return false
      session.status = 'complete'
      session.subscription = subscriptionId
      return true
    },
    beforeCheckoutExpiry(sessionId, action) {
      beforeExpiry.set(sessionId, action)
    },
    beforeCheckoutList(action) {
      beforeList = action
    },
    failCheckoutExpiries(status) {
      expiryFailure = status
    },
    failCheckoutReads(status) {
      checkoutReadFailure = status
    },
    failRefunds(status, paymentIntent) {
      refundFailure = status === null ? null : { status, paymentIntent }
    },
    failLaterRefundPages(status) {
      laterRefundPageFailure = status
    },
    failUpdates(status) {
      updateFailure = status
    },
    failVoids(status) {
      voidFailure = status
    },
    failSchedules(status, ...actions) {
      scheduleFailure = status === null ? null : { status, actions }
    },
    enterNextPhase(scheduleId) {
      const schedule = schedules.get(scheduleId)
      const next = schedule?.phases[schedule.current + 1]
      if (schedule?.status !== 'active' || !next) {
        throw new Error(`The fake Stripe server holds no next phase of ${scheduleId}`)
      }
      schedule.current += 1
      const subscription = subscriptions.get(schedule.subscription)
      if (!subscription) throw new Error(`The schedule ${scheduleId} has no subscription`)
      subscription.quantity = next.items[0]?.quantity ?? subscription.quantity
      subscription.periodStart = next.start
      subscription.periodEnd = next.end
    },
    failPortalConfigurations(status) {
      configurationFailure = status
    },
    failAll(status) {
      outage = status
    },
    delay(ms) {
      latency = ms
    },
    close: () =>
      new Promise((resolve, reject) => {
        server.closeAllConnections()
        server.close((error) => (error ? reject(error) : resolve()))
      }),
  }
}
