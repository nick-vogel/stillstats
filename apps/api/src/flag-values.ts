/**
 * The flag values of each environment, kept in the repository so a flip is a commit
 * (stillstats#138). Each environment has one values file, `apps/api/flags/<environment>.json`: a
 * JSON object that holds every flag of the registry, by name, with `true` or `false`, and no other
 * name. The file ships in the API image, and the API reads its own environment's file at start, so
 * a value changes only with a new image, never by a hand edit in Dokploy.
 *
 * Nothing here is a secret: a flag's value is public in the client settings answer.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Environment, FlagDefinition } from '@creator-analytics/api-types'

export const valuesRoot = fileURLToPath(new URL('../flags/', import.meta.url))

export function valuesFile(environment: Environment, root = valuesRoot): string {
  return join(root, `${environment}.json`)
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
  } catch (error) {
    throw new Error(
      `The values file is not JSON (${(error as Error).message}): write one object of flag names to true or false`,
    )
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

/** Orders flag names as the values file and `pnpm flags list` show them. */
export function byName(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** The values file's text: every flag in name order, one per line, so a flip changes one line. */
function formatFlagValues(values: Readonly<Record<string, boolean>>): string {
  const sorted = Object.fromEntries(Object.entries(values).sort(([a], [b]) => byName(a, b)))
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

/** Reads one environment's values file as text. A missing file throws, naming it and the cause. */
export function readFlagValuesText(
  environment: Environment,
  root = valuesRoot,
): { file: string; text: string } {
  const file = valuesFile(environment, root)
  try {
    return { file, text: readFileSync(file, 'utf8') }
  } catch (error) {
    throw new Error(
      `The ${environment} flag values file cannot be read: ${(error as Error).message}`,
    )
  }
}

/**
 * Reads and checks one environment's values file. A missing file, or one `parseFlagValues`
 * refuses, throws an error that names the environment and the file.
 */
export function readFlagValues(
  environment: Environment,
  registry: readonly FlagDefinition[],
  root = valuesRoot,
): { file: string; text: string; values: Record<string, boolean> } {
  const { file, text } = readFlagValuesText(environment, root)
  try {
    return { file, text, values: parseFlagValues(text, registry) }
  } catch (error) {
    throw new Error(`The ${environment} flag values file, ${file}:\n${(error as Error).message}`)
  }
}
