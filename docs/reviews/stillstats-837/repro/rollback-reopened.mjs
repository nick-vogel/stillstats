// Run from the repository root. A retry after both refunds models a worker stopping before
// the deletion of the pending row commits. Only the local Stripe server receives requests.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = pathToFileURL(`${process.cwd()}/`)
const { startFakeStripe } = await import(new URL('packages/fake-stripe/src/index.ts', root))
const source = 'packages/retention-engine/src/subscription-cancellation.ts'
const scratch = await mkdtemp(join(tmpdir(), 'refund-rollback-'))
async function load(rev) {
  if (rev === 'HEAD') return import(new URL(source, root))
  const file = join(scratch, `${rev}.mts`)
  await writeFile(file, execFileSync('git', ['show', `${rev}:${source}`]))
  return import(pathToFileURL(file).href)
}

try {
  await symlink(resolve('packages/retention-engine/node_modules'), join(scratch, 'node_modules'))
  const excess = []
  for (const rev of ['0ef9991b', 'HEAD']) {
    const writer = await load(rev)
    for (const target of ['2026.12.26.1', '7a10175f', 'HEAD']) {
      const reader = await load(target)
      for (const interrupted of [false, true]) {
        const fake = await startFakeStripe()
        try {
          const { host, port, protocol } = fake
          const options = {
            secretKey: 'local',
            stripeApi: { host, port, protocol, maxNetworkRetries: 0 },
          }
          const id = 'sub_reopened'
          const job = { cancellationId: 'same-job' }
          const {
            paymentIntents: [first, second],
          } = fake.addSubscription({
            id,
            customer: 'cus_reopened',
            periodStart: new Date('2026-11-01Z'),
            periodEnd: new Date('2026-12-01Z'),
            amountPaid: 700,
            payments: [{ amount: 500 }, { amount: 200 }],
          })
          fake.setNow(new Date('2026-11-16Z'))
          const manual = fake.addRefund({ paymentIntent: first, amount: 350, status: 'pending' })
          const amounts = () => fake.refunds.map((body) => Number(body.get('amount')))
          if (interrupted) fake.failRefunds(503, second)
          const run = writer.createStripeCanceller(options).cancelAndRefund(id, job)
          if (interrupted) await assert.rejects(run, { statusCode: 503 })
          else await run
          assert.deepEqual(amounts(), interrupted ? [150] : [150, 200])
          fake.setRefundStatus(manual, 'canceled')
          fake.failRefunds(null)
          fake.setNow(new Date('2026-11-16T01:00Z'))
          const outcome = await reader
            .createStripeCanceller(options)
            .cancelAndRefund(id, job)
            .then(
              () => 'completed',
              (error) => error.message,
            )
          const total = amounts().reduce((sum, amount) => sum + amount, 0)
          console.log(rev, target, interrupted ? '503' : 'after both', amounts(), total, outcome)
          if (target === 'HEAD') assert.equal(total, 350)
          if (total > 350) excess.push({ rev, target, interrupted, total })
        } finally {
          await fake.close()
        }
      }
    }
  }
  assert.deepEqual(excess, [], 'A rollback refunded more than the unused 350 cents')
} finally {
  await rm(scratch, { recursive: true, force: true })
}
