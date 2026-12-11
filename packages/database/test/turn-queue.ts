import { AsyncLocalStorage } from 'node:async_hooks'
import type { DrizzleTransaction } from '../src/scopes.ts'

/**
 * Runs transaction turns (scope openings, `findJobs`, `readFeedbackMessages`) one at a time; a turn
 * started inside a running one runs at once.
 */
export type TakeTurn = <T>(runTurn: () => Promise<T>) => Promise<T>

/**
 * A test runs every scope as a savepoint on its one connection, and a scope's SET LOCAL settings
 * belong to the whole transaction. Two scopes or direct transaction helpers (`findJobs`,
 * `readFeedbackMessages`) running at once would read each other's role and user, collide on one
 * savepoint name, and abort the transaction for both (Postgres 25P02), so `web`, `worker`,
 * `findJobs` and `readFeedbackMessages` share one turn queue. A turn opened inside a running one
 * cannot wait for it, so it runs at once, as a savepoint inside its parent.
 */
function oneAtATime(): TakeTurn {
  const activeTurn = new AsyncLocalStorage<{ running: boolean }>()
  let previous: Promise<unknown> = Promise.resolve()
  return (runTurn) => {
    if (activeTurn.getStore()?.running) return runTurn()
    const queued = previous.then(() => {
      const turn = { running: true }
      return activeTurn.run(turn, runTurn).finally(() => {
        // Work the turn started and did not await still carries this store once the turn settles.
        // A turn that work starts then must queue, since running at once would collide with
        // whichever turn holds the next slot.
        turn.running = false
      })
    })
    previous = queued.catch(() => undefined)
    return queued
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
