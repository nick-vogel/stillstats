/**
 * The API's feature flags, under the flag contract of eng-pipeline#87: one registry in code, one
 * read function, every flag off by default. A release flag hides an epic's unfinished work until
 * its production flip, and leaves the code with the epic's removal ticket, so a search for
 * `release_` lists every flag still to go. An ops flag is a permanent switch and names no epic.
 *
 * A flag's value comes from its env var, `FLAG_` and the name in upper case, read once at start.
 * The web app reads the values from the client settings, so the server owns every value. The
 * all-or-none settings groups (Stripe, the tip, the feedback email) are config, not flags.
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
 * The registry: every flag the API has. Empty until a flagged epic's first ticket adds its release
 * flag here.
 */
export const flags = [] as const satisfies readonly FlagDefinition[]

export type FlagName = (typeof flags)[number]['name']

/** The one way the API reads a flag. */
export interface Flags<Name extends string = FlagName> {
  /** The flag's value: its env var's, or its default, off. */
  read(name: Name): boolean
  /** Every flag in the registry with its value, for the client settings. */
  values(): Readonly<Record<Name, boolean>>
}

/** The env var that holds a flag's value. */
export function flagEnvName(name: string): string {
  return `FLAG_${name.toUpperCase()}`
}

/**
 * The flags from the API's env: `true` reads on, `false`, empty or unset reads the default, off.
 * Any other value throws, so the API refuses to start rather than run with a flag it misread. A `FLAG_` var with no flag of its name in the registry is not read, so a flag leaves the
 * registry before its env var leaves the deploy.
 */
export function flagsOf<const Registry extends readonly FlagDefinition[] = typeof flags>(
  env: Readonly<Record<string, string | undefined>>,
  registry: Registry = flags as unknown as Registry,
): Flags<Registry[number]['name']> {
  type Name = Registry[number]['name']
  const values = new Map<string, boolean>()
  for (const flag of registry) {
    const envName = flagEnvName(flag.name)
    const value = env[envName]
    if (value === undefined || value === '') values.set(flag.name, flag.default)
    else if (value === 'true' || value === 'false') values.set(flag.name, value === 'true')
    else
      throw new Error(
        `${envName} is ${JSON.stringify(value)}: set it to true or false, or unset it`,
      )
  }
  const read = (name: Name): boolean => values.get(name) ?? false
  return {
    read,
    values: () =>
      Object.fromEntries(registry.map(({ name }) => [name, read(name)])) as Record<Name, boolean>,
  }
}
