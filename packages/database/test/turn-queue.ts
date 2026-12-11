import { AsyncLocalStorage } from 'node:async_hooks'
import type { DrizzleTransaction } from '../src/scopes.ts'

/**
 * Runs transaction turns (scope openings, `findJobs`, `readFeedbackMessages`) one at a time; a turn
 * started inside a running one runs at once.
 */
export type TakeTurn = <T>(openScope: () => Promise<T>) => Promise<T>

/**
 * A test runs every scope as a savepoint on its one connection, and a scope's SET LOCAL settings
 * belong to the whole transaction. Two scopes or direct transaction helpers (`findJobs`,
 * `readFeedbackMessages`) running at once would read each other's role and user, collide on one
 * savepoint name, and abort the transaction for both (Postgres 25P02), so `web`, `worker`,
 * `findJobs` and `readFeedbackMessages` share one turn queue. A turn opened inside a running one
 * cannot wait for it, so it runs at once, as a savepoint inside its parent.
 */
function oneAtATime(): TakeTurn {
  const currentScope = new AsyncLocalStorage<{ running: boolean }>()
  let previous: Promise<unknown> = Promise.resolve()
  return (openScope) => {
    if (currentScope.getStore()?.running) return openScope()
    const turn = previous.then(() => {
      const scope = { running: true }
      return currentScope.run(scope, openScope).finally(() => {
        // Work the scope started and did not await still carries this store once the scope
        // settles. A scope that work opens then must queue, since running at once would collide
        // with whichever scope holds the next turn.
        scope.running = false
      })
    })
    previous = turn.catch(() => undefined)
    return turn
  }
}

const turnQueues = new WeakMap<DrizzleTransaction, TakeTurn>()

/** The one turn-taking queue of a test's transaction, shared by its `web`, `worker` and helpers. */
export function turnQueueOf(transaction: DrizzleTransaction): TakeTurn {
  let takeTurn = turnQueues.get(transaction)
  if (!takeTurn) {
    takeTurn = oneAtATime()
    turnQueues.set(transaction, takeTurn)
  }
  return takeTurn
}
