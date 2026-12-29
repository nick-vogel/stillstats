import { AsyncLocalStorage } from 'node:async_hooks'
import {
  accounts,
  type DrizzleTransaction,
  sessions,
  users,
  verifications,
  type WebDatabase,
} from '@creator-analytics/database'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import type { BetterAuthOptions } from 'better-auth/types'

type Adapter = ReturnType<ReturnType<typeof drizzleAdapter>>

/**
 * Better Auth's drizzle adapter, with every adapter call run in its own anonymous scope. Better
 * Auth holds one adapter for the life of the process, so the adapter's database handle is a
 * stand-in that resolves to the transaction of the scope the current call opened.
 *
 * Every Better Auth call runs in the anonymous scope, the session lookup on each signed-in route
 * and sign-out included: the session lookup is how the API learns who the user is, so it runs
 * before a user is known and no user scope can be opened for it.
 */
export function anonymousScopeAdapter(
  database: WebDatabase,
): (options: BetterAuthOptions) => Adapter {
  const current = new AsyncLocalStorage<DrizzleTransaction>()
  const handle = new Proxy({} as DrizzleTransaction, {
    get(_, key) {
      const transaction = current.getStore()
      if (!transaction) throw new Error('Better Auth reached the database outside a scope')
      const value: unknown = Reflect.get(transaction, key, transaction)
      return typeof value === 'function' ? value.bind(transaction) : value
    },
  })

  const adapter = drizzleAdapter(handle, {
    provider: 'pg',
    schema: { users, sessions, accounts, verifications },
    usePlural: true,
    transaction: true,
  })

  return (options) =>
    new Proxy(adapter(options), {
      get(target, key, receiver) {
        const value: unknown = Reflect.get(target, key, receiver)
        if (typeof value !== 'function') return value
        if (key === 'update') {
          return (...args: unknown[]) =>
            database.asAnonymous((scope) =>
              updateKeepingTakenEmail(scope.sql, args, (transaction, call) =>
                current.run(transaction, () => value.apply(target, call)),
              ),
            )
        }
        return (...args: unknown[]) =>
          database.asAnonymous((scope) => current.run(scope.sql, () => value.apply(target, args)))
      },
    })
}

/** Whether the error, or one of its causes, is Postgres refusing an email another user holds. */
function isTakenEmail(error: unknown): boolean {
  for (let at: unknown = error; at instanceof Error; at = at.cause) {
    const { code, constraint } = at as { code?: unknown; constraint?: unknown }
    if (code === '23505' && constraint === 'users_email_unique') return true
  }
  return false
}

/**
 * Runs an adapter update. Each sign-in stores the address the Google account holds now (auth.ts,
 * `overrideUserInfo`), and when another user already holds it, Postgres refuses the update on the
 * unique email. Then the update runs again without the address and its verified flag, so the
 * sign-in goes on with the stored address as it was and the name as Google holds it. The first try
 * runs in a savepoint, since a refused statement ends the transaction around it.
 */
async function updateKeepingTakenEmail(
  transaction: DrizzleTransaction,
  args: unknown[],
  run: (transaction: DrizzleTransaction, args: unknown[]) => Promise<unknown>,
): Promise<unknown> {
  const [call, ...rest] = args as [{ model?: unknown; update?: Record<string, unknown> }]
  if (call?.model !== 'user' || call.update === undefined || !('email' in call.update)) {
    return run(transaction, args)
  }
  try {
    return await transaction.transaction((savepoint) => run(savepoint, args))
  } catch (error) {
    if (!isTakenEmail(error)) throw error
    const { email: _email, emailVerified: _emailVerified, ...kept } = call.update
    return run(transaction, [{ ...call, update: kept }, ...rest])
  }
}
