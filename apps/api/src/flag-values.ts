/**
 * The flag values of each deploy environment, kept in the repository so a flip is a commit
 * (stillstats#138). Each environment has one values file, `apps/api/flags/<environment>.json`: a
 * JSON object that holds every flag of the registry, by name, with `true` or `false`, and no other
 * name. A deploy writes the values to the API application in Dokploy as its `FLAG_` vars, which
 * `flagsOf` reads at start, so a value never comes from a hand edit in Dokploy.
 *
 * Nothing here is a secret: a flag's value is public in the client settings answer.
 */

import { fileURLToPath } from 'node:url'
import type { FlagDefinition } from '@creator-analytics/api-types'

export const deployEnvironments = ['staging', 'production'] as const

export type DeployEnvironment = (typeof deployEnvironments)[number]

export function isDeployEnvironment(name: string): name is DeployEnvironment {
  return (deployEnvironments as readonly string[]).includes(name)
}

/** The folder of the committed values files. */
export const valuesRoot = fileURLToPath(new URL('../flags/', import.meta.url))

export function valuesFile(environment: DeployEnvironment, root = valuesRoot): string {
  return `${root.replace(/\/+$/, '')}/${environment}.json`
}

/** A flag's env var: `FLAG_` and its name in upper case, as `flagsOf` reads it. */
export function flagEnvName(name: string): string {
  return `FLAG_${name.toUpperCase()}`
}

/**
 * Reads a values file. It refuses text that is not a JSON object, a name the registry lacks, a
 * flag of the registry the file leaves out, and a value that is not `true` or `false`, and names
 * every problem in one error.
 */
export function parseFlagValues(
  text: string,
  registry: readonly FlagDefinition[],
): Record<string, boolean> {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('The values file is not JSON: write one object of flag names to true or false')
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
    throw new Error('The values file is not a JSON object of flag names to true or false')

  const entries = Object.entries(parsed)
  const known = new Set<string>(registry.map(({ name }) => name))
  const problems: string[] = []
  for (const [name, value] of entries) {
    if (!known.has(name))
      problems.push(`${name} is not in the flag registry: remove it, or add the flag first`)
    else if (typeof value !== 'boolean')
      problems.push(`${name} is ${JSON.stringify(value)}: write true or false`)
  }
  const named = new Set(entries.map(([name]) => name))
  for (const { name } of registry)
    if (!named.has(name)) problems.push(`${name} has no value: write true or false`)
  if (problems.length > 0) throw new Error(problems.join('\n'))

  return Object.fromEntries(entries) as Record<string, boolean>
}

/** The values file's text: every flag in name order, one per line, so a flip changes one line. */
function formatFlagValues(values: Readonly<Record<string, boolean>>): string {
  const sorted = Object.fromEntries(
    Object.entries(values).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  )
  return `${JSON.stringify(sorted, null, 2)}\n`
}

/**
 * Sets one flag's value and returns the file's new text. A flag of the registry the file leaves
 * out is added; a name the registry lacks, in the file or in the change, is refused.
 */
export function setFlagValue(
  text: string,
  name: string,
  value: boolean,
  registry: readonly FlagDefinition[],
): string {
  if (!registry.some((flag) => flag.name === name))
    throw new Error(`${name} is not in the flag registry`)
  const withEveryFlag = JSON.parse(text) as Record<string, unknown>
  for (const flag of registry) if (!(flag.name in withEveryFlag)) withEveryFlag[flag.name] = false
  withEveryFlag[name] = value
  const checked = parseFlagValues(JSON.stringify(withEveryFlag), registry)
  return formatFlagValues(checked)
}

/** The `FLAG_` vars a deploy writes: one for every flag of the registry, `true` or `false`. */
export function flagEnvOf(
  values: Readonly<Record<string, boolean>>,
  registry: readonly FlagDefinition[],
): Record<string, 'true' | 'false'> {
  return Object.fromEntries(
    registry.map(({ name }) => [flagEnvName(name), values[name] === true ? 'true' : 'false']),
  )
}

/** A line that sets a `FLAG_` var, as Dokploy's env text holds it. */
const flagLine = /^FLAG_[A-Za-z0-9_]*=/

/**
 * An application's env text with its `FLAG_` vars made equal to `flagEnv`: every other line is
 * kept byte for byte, every `FLAG_` line goes, and one line per var is added at the end. When the
 * text already holds exactly those vars and values, in any order, it comes back unchanged.
 * `changed` names each var added, changed or removed.
 */
export function withFlagEnv(
  envText: string,
  flagEnv: Readonly<Record<string, string>>,
): { text: string; changed: string[] } {
  const lines = envText.split('\n')
  const current = new Map<string, string>()
  for (const line of lines) {
    if (!flagLine.test(line)) continue
    const equals = line.indexOf('=')
    current.set(line.slice(0, equals), line.slice(equals + 1).replace(/\r$/, ''))
  }

  const changed = [
    ...Object.entries(flagEnv)
      .filter(([name, value]) => current.get(name) !== value)
      .map(([name]) => name),
    ...[...current.keys()].filter((name) => !(name in flagEnv)),
  ]
  if (changed.length === 0) return { text: envText, changed }

  const kept = lines.filter((line) => !flagLine.test(line)).join('\n')
  const added = Object.entries(flagEnv).map(([name, value]) => `${name}=${value}\n`)
  const base = kept.replace(/\n*$/, '')
  return { text: `${base === '' ? '' : `${base}\n`}${added.join('')}`, changed }
}
