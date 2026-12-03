/**
 * The API's feature flags, under the flag contract of eng-pipeline#87: one registry in code, one
 * read function, every flag off by default. A release flag hides an epic's unfinished work until
 * its production flip, and leaves the code with the epic's removal ticket, so a search for
 * `release_` lists every flag still to go. An ops flag is a permanent switch and names no epic.
 *
 * The registry lives in the shared API types, so the web app's reader takes only its names. A
 * flag's value comes from the values file of the API's environment, `apps/api/flags/staging.json`
 * or `production.json`, which ships in the API image and is read once at start (stillstats#138).
 * The web app reads the values from the client settings, so the server owns every value. The
 * all-or-none settings groups (Stripe, the tip, the feedback email) are config, not flags.
 */

import {
  type Environment,
  type FlagDefinition,
  type FlagName,
  flags,
} from '@creator-analytics/api-types'
import { readFlagValues, valuesRoot } from './flag-values.ts'

export interface Flags<Name extends string = FlagName> {
  /** The flag's value: its values file's, or its default, off. */
  read(name: Name): boolean
  /** Every flag in the registry with its value, for the client settings. */
  values(): Readonly<Record<Name, boolean>>
}

/** The flags from values already read: a flag the values leave out reads its default, off. */
export function flagsOf<const Registry extends readonly FlagDefinition[] = typeof flags>(
  values: Readonly<Record<string, boolean>>,
  registry: Registry = flags as unknown as Registry,
): Flags<Registry[number]['name']> {
  type Name = Registry[number]['name']
  const defaults = new Map<string, boolean>(registry.map((flag) => [flag.name, flag.default]))
  const read = (name: Name): boolean => values[name] ?? defaults.get(name) ?? false
  return {
    read,
    values: () =>
      Object.fromEntries(registry.map(({ name }) => [name, read(name)])) as Record<Name, boolean>,
  }
}

/**
 * The flags of the API's environment, from its values file. A missing file, a name the registry
 * lacks, a flag of the registry the file leaves out, or a value other than `true` or `false`
 * throws, so the API refuses to start rather than run with a flag it misread.
 */
export function flagsOfEnvironment<const Registry extends readonly FlagDefinition[] = typeof flags>(
  environment: Environment,
  registry: Registry = flags as unknown as Registry,
  root = valuesRoot,
): Flags<Registry[number]['name']> {
  return flagsOf(readFlagValues(environment, registry, root).values, registry)
}
