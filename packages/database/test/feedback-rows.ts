import { asc, sql } from 'drizzle-orm'
import { feedbackMessages } from '../src/feedback.ts'
import type { DrizzleTransaction } from '../src/scopes.ts'
import { turnQueueOf } from './turn-queue.ts'

/**
 * Every feedback message, oldest first, read on the test's transaction through the policy only
 * the test database holds (fixtures.ts): no scope of the product reads one. Runs through the
 * transaction's turn queue so its SET LOCAL settings never interleave with a concurrent scope on
 * the same test connection, such as a background request timing write.
 */
export function readFeedbackMessages(transaction: DrizzleTransaction) {
  return turnQueueOf(transaction)(() =>
    transaction.transaction(async (tx) => {
      await tx.execute(sql`select
        set_config('role', 'app_web', true),
        set_config('app.scope', 'fixture', true),
        set_config('app.user_id', '', true),
        set_config('app.channel_id', '', true)`)
      return tx.select().from(feedbackMessages).orderBy(asc(feedbackMessages.createdAt))
    }),
  )
}
