/**
 * `pnpm flags`, the one way to read and change a values file, and the check CI runs on both files
 * (stillstats#138). `usage` below lists the subcommands.
 */

import { writeFileSync } from 'node:fs'
import { type Environment, environments, type FlagDefinition } from '@creator-analytics/api-types'
import {
  byName,
  parseFlagValues,
  readFlagValues,
  readFlagValuesText,
  setFlagValue,
} from './flag-values.ts'

export interface FlagsCommandContext {
  registry: readonly FlagDefinition[]
  valuesRoot: string
  out: (line: string) => void
  err: (line: string) => void
}

const usage = [
  'Usage:',
  '  pnpm flags list <staging|production>',
  '  pnpm flags set <staging|production> <flag> <true|false>',
  '  pnpm flags check',
].join('\n')

function environmentOf(name: string | undefined): Environment {
  const environment = environments.find((each) => each === name)
  if (environment === undefined)
    throw new Error(`${name ?? 'No environment'} is not staging or production\n${usage}`)
  return environment
}

function printValues(context: FlagsCommandContext, values: Readonly<Record<string, boolean>>) {
  for (const { name } of [...context.registry].sort((a, b) => byName(a.name, b.name)))
    context.out(`${name}=${values[name] === true}`)
}

function run(argv: readonly string[], context: FlagsCommandContext): void {
  const [subcommand, ...rest] = argv
  switch (subcommand) {
    case 'list': {
      printValues(
        context,
        readFlagValues(environmentOf(rest[0]), context.registry, context.valuesRoot).values,
      )
      return
    }
    case 'set': {
      const environment = environmentOf(rest[0])
      const [, name, value] = rest
      if (name === undefined || (value !== 'true' && value !== 'false'))
        throw new Error(
          `flags set takes a flag and true or false, not ${value ?? 'nothing'}\n${usage}`,
        )
      // The raw text, not readFlagValues: the commit that adds a flag to the registry sets its first
      // value here, in a file that does not hold it yet. setFlagValue checks the whole result.
      const { file, text } = readFlagValuesText(environment, context.valuesRoot)
      const changed = setFlagValue(text, name, value === 'true', context.registry)
      writeFileSync(file, changed)
      printValues(context, parseFlagValues(changed, context.registry))
      return
    }
    case 'check': {
      const refusals: string[] = []
      for (const environment of environments) {
        try {
          readFlagValues(environment, context.registry, context.valuesRoot)
        } catch (error) {
          refusals.push((error as Error).message)
        }
      }
      if (refusals.length > 0) throw new Error(refusals.join('\n'))
      context.out(
        `Both values files hold each of the registry's ${context.registry.length} flags, with true or false.`,
      )
      return
    }
    default:
      throw new Error(usage)
  }
}

export function runFlagsCommand(argv: readonly string[], context: FlagsCommandContext): number {
  try {
    run(argv, context)
    return 0
  } catch (error) {
    context.err((error as Error).message)
    return 1
  }
}
