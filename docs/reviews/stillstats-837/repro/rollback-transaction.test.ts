// Limits: The local Stripe server shows which refund is requested. Nick's production Pro walk
// checks how Managed Payments delivers the money. Each retry here runs the real handler directly.
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect } from 'vitest'
import { accountCancellations } from '../../../../packages/database/src/index.ts'
import { seedChannel, subscribeOwner, test } from '../../../../packages/database/test/harness.ts'
import { requestAccountCancellation } from '../../../../packages/entitlements/src/index.ts'
import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'
import { recordingReporter } from '../../../../packages/reporter/src/index.ts'
import { createRetention } from '../../../../packages/retention-engine/src/retention-engine.ts'
import { createStripeCanceller } from '../../../../packages/retention-engine/src/subscription-cancellation.ts'

test('a transaction abort must not double a split refund across rollback', async ({
  web,
  worker,
  clock,
}) => {
  const scratch = await mkdtemp(join(tmpdir(), 'refund-worker-'))
  const fake = await startFakeStripe()
  try {
    await symlink(resolve('packages/retention-engine/node_modules'), join(scratch, 'node_modules'))
    const path = join(scratch, 'previous.mts')
    await writeFile(
      path,
      execFileSync('git', [
        'show',
        '2026.12.26.1:packages/retention-engine/src/subscription-cancellation.ts',
      ]),
    )
    const previous = await import(/* @vite-ignore */ pathToFileURL(path).href)
    const owner = 'cancel-owner'
    const channelId = await seedChannel(web, worker, owner)
    clock.set(new Date('2026-11-16Z'))
    fake.setNow(clock.now())
    await subscribeOwner(web, worker, channelId)
    const {
      paymentIntents: [first],
    } = fake.addSubscription({
      id: `sub_${channelId}`,
      customer: 'cus_rollback',
      periodStart: new Date('2026-11-01Z'),
      periodEnd: new Date('2026-12-01Z'),
      amountPaid: 700,
      payments: [{ amount: 500 }, { amount: 200 }],
    })
    const reporter = recordingReporter()
    const { host, port, protocol } = fake
    const options = {
      secretKey: 'sk_test_stillstats',
      stripeApi: { host, port, protocol, maxNetworkRetries: 0 },
    }
    const engine = (make: typeof createStripeCanceller) =>
      createRetention({ reporter, deletionLogKey: 'sample', canceller: make(options) })
    const current = engine(createStripeCanceller)
    const old = engine(previous.createStripeCanceller)
    const job = await web.asUser(owner, (tx) => requestAccountCancellation(tx))
    if (!job) throw new Error('No pending cancellation')
    const pending = () => worker.asSystem((tx) => tx.sql.select().from(accountCancellations))

    if (!first) throw new Error('Missing first payment')
    const manual = fake.addRefund({ paymentIntent: first, amount: 350, status: 'pending' })
    await expect(
      worker.asSystem(async (tx) => {
        await current.cancelAccountSubscription(tx, job)
        throw new Error('abort before commit')
      }),
    ).rejects.toThrow('abort before commit')
    expect(await pending()).toHaveLength(1)
    expect(fake.refunds.map((r) => Number(r.get('amount')))).toEqual([150, 200])
    fake.setRefundStatus(manual, 'canceled')
    clock.advance(3600000)
    const outcome = await worker
      .asSystem((tx) => old.cancelAccountSubscription(tx, job))
      .then(
        () => 'complete',
        () => 'pending',
      )
    clock.advance(11 * 3600000)
    await worker.asSystem((tx) => old.accountCancellationAlarm(tx, job))
    const amounts = fake.refunds.map((r) => Number(r.get('amount')))
    const rows = (await pending()).length
    const reports = reporter.reports.length
    expect({ amounts, outcome, rows, reports }).toEqual({
      amounts: [150, 200],
      outcome: 'complete',
      rows: 0,
      reports: 0,
    })
  } finally {
    await fake.close()
    await rm(scratch, { recursive: true, force: true })
  }
})
