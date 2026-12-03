import type { EntitlementsAnswer } from './billing.ts'
import type { ListedChannel } from './channels.ts'
import type { MeAnswer } from './me.ts'
import type { Preferences } from './preferences.ts'
import type { SupportAnswer } from './support.ts'

/**
 * The initial app state embedded into the `/app/*` entry HTML so the browser skips the startup
 * waterfall (`/api/client-settings` -> `/api/me` -> `/api/channels` + `/api/me/preferences` +
 * `/api/me/support` + `/api/me/entitlements`). Built strictly from local Postgres reads (never
 * calling Google or Stripe), so HTML response time stays fast.
 */
export type AppBootstrap =
  | { signedIn: false }
  | {
      signedIn: true
      user: MeAnswer
      channels: ListedChannel[]
      /** True when at least one channel lacked a cached snippet, so the client refreshes names in the background. */
      channelsNeedNames: boolean
      preferences: Preferences
      support: SupportAnswer
      entitlements: EntitlementsAnswer
    }
