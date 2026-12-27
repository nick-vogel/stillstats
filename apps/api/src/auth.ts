import type { WebDatabase } from '@creator-analytics/database'
import type { Logger } from '@creator-analytics/reporter'
import { betterAuth } from 'better-auth'
import { genericOAuth } from 'better-auth/plugins'
import type { Context } from 'hono'
import { anonymousScopeAdapter } from './auth-database.ts'

// Also the last segment of the redirect URI registered in the Google Cloud project (#21), so a
// change here breaks sign-in until the registration changes with it.
export const googleProviderId = 'google'

/** Where the API serves the web app. apps/web's Vite `base` repeats it, and must change with it. */
export const webAppPath = '/app'

export const googleDiscoveryUrl = 'https://accounts.google.com/.well-known/openid-configuration'

export interface AuthOptions {
  /** The origin the API serves, which Better Auth builds the Google redirect URI from. */
  baseURL: string
  secret: string
  google: {
    /** Google's own document in production, the fake Google server's in tests. */
    discoveryUrl: string
    clientId: string
    clientSecret: string
  }
  /**
   * The API's own logger, which Better Auth writes through. Better Auth's default prints a failed
   * query's raw error to the console, and drizzle-orm's error holds the query's parameters: an
   * email and a name at sign-in, a session token at a session read.
   */
  logger: Logger
}

/**
 * Better Auth's log, through the API's logger, so every line passes the same scrubbing as an error
 * report. Better Auth passes a message and then any values, and sometimes an error as the message
 * itself (better-auth 1.7.29, api/routes/session.mjs). The first error among them goes as the
 * line's error, which the logger writes by its name and its scrubbed message only.
 */
function betterAuthLog(logger: Logger) {
  return (level: 'debug' | 'info' | 'warn' | 'error', message: unknown, ...args: unknown[]) => {
    const text = `Better Auth: ${typeof message === 'string' ? message : 'logged an error'}`
    const error = [message, ...args].find((value) => value instanceof Error)
    if (level === 'error') logger.error(text, {}, error)
    else if (level === 'warn') logger.warn(text)
    else logger.info(text)
  }
}

function buildBetterAuth(database: WebDatabase, { baseURL, secret, google, logger }: AuthOptions) {
  return betterAuth({
    baseURL,
    secret,
    logger: { log: betterAuthLog(logger) },
    database: anonymousScopeAdapter(database),
    // Better Auth's telemetry would send usage data to a third party, which ADR 0007 forbids.
    telemetry: { enabled: false },
    // The product stores only what a feature needs, and no feature needs a session's IP address.
    advanced: { ipAddress: { disableIpTracking: true } },
    account: {
      encryptOAuthTokens: true,
      // A Google account finds its user by its subject alone, never by its email: Google says an
      // email may change and be given to another account, and a subject is never reused
      // (developers.google.com/identity/openid-connect/openid-connect). A second Google account
      // with an address a user already holds lands on the web app with `account_not_linked`,
      // signed out, and never reaches that user.
      accountLinking: { disableImplicitLinking: true },
    },
    // Creators check in rarely, so a session lasts 14 days, not Better Auth's 7, and the session
    // cookie's max-age follows it. The default updateAge (1 day) stays: any use a day or more after
    // the last refresh moves the expiry to 14 days out. The Privacy Policy states this lifetime.
    session: { expiresIn: 60 * 60 * 24 * 14 },
    // The web app shows the error. Better Auth's own error page is closed with its other routes.
    // With `throw`, an error Better Auth did not expect goes to the API's own error handler, which
    // reports it scrubbed. Without it, better-call prints the raw error to the console
    // (better-call 1.4.6, router.mjs), and a failed query's error holds its parameters.
    onAPIError: { errorURL: webAppPath, throw: true },
    plugins: [
      // Not Better Auth's built-in Google provider: it hardcodes Google's token endpoint, so
      // tests could not point it at the fake Google server (recorded on #10).
      genericOAuth({
        config: [
          {
            providerId: googleProviderId,
            discoveryUrl: google.discoveryUrl,
            clientId: google.clientId,
            clientSecret: google.clientSecret,
            // Identity only. The YouTube scopes are the connection's own consent step.
            scopes: ['openid', 'email', 'profile'],
            requireIdTokenVerification: true,
            // Each sign-in stores the address and name the Google account holds now, so a creator
            // who moved to another address no longer holds the old one, which its new holder can
            // then sign up with. An address another user holds is kept as it was
            // (auth-database.ts).
            overrideUserInfo: true,
          },
        ],
      }),
    ],
  })
}

export type Auth = ReturnType<typeof buildBetterAuth>

/**
 * The request's session, or null, read through Better Auth with every cookie it sets on the way
 * passed on to the response. A read a day or more after the session's last refresh moves its
 * expiry 14 days out and sets the cookie to match, and a read of an expired session clears the
 * cookie. Without the cookie the browser drops the session 14 days after sign-in however often the
 * creator comes back (stillstats#505).
 */
export async function readSession(auth: Auth, c: Context) {
  const { headers, response } = await auth.api.getSession({
    headers: c.req.raw.headers,
    returnHeaders: true,
  })
  for (const cookie of headers.getSetCookie()) c.header('set-cookie', cookie, { append: true })
  return response
}

export async function createAuth(database: WebDatabase, options: AuthOptions): Promise<Auth> {
  const auth = buildBetterAuth(database, options)
  // The plugin reads the discovery document once, at start, and on a failure it only logs and
  // skips the provider. An API that cannot sign anyone in must not start.
  const { socialProviders } = await auth.$context
  if (!socialProviders.some((provider) => provider.id === googleProviderId)) {
    throw new Error(
      `Sign-in with Google is unavailable: no discovery document at ${options.google.discoveryUrl}`,
    )
  }
  return auth
}
