import {
  type RevenueCurrency,
  revenueCurrencies,
  type Theme,
  type Tier,
  type ViewPreference,
} from '@creator-analytics/api-types'
import type { Option } from './ListSelect.tsx'
import type { ProductEvent } from './landing.ts'
import { loadingText } from './loading.ts'
import { longDateOf } from './processing.ts'
import { settingsName } from './settings-name.ts'

// The heading is approved word for word by Nick on 2026-11-09 in creator-analytics#571, the rest
// in creator-analytics#66. Change them only with Nick.
export const settingsHeading = settingsName
export const channelsHeading = 'Your channels'
export const accountHeading = 'Account'
export const noChannelText = 'No channel is connected.'

// Drafted for stillstats#20, for Nick's word-for-word approval: the Pro section's heading, and the
// line under each channel the user owns, which says whether it is Pro.
export const proHeading = 'Pro'
export const channelTierTexts: Record<Tier, string> = { paid: 'Pro', free: 'Free' }

/** The slots each block of Pro holds, as `slotsPerBlock` in `@creator-analytics/entitlements`. */
const slotsPerBlock = 4

// Drafted for stillstats#20, for Nick's word-for-word approval.
/**
 * The Pro section's line on the slots: those the picked channels take, of all the blocks hold,
 * the paid ones and the granted ones (`totalBlocksOf`).
 */
export function proSlotsTextOf(slotsInUse: number, totalBlocks: number): string {
  return `${slotsInUse} of ${totalBlocks * slotsPerBlock} slots in use`
}

// Drafted for stillstats#24, for Nick's word-for-word approval.
/**
 * The Pro section's line on one grant, under the slots: its blocks, and the day it ends on, in the
 * locale as the purge date reads, while it has an end.
 */
export function grantedBlocksTextOf(
  blocks: number,
  endsAt: string | null,
  locale?: string,
): string {
  const granted = `${blocks} ${blocks === 1 ? 'block' : 'blocks'} granted`
  return endsAt === null
    ? granted
    : `${granted}, ends on ${longDateOf(endsAt.slice(0, 10), locale)}`
}

// Drafted for stillstats#21, for Nick's word-for-word approval: the control under each channel
// the user owns that picks it for a Pro slot or takes it out, the lines under a free one, the
// question an unpick asks first, and the alert a pick with no free slot raises.
export const pickChannelText = 'Pick for Pro'
export const unpickChannelText = 'Take out of Pro'
export const slotsFullText = 'Every slot is in use, so this channel stays Free.'
export const unpickWarning =
  'Take this channel out of Pro? It turns Free, and its stored history is deleted in 30 days unless you pick it for Pro again.'
export const noFreeSlotText =
  'Every slot is in use. Take another channel out of Pro first, then pick this one.'

/** The line under a free channel with a purge date: the day its history is deleted on. */
export function proPurgeTextOf(purgeDate: string, locale?: string): string {
  return `Its stored history is deleted on ${longDateOf(purgeDate.slice(0, 10), locale)} unless you pick it for Pro again.`
}

/**
 * The event a pick the API accepted sends: the user's blocks, paid and granted, and no channel,
 * figure or account ID.
 */
export function proChannelSelectedEvent(blocks: number): ProductEvent {
  return { name: 'pro_channel_selected', blocks }
}

export const settingsOpenedEvent: ProductEvent = { name: 'settings_opened' }

// The strings are approved word for word in creator-analytics#72, the warning again in #456, which
// names the RPM switch, again by Nick on 2026-11-12 in creator-analytics#642, which names the
// theme (creator-analytics#691), and again in stillstats#101, which names the view. Change them
// only with Nick.
export const resetPreferencesButton = 'Reset preferences'
export const resetPreferencesWarning =
  'Reset your preferences? The view, page size, columns, charts, currency, the theme, the unlisted switch and the RPM switch go back to their defaults.'
export const preferencesResetNotice = 'Your preferences are reset.'

// Approved word for word in the #64 browser walk on 2026-10-11. Change it only with Nick. The toast
// says it when a change of the currency saves.
export const currencySavedNotice = 'Your currency is saved.'

// Approved word for word in creator-analytics#79. Change it only with Nick.
export const currencyLabel = 'Currency'

/**
 * The currencies Settings offers: exactly the ones Google's Analytics API documents, each named
 * in the locale's language with its code, such as "US Dollar (USD)", sorted by that name as the
 * locale sorts. The names are the browser's own, as `Intl.DisplayNames` gives them, but for an
 * em-dash, written as an en dash: the en-US name of SLL alone has one, between its years (Node
 * 26), where VEF's years take an en dash (creator-analytics#119, W16).
 */
export function currencyOptionsOf(locale?: string): Option<RevenueCurrency>[] {
  const names = new Intl.DisplayNames(locale, { type: 'currency' })
  const { compare } = new Intl.Collator(locale)
  return revenueCurrencies
    .map((code) => {
      const name = (names.of(code) ?? code).replaceAll('\u2014', '\u2013')
      return { value: code, label: `${name} (${code})` }
    })
    .sort((a, b) => compare(a.label, b.label))
}

/** The line under a channel with revenue consent: the date it was given on, in the locale. */
export function consentGivenTextOf(revenueConsentedAt: string, locale?: string): string {
  const date = new Date(revenueConsentedAt).toLocaleDateString(locale, { dateStyle: 'long' })
  return `Revenue consent given on ${date}.`
}

// Approved word for word by Nick on 2026-11-12 in creator-analytics#642. Change them only with
// Nick. The account menu's theme items (creator-analytics#692) take the same words.
export const themeLabel = 'Theme'
export const themeOptions: Option<Theme>[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

// Approved word for word in stillstats#99/#101. Change them only with Nick.
export const viewLabel = 'View'
export const viewOptions: Option<ViewPreference>[] = [
  { value: 'everything', label: 'Everything' },
  { value: 'revenue', label: 'Revenue only' },
]
export const viewHint = 'Revenue only shows your estimated revenue and hides the other numbers.'

/** The event a change of the view sends: the new view, and nothing else. */
export function viewChangedEvent(view: ViewPreference): ProductEvent {
  return { name: 'dashboard_view_changed', view }
}

// Approved word for word in creator-analytics#357 (2026-11-04). Change it only with Nick.
export const rpmSourcesLabel = 'Count only ads and YouTube Premium in RPM'
export const rpmSourcesHint = 'RPM then leaves out memberships and Supers.'

/** The event a change of the RPM switch sends: its new state, on or off, and nothing else. */
export function rpmSourcesToggledEvent(on: boolean): ProductEvent {
  return { name: 'rpm_sources_toggled', state: on ? 'on' : 'off' }
}

/** The event a change of currency sends: the code, and nothing else. */
export function currencyChangedEvent(currency: RevenueCurrency): ProductEvent {
  return { name: 'currency_changed', currency }
}

/** What the Settings screen's status says while its channels are read, and nothing once they are. */
export function channelsLoadingTextOf(channelsWaiting: boolean): string | null {
  return channelsWaiting ? loadingText.channels : null
}
