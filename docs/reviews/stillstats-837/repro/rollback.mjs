import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'
import { createStripeCanceller } from '../../../../packages/retention-engine/src/subscription-cancellation.ts'

const scratch = await mkdtemp(join(tmpdir(), 'refund-rollback-'))
try {
  await symlink(resolve('packages/retention-engine/node_modules'), join(scratch, 'node_modules'))
  const failures = []
  for (const rev of ['7a10175f480ee8a8da74284948f2d49d0294f7a9', '2026.12.26.1']) {
    const path = join(scratch, `${rev}.mts`)
    await writeFile(
      path,
      execFileSync('git', [
        'show',
        `${rev}:packages/retention-engine/src/subscription-cancellation.ts`,
      ]),
    )
    const previous = await import(pathToFileURL(path).href)
    for (const recordedOnly of [false, true]) {
      const fake = await startFakeStripe()
      try {
        const { host, port, protocol } = fake
        const options = {
          secretKey: 'sk_test_stillstats',
          stripeApi: { host, port, protocol, maxNetworkRetries: 0 },
        }
        const id = 'sub_rollback'
        const job = { cancellationId: randomUUID() }
        const {
          paymentIntents: [, second],
        } = fake.addSubscription({
          id,
          customer: 'cus_rollback',
          periodStart: new Date('2026-11-01Z'),
          periodEnd: new Date('2026-12-01Z'),
          amountPaid: 700,
          payments: [{ amount: 300 }, { amount: 400, recordedOnly }],
        })
        fake.setNow(new Date('2026-11-11Z'))
        if (second) fake.failRefunds(503, second)
        await assert.rejects(
          createStripeCanceller(options).cancelAndRefund(id, job),
          recordedOnly ? /167/ : { statusCode: 503 },
        )
        fake.failRefunds(null)
        const result = await previous
          .createStripeCanceller(options)
          .cancelAndRefund(id, job)
          .then(
            () => 'complete',
            () => 'pending',
          )
        const amounts = fake.refunds.map((r) => Number(r.get('amount')))
        const total = amounts.reduce((sum, amount) => sum + amount, 0)
        console.log({ rev, recordedOnly, amounts, result })
        if (result === 'complete' && total !== 467) failures.push({ rev, recordedOnly, total })
      } finally {
        await fake.close()
      }
    }
  }
  assert.deepEqual(failures, [], 'A retry reported completion with money still owed')
} finally {
  await rm(scratch, { recursive: true, force: true })
}
