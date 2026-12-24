import type { YouTubeApi } from './youtube-gateway.ts'

/**
 * Each signed-in user's share of a day's YouTube quota, counted in the API process, so one user's
 * reads cannot spend the quota every creator shares. Only reads in a user's scope count: the
 * worker's reads run in a channel's scope, and are neither counted against the channel's owner nor
 * refused by their limit. The counts hold the current quota day's users only, in memory, and are
 * dropped when the day turns, so nothing is stored about a user.
 */
export interface UserQuota {
  /**
   * Grants up to `want` of the user's units left for the API on the quota day, all of them or none
   * when `partial` is false, and answers how many it granted.
   */
  reserve(userId: string, api: YouTubeApi, quotaDay: string, want: number, partial: boolean): number
  /** Gives back units granted earlier the same quota day, that no call spent. */
  refund(userId: string, api: YouTubeApi, quotaDay: string, units: number): void
}

/** A user's daily units per API, for the APIs that have a limit. An API left out has none. */
export type UserDailyLimits = Partial<Record<YouTubeApi, number>>

export function createUserQuota(limits: UserDailyLimits): UserQuota {
  const spent = new Map<string, number>()
  let day: string | undefined
  const keyOf = (userId: string, api: YouTubeApi) => `${api}:${userId}`
  return {
    reserve(userId, api, quotaDay, want, partial) {
      const limit = limits[api]
      if (limit === undefined) return want
      if (day !== undefined && quotaDay < day) return 0
      if (quotaDay !== day) {
        spent.clear()
        day = quotaDay
      }
      const key = keyOf(userId, api)
      const used = spent.get(key) ?? 0
      const left = Math.max(0, limit - used)
      const granted = want <= left ? want : partial ? left : 0
      if (granted > 0) spent.set(key, used + granted)
      return granted
    },
    refund(userId, api, quotaDay, units) {
      if (limits[api] === undefined || quotaDay !== day || units <= 0) return
      const key = keyOf(userId, api)
      const used = spent.get(key) ?? 0
      if (used <= units) spent.delete(key)
      else spent.set(key, used - units)
    },
  }
}
