import { sql } from 'drizzle-orm'
import type { Scoped, ScopeKind, WebDatabase } from '../src/scopes.ts'

/** The error a statement fails with, run in a savepoint so a refusal leaves the scope usable. */
export function refusalOf(
  scope: Scoped<ScopeKind>,
  statement: (scope: Scoped<ScopeKind>) => unknown,
) {
  return scope.sql
    .transaction(async (attempt) => {
      await statement({ ...scope, sql: attempt })
    })
    .then(
      () => undefined,
      (error: unknown) => error,
    )
}

/** Whether each channel is Pro, as pro_state answers the user's own scope. */
export function proStatesOf(web: WebDatabase, userId: string, ids: string[]) {
  return web.asUser(userId, async (scope) => {
    const states: boolean[] = []
    for (const id of ids) {
      const { rows } = await scope.sql.execute<{ pro: boolean }>(
        sql`select pro_state(${id}::uuid) as pro`,
      )
      states.push(rows[0]?.pro === true)
    }
    return states
  })
}
