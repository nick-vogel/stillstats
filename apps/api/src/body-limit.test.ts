// Limits: these tests post to the API beside the fake Google server, and sign in through it, so
// they cannot show Google's real RISC deliveries or Stripe's real webhook bodies. The largest honest
// body of each route is worked out from its own rules (the feedback limits, the token Google signs,
// the events Stripe sends), not read from a live delivery. The human step is Nick sending a long
// feedback message on the deployed product and reading the Stripe dashboard's next deliveries.
import { replyAddressLimit } from '@creator-analytics/api-types'
import { readFeedbackMessages, test } from '@creator-analytics/database/testing'
import { describe, expect } from 'vitest'
import { signIn } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'
import { deliverStripeEvent, testStripe } from '../test/stripe.ts'

// An email no other test file signs in with: test files run in parallel against one database.
const creator = { sub: '718204', email: 'body-limit@example.com', name: 'A Creator' }

const kilobyte = 1024

/** A body sent with no content-length, in chunks, as a client that streams it sends it. */
function streamed(bytes: number): { body: ReadableStream<Uint8Array>; duplex: 'half' } {
  const chunk = new Uint8Array(16 * kilobyte).fill(0x61)
  let sent = 0
  return {
    duplex: 'half',
    body: new ReadableStream({
      pull(controller) {
        if (sent >= bytes) return controller.close()
        controller.enqueue(chunk)
        sent += chunk.length
      },
    }),
  }
}

/** A Stripe event the route reads and ignores, padded to about `bytes`. */
function paddedStripeEvent(bytes: number): string {
  return JSON.stringify({
    id: 'evt_test_padded',
    object: 'event',
    type: 'customer.updated',
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    data: { object: { id: 'cus_test', object: 'customer', description: 'a'.repeat(bytes) } },
  })
}

describe('seam 1: the API bounds every request body', () => {
  test("the longest feedback message a creator can write is saved, and a body past the route's limit is refused before it is read", async ({
    web,
    transaction,
  }) => {
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    // 5,000 characters of four bytes each, the most the form lets through, and the longest
    // reply address: about 20 KB of JSON.
    const longest = {
      type: 'idea',
      text: '\u{1D49C}'.repeat(5000),
      screen: 'audience',
      replyTo: `${'r'.repeat(replyAddressLimit - '@example.com'.length)}@example.com`,
    }

    const saved = await browser.postJson('/api/feedback', longest)
    const tooLarge = await browser.postJson('/api/feedback', {
      ...longest,
      text: 'a'.repeat(70 * kilobyte),
    })
    const streamedTooLarge = await fetch(`${api.origin}/api/feedback`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: browser.cookieHeader,
        origin: api.origin,
      },
      ...streamed(200 * kilobyte),
    })

    expect(saved.status).toBe(201)
    expect(tooLarge.status).toBe(413)
    expect(streamedTooLarge.status).toBe(413)
    expect(await readFeedbackMessages(transaction)).toHaveLength(1)
  })

  test("Google's RISC route, which takes no session, refuses a body past its limit, sent with or without a length", async ({
    web,
  }) => {
    const api = await startApi(web)

    const withLength = await fetch(`${api.origin}/api/risc/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/secevent+jwt' },
      body: 'a'.repeat(200 * kilobyte),
    })
    const withoutLength = await fetch(`${api.origin}/api/risc/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/secevent+jwt' },
      ...streamed(200 * kilobyte),
    })

    expect(withLength.status).toBe(413)
    expect(withoutLength.status).toBe(413)
  })

  test("Stripe's webhook takes an event far larger than any it sends, and refuses one past its limit", async ({
    web,
  }) => {
    const api = await startApi(web, { stripe: testStripe })

    const large = await deliverStripeEvent(api, paddedStripeEvent(500 * kilobyte))
    const tooLarge = await deliverStripeEvent(api, paddedStripeEvent(1100 * kilobyte))

    expect(large.status).toBe(200)
    expect(tooLarge.status).toBe(413)
  })
})
