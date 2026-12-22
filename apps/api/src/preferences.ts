import {
  appliedCopyOf,
  type CardType,
  chartCards,
  chartGroupings,
  chartModes,
  currencyOf,
  isLayout,
  isRevenueCurrency,
  type Preferences,
  pageSizes,
  preferencesAnswerOf,
  type RevenueCurrency,
  singleChartCards,
  themes,
  viewPreferences,
  visibilities,
} from '@creator-analytics/api-types'
import { preferences, type Scoped, setting } from '@creator-analytics/database'
import { eq } from 'drizzle-orm'
import { isOneOf } from './one-of.ts'

function isBoolean(value: unknown): boolean {
  return typeof value === 'boolean'
}

// A set of the charts the app knows, none twice. The order is not checked: the web app writes the
// fixed chart order, and reads the set back in it.
function isChartChoice(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every((chart) => isOneOf(chartCards, chart)) &&
    new Set(value).size === value.length
  )
}

// The app versions of the build's release notes, which the "What's new" marker must be one of.
function isValueOf(
  appVersions: ReadonlySet<string>,
): Record<keyof Preferences, (value: unknown) => boolean> {
  return {
    pageSize: (value) => isOneOf(pageSizes, value),
    viewsColumn: isBoolean,
    watchTimeColumn: isBoolean,
    revenueColumn: isBoolean,
    revenueSources: isBoolean,
    rpmAdsAndPremiumOnly: isBoolean,
    chartMode: (value) => isOneOf(chartModes, value),
    chartCard: (value) => isOneOf(singleChartCards, value),
    chartChoice: isChartChoice,
    compareToEarlierRange: isBoolean,
    chartGrouping: (value) => isOneOf(chartGroupings, value),
    currency: isRevenueCurrency,
    visibility: (value) => isOneOf(visibilities, value),
    sidebarOpen: isBoolean,
    theme: (value) => isOneOf(themes, value),
    view: (value) => isOneOf(viewPreferences, value),
    layout: isLayout,
    supportPromptDismissed: (value) => value === true,
    upgradePromptDismissed: (value) => value === true,
    whatsNewMarker: (value) => typeof value === 'string' && appVersions.has(value),
  }
}

/**
 * The preferences a request body names, or undefined when it is not an object, names a key that
 * is no preference, or gives a value outside a preference's set. A null value is refused too: a
 * preference goes back to its default only through a reset. `appVersions` are the app versions
 * of the build's release notes: the "What's new" marker is accepted only as one of them. The old
 * `chartCard`, which the web app no longer writes (stillstats#298), is still accepted, as a tab
 * open on an earlier release sends it beside the chart choice, and refusing it would lose the
 * whole save.
 */
export function preferencesOf(
  body: unknown,
  appVersions: ReadonlySet<string>,
): Preferences | undefined {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined
  const checks = isValueOf(appVersions)
  const isPreference = (key: string): key is keyof Preferences => Object.hasOwn(checks, key)
  const entries = Object.entries(body)
  const valid = entries.every(([key, value]) => isPreference(key) && checks[key](value))
  return valid ? Object.fromEntries(entries) : undefined
}

// The dismissals' times stay in the database: the answer says only that a prompt was dismissed.
function answerOf(row: typeof preferences.$inferSelect | undefined): Preferences {
  if (!row) return preferencesAnswerOf({})
  const { userId: _userId, supportPromptDismissedAt, upgradePromptDismissedAt, ...values } = row
  const saved: Preferences = Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== null),
  )
  return preferencesAnswerOf({
    ...saved,
    ...(supportPromptDismissedAt === null ? {} : { supportPromptDismissed: true }),
    ...(upgradePromptDismissedAt === null ? {} : { upgradePromptDismissed: true }),
  })
}

// The row's columns for the values given. The server stamps each dismissal's time, the scope's
// clock reading `now`; the web app never sends one.
function columnsOf(
  { supportPromptDismissed, upgradePromptDismissed, ...values }: Preferences,
  now: Date,
) {
  return {
    ...values,
    ...(supportPromptDismissed ? { supportPromptDismissedAt: now } : {}),
    ...(upgradePromptDismissed ? { upgradePromptDismissedAt: now } : {}),
  }
}

const isScopeUsersRow = eq(preferences.userId, setting('app.user_id'))

/**
 * The scope's user's saved preferences, with every unsaved one left out but the comparison switch
 * and the chart grouping, which take their defaults.
 */
export async function readPreferences(tx: Scoped<'user'>): Promise<Preferences> {
  const [row] = await tx.sql.select().from(preferences).where(isScopeUsersRow)
  return answerOf(row)
}

/** The scope's user's currency for revenue reads, from their saved preferences. */
export async function readCurrency(tx: Scoped<'user'>): Promise<RevenueCurrency> {
  return currencyOf(await readPreferences(tx))
}

/** Saves the values given and leaves every other saved preference as it was. */
export async function savePreferences(
  tx: Scoped<'user'>,
  values: Preferences,
): Promise<Preferences> {
  if (Object.keys(values).length === 0) return readPreferences(tx)
  const columns = columnsOf(values, tx.now)
  const [row] = await tx.sql
    .insert(preferences)
    .values({ userId: setting('app.user_id'), ...columns })
    .onConflictDoUpdate({ target: preferences.userId, set: columns })
    .returning()
  return answerOf(row)
}

/**
 * Clears every saved preference, the dismissals and the marker included, and sets the current
 * layout to a copy of Everything, which a reset leaves rather than no layout (stillstats#126),
 * without the card types a release flag hides (`hidden`, `hiddenCardTypesOf`, stillstats#634).
 * Both run in the caller's transaction, so no read sees the row gone.
 */
export async function clearPreferences(
  tx: Scoped<'user'>,
  hidden: ReadonlySet<CardType>,
): Promise<Preferences> {
  await tx.sql.delete(preferences).where(isScopeUsersRow)
  return savePreferences(tx, { layout: appliedCopyOf('everything', hidden) })
}
