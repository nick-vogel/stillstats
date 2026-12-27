// Limits: the second try's failure is injected after its UPDATE runs in Postgres rather than
// raised by Postgres itself, and the test harness runs each anonymous scope as a savepoint inside
// the test's transaction rather than committing a scope on a pooled connection as in production.

import { type DrizzleTransaction, users, type WebDatabase } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { anonymousScopeAdapter } from './auth-database.ts'

// Addresses no other test file uses: test files run in parallel against one database.
const firstUser = {
  id: 'auth-db-first',
  name: 'First Holder',
  email: 'auth-db-first@example.com',
  emailVerified: false,
}
const otherUser = {
  id: 'auth-db-other',
  name: 'Other Holder',
  email: 'auth-db-other@example.com',
  emailVerified: true,
}

async function seedUsers(web: WebDatabase, rows: (typeof firstUser)[]) {
  await web.asAnonymous((scope) => scope.sql.insert(users).values(rows))
}

async function storedUser(web: WebDatabase, id: string) {
  const [row] = await web.asAnonymous((scope) =>
    scope.sql
      .select({ name: users.name, email: users.email, emailVerified: users.emailVerified })
      .from(users)
      .where(eq(users.id, id)),
  )
  return row
}

/** Walks an error's cause chain for a Postgres SQLSTATE code. */
function postgresCodeOf(error: unknown): string | undefined {
  for (let at: unknown = error; at instanceof Error; at = at.cause) {
    const { code } = at as { code?: unknown }
    if (typeof code === 'string') return code
  }
  return undefined
}

/** Lets a Drizzle update run in Postgres, then throws `failure`. */
function failAfterUpdate(
  builder: ReturnType<DrizzleTransaction['update']>,
  failure: Error,
): ReturnType<DrizzleTransaction['update']> {
  const set = builder.set.bind(builder)
  return Object.assign(builder, {
    set: (values: Parameters<typeof set>[0]) => {
      const query = set(values)
      const { execute } = query
      return Object.assign(query, {
        execute: async (...args: Parameters<typeof execute>) => {
          await execute(...args)
          throw failure
        },
      })
    },
  })
}

/** Wraps `web` so the second update in an anonymous scope runs in Postgres, then fails. */
function failSecondUpdate(web: WebDatabase, failure: Error): WebDatabase {
  return {
    ...web,
    asAnonymous: (work) =>
      web.asAnonymous((scope) => {
        let updates = 0
        const wrap = (tx: DrizzleTransaction): DrizzleTransaction =>
          new Proxy(tx, {
            get(target, key) {
              if (key === 'transaction') {
                return (callback: (savepoint: DrizzleTransaction) => Promise<unknown>) =>
                  target.transaction((savepoint) => callback(wrap(savepoint)))
              }
              if (key === 'update') {
                return (...args: Parameters<DrizzleTransaction['update']>) => {
                  const builder = target.update(...args)
                  updates += 1
                  return updates === 2 ? failAfterUpdate(builder, failure) : builder
                }
              }
              const value: unknown = Reflect.get(target, key, target)
              return typeof value === 'function' ? value.bind(target) : value
            },
          })
        return work({ ...scope, sql: wrap(scope.sql) })
      }),
  }
}

describe('anonymousScopeAdapter user updates', () => {
  test('a database error other than a taken address is passed on, with no second try', async ({
    web,
  }) => {
    await seedUsers(web, [firstUser])
    const adapter = anonymousScopeAdapter(web)({})

    // Postgres refuses a NUL byte in text (22021). A second try without the email would write the
    // new name and succeed.
    const updating = adapter.update({
      model: 'user',
      where: [{ field: 'id', value: firstUser.id }],
      update: {
        email: 'auth-db-bad\0@example.com',
        emailVerified: true,
        name: 'Renamed Holder',
      },
    })
    const caught = await updating.catch((error: unknown) => error)

    await expect(updating).rejects.toThrow()
    expect(postgresCodeOf(caught)).toBe('22021')
    expect(await storedUser(web, firstUser.id)).toEqual({
      name: firstUser.name,
      email: firstUser.email,
      emailVerified: firstUser.emailVerified,
    })
  })

  test('when the second try fails too, its error is passed on and nothing is half saved', async ({
    web,
  }) => {
    await seedUsers(web, [firstUser, otherUser])
    const secondFailure = new Error('second try failed')
    const adapter = anonymousScopeAdapter(failSecondUpdate(web, secondFailure))({})

    const updating = adapter.update({
      model: 'user',
      where: [{ field: 'id', value: firstUser.id }],
      update: {
        email: otherUser.email,
        emailVerified: true,
        name: 'Renamed Holder',
      },
    })

    await expect(updating).rejects.toBe(secondFailure)
    expect(await storedUser(web, firstUser.id)).toEqual({
      name: firstUser.name,
      email: firstUser.email,
      emailVerified: firstUser.emailVerified,
    })
    expect(await storedUser(web, otherUser.id)).toEqual({
      name: otherUser.name,
      email: otherUser.email,
      emailVerified: otherUser.emailVerified,
    })
  })
})
