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
 * The registry: every flag Stillstats has. The API reads each one's value, and the web app and the
 * extension's background read the values from the client settings. Each release flag leaves with its
 * epic's removal ticket.
 */
export const flags = [
  // Read by the extension, not the web app: the engaged views pill's new places on www.youtube.com.
  { name: 'release_more_page_pills', kind: 'release', default: false, epic: 'stillstats#760' },
  // Read by the extension: the engaged views line on Studio's Views chart.
  { name: 'release_studio_chart_line', kind: 'release', default: false, epic: 'stillstats#866' },
  // Settings' line on the day a cancelled subscription ends, which hides "Remove a block" with it.
  { name: 'release_subscription_ending', kind: 'release', default: false, epic: 'stillstats#671' },
] as const satisfies readonly FlagDefinition[]

export type FlagName = (typeof flags)[number]['name']
