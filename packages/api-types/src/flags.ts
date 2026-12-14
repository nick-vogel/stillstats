/**
 * The feature flag registry, under the flag contract of eng-pipeline#87. It lives here, beside the
 * client settings, so the web app's reader takes only a name the registry holds.
 */

/** A release flag names the epic whose work it hides, as a qualified issue reference. */
export interface ReleaseFlag {
  name: `release_${string}`
  kind: 'release'
  default: false
  epic: `${string}#${number}`
}

export interface OpsFlag {
  name: `ops_${string}`
  kind: 'ops'
  default: false
}

/**
 * The name is `<kind>_<feature>` in snake_case, and the default is always off, so a missing value
 * never shows unfinished work.
 */
export type FlagDefinition = ReleaseFlag | OpsFlag

/**
 * The registry: every flag Stillstats has. The API reads each one's value, and the web app reads
 * the values from the client settings. Each release flag leaves with its epic's removal ticket.
 */
export const flags = [
  { name: 'release_chart_toggles', kind: 'release', default: false, epic: 'stillstats#246' },
  { name: 'release_summary_rhythm', kind: 'release', default: false, epic: 'stillstats#244' },
  { name: 'release_card_comparison', kind: 'release', default: false, epic: 'stillstats#245' },
  { name: 'release_chart_grouping', kind: 'release', default: false, epic: 'stillstats#245' },
  // On in staging from its first ticket, by Nick's call, so each ticket of the epic shows there as
  // it merges. Production stays off until the epic's flip ticket, stillstats#500.
  { name: 'release_date_range_picker', kind: 'release', default: false, epic: 'stillstats#493' },
] as const satisfies readonly FlagDefinition[]

export type FlagName = (typeof flags)[number]['name']
