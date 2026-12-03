/**
 * `pnpm flags`, the one way to read and change a values file, the check CI runs on both files, and
 * the flag step of each deploy (stillstats#138):
 *
 * - `flags list <environment>` prints each flag of the registry with the environment's value.
 * - `flags set <environment> <flag> <true|false>` changes that one value in the file.
 * - `flags check` fails unless both files hold each flag of the registry, and no other name, with
 *   `true` or `false`.
 * - `flags env <environment>` prints the `FLAG_` var of each flag the environment turns away from
 *   its default, for the CI job that runs the suite with production's values.
 * - `flags apply <environment>` writes the environment's `FLAG_` vars to its Dokploy API
 *   application, from `DOKPLOY_URL`, `DOKPLOY_API_KEY` and `DOKPLOY_APPLICATION_ID`.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import type { FlagDefinition } from '@creator-analytics/api-types'
import { applyFlagEnv } from './dokploy-flag-env.ts'
import {
  type DeployEnvironment,
  deployEnvironments,
  flagEnvName,
  flagEnvOf,
  isDeployEnvironment,
  parseFlagValues,
  setFlagValue,
  valuesFile,
} from './flag-values.ts'

export interface FlagsCommandContext {
  registry: readonly FlagDefinition[]
  /** The folder of the values files. */
  root: string
  env: Readonly<Record<string, string | undefined>>
  out: (line: string) => void
  err: (line: string) => void
}

const usage = [
  'Usage:',
  '  pnpm flags list <staging|production>',
  '  pnpm flags set <staging|production> <flag> <true|false>',
  '  pnpm flags check',
  '  pnpm flags env <staging|production>',
  '  pnpm flags apply <staging|production>',
].join('\n')

const dokploySettings = ['DOKPLOY_URL', 'DOKPLOY_API_KEY', 'DOKPLOY_APPLICATION_ID'] as const

class Refusal extends Error {}

function environmentOf(name: string | undefined): DeployEnvironment {
  if (name === undefined || !isDeployEnvironment(name))
    throw new Refusal(`${name ?? 'No environment'} is not staging or production\n${usage}`)
  return name
}

function readValues(context: FlagsCommandContext, environment: DeployEnvironment) {
  const file = valuesFile(environment, context.root)
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    throw new Refusal(`The ${environment} values file, ${file}, cannot be read`)
  }
  try {
    return { file, text, values: parseFlagValues(text, context.registry) }
  } catch (error) {
    throw new Refusal(`The ${environment} values file, ${file}:\n${(error as Error).message}`)
  }
}

function printValues(context: FlagsCommandContext, values: Readonly<Record<string, boolean>>) {
  for (const { name } of [...context.registry].sort((a, b) => (a.name < b.name ? -1 : 1)))
    context.out(`${name}=${values[name] === true}`)
}

async function run(argv: readonly string[], context: FlagsCommandContext): Promise<void> {
  const [subcommand, ...rest] = argv
  switch (subcommand) {
    case 'list': {
      printValues(context, readValues(context, environmentOf(rest[0])).values)
      return
    }
    case 'set': {
      const environment = environmentOf(rest[0])
      const [, name, value] = rest
      if (name === undefined || (value !== 'true' && value !== 'false'))
        throw new Refusal(
          `flags set takes a flag and true or false, not ${value ?? 'nothing'}\n${usage}`,
        )
      const { file, text } = readValues(context, environment)
      let changed: string
      try {
        changed = setFlagValue(text, name, value === 'true', context.registry)
      } catch (error) {
        throw new Refusal((error as Error).message)
      }
      writeFileSync(file, changed)
      printValues(context, parseFlagValues(changed, context.registry))
      return
    }
    case 'check': {
      const refusals: string[] = []
      for (const environment of deployEnvironments) {
        try {
          readValues(context, environment)
        } catch (error) {
          refusals.push((error as Error).message)
        }
      }
      if (refusals.length > 0) throw new Refusal(refusals.join('\n'))
      context.out(
        `Both values files hold each of the registry's ${context.registry.length} flags, with true or false.`,
      )
      return
    }
    case 'env': {
      const { values } = readValues(context, environmentOf(rest[0]))
      for (const flag of context.registry)
        if (values[flag.name] !== flag.default)
          context.out(`${flagEnvName(flag.name)}=${values[flag.name]}`)
      return
    }
    case 'apply': {
      const environment = environmentOf(rest[0])
      const missing = dokploySettings.filter((name) => !context.env[name])
      if (missing.length > 0)
        throw new Refusal(
          `The flag step needs ${missing.join(', ')}: set each as a secret of the ${environment} Environment (docs/deploy.md, Environments)`,
        )
      const { values } = readValues(context, environment)
      const changed = await applyFlagEnv(
        {
          url: context.env.DOKPLOY_URL as string,
          apiKey: context.env.DOKPLOY_API_KEY as string,
          applicationId: context.env.DOKPLOY_APPLICATION_ID as string,
        },
        flagEnvOf(values, context.registry),
      )
      context.out(
        changed.length === 0
          ? `The ${environment} API application already holds every FLAG_ var: no change.`
          : `Wrote to the ${environment} API application: ${changed.join(', ')}.`,
      )
      return
    }
    default:
      throw new Refusal(usage)
  }
}

/** Runs one `pnpm flags` command and returns its exit code. */
export async function runFlagsCommand(
  argv: readonly string[],
  context: FlagsCommandContext,
): Promise<number> {
  try {
    await run(argv, context)
    return 0
  } catch (error) {
    context.err((error as Error).message)
    return 1
  }
}
