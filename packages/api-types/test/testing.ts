import type { ListedChannel } from '../src/channels.ts'
import { type FlagDefinition, flags } from '../src/flags.ts'

/**
 * A channel as GET /api/channels lists it, with no title, handle or revenue consent unless `fields`
 * gives them. The YouTube channel id follows the id, so two channels built with two ids differ.
 */
export function listedChannel(fields: Partial<ListedChannel> = {}): ListedChannel {
  const id = fields.id ?? 'c-1'
  return {
    id,
    youtubeChannelId: `UC-${id}`,
    title: null,
    handle: null,
    revenueConsentedAt: null,
    ...fields,
  }
}

/**
 * The flag values the API's test harness and the web app's fake API answer by default: each flag
 * at its registry default, unless `json`, the test run's `STILLSTATS_SUITE_FLAGS`, holds a values
 * file's JSON, as CI's production-values check sets it to production's file (docs/deploy.md,
 * Feature flags). A name the registry lacks, or a value other than true or false, throws, so a
 * misread file never runs the suite on the defaults.
 */
export function suiteFlags(
  json: string | undefined,
  registry: readonly FlagDefinition[] = flags,
): Record<string, boolean> {
  let given: Record<string, unknown> = {}
  if (json) {
    let parsed: unknown
    try {
      parsed = JSON.parse(json)
    } catch (error) {
      throw new Error(`STILLSTATS_SUITE_FLAGS is not JSON: ${(error as Error).message}`)
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
      throw new Error('STILLSTATS_SUITE_FLAGS is not a JSON object of flag names to true or false')
    given = parsed as Record<string, unknown>
  }
  const known = new Set<string>(registry.map(({ name }) => name))
  for (const [name, value] of Object.entries(given)) {
    if (!known.has(name))
      throw new Error(`STILLSTATS_SUITE_FLAGS names ${name}, not in the registry`)
    if (typeof value !== 'boolean')
      throw new Error(
        `STILLSTATS_SUITE_FLAGS sets ${name} to ${JSON.stringify(value)}, not true or false`,
      )
  }
  return Object.fromEntries(
    registry.map(({ name, default: off }) => [name, (given[name] as boolean | undefined) ?? off]),
  )
}

export {
  type EarlierDatesExample,
  earlierDatesCreationDay,
  earlierRangeExamples,
  type MatchingEarlierExample,
  type MonthWindowExample,
  matchingEarlierExamples,
  monthWindowExamples,
} from './earlier-dates.ts'
