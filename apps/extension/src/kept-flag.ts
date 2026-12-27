import type { FlagName } from '@creator-analytics/api-types'
import { indexedDbStore } from './indexed-db.ts'
import { signedInReadKeptMs } from './kept.ts'

/**
 * How long the background keeps a flag's answer, so an answer is asked of the API at most once an
 * hour, however many tabs are open. A flag's change, a flag turned off included, reaches a tab at
 * its first ask after that: a tab asks as it draws a page, never on a timer.
 */
export const flagKeptMs = 60 * 60_000

/** A flag's value as the API answered it, and when. */
export interface KeptFlag {
  on: boolean
  at: number
}

/** Where the background keeps a flag's last answer. */
export interface FlagKeep {
  read(): Promise<KeptFlag | undefined>
  write(kept: KeptFlag): Promise<void>
}

/**
 * A flag's value for every tab, read through `readFlag` and kept `flagKeptMs` in `keep`, which
 * outlives this background: Chrome stops it after 30 idle seconds. Asks that land while a read is
 * out share it. A read with no answer is off, whatever an older answer said, and is not repeated
 * for `signedInReadKeptMs`. Never rejects.
 */
export function keptFlag({
  keep,
  readFlag,
  now,
}: {
  keep: FlagKeep
  /** `productApi.readFlag`: undefined when the API gave no answer. */
  readFlag: () => Promise<boolean | undefined>
  now: () => number
}): () => Promise<boolean> {
  /** What this background last read or found kept, for a store that cannot keep it. */
  let known: KeptFlag | undefined
  let failedAt: number | undefined
  let asking: Promise<boolean> | undefined

  /** A time ahead of the clock, as after the clock is set back, keeps nothing. */
  const within = (at: number | undefined, ms: number): boolean => {
    const age = at === undefined ? -1 : now() - at
    return age >= 0 && age < ms
  }

  async function ask(): Promise<boolean> {
    if (known && within(known.at, flagKeptMs)) return known.on
    if (within(failedAt, signedInReadKeptMs)) return false
    known = await Promise.resolve()
      .then(() => keep.read())
      .catch(() => undefined)
    if (known && within(known.at, flagKeptMs)) return known.on
    const on = await Promise.resolve()
      .then(readFlag)
      .catch(() => undefined)
    if (on === undefined) {
      failedAt = now()
      return false
    }
    const answered = { on, at: now() }
    known = answered
    await Promise.resolve()
      .then(() => keep.write(answered))
      .catch(() => {})
    return on
  }

  return () => {
    asking ??= ask()
      .catch(() => false)
      .finally(() => {
        asking = undefined
      })
    return asking
  }
}

/**
 * The keep of the flag `name` in the extension origin's IndexedDB, for the reasons
 * `indexedDbInstallHold` gives. It holds the flag's value and the time it was read, and nothing of
 * the creator or the page.
 */
export function indexedDbFlagKeep(indexedDB: IDBFactory, name: FlagName): FlagKeep {
  const inFlagStore = indexedDbStore(indexedDB, { database: 'stillstats-flags', store: 'flags' })
  return {
    read: () => inFlagStore<KeptFlag | undefined>('readonly', (store) => store.get(name)),
    write: async (kept) => {
      await inFlagStore('readwrite', (store) => store.put(kept, name))
    },
  }
}
