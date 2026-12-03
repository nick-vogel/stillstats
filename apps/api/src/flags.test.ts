// Limits: these tests read a test registry, since the real one is empty until a flagged epic's
// first ticket adds its release flag. They hold the read rules, never how a value is stored.
import { describe, expect, test } from 'vitest'
import { type FlagDefinition, flags, flagsOf } from './flags.ts'

const registry = [
  { name: 'release_new_chart', kind: 'release', default: false, epic: 'stillstats#900' },
  { name: 'ops_slow_query', kind: 'ops', default: false },
] as const satisfies readonly FlagDefinition[]

describe('a flag', () => {
  test('reads on from its FLAG_ env var set to true', () => {
    const read = flagsOf({ FLAG_RELEASE_NEW_CHART: 'true' }, registry)

    expect(read.read('release_new_chart')).toBe(true)
  })

  test.for([
    ['unset', {}],
    ['empty', { FLAG_RELEASE_NEW_CHART: '' }],
    ['false', { FLAG_RELEASE_NEW_CHART: 'false' }],
  ] as const)('reads off with its env var %s', ([, env]) => {
    expect(flagsOf(env, registry).read('release_new_chart')).toBe(false)
  })

  test('reads only its own env var, not one in another case', () => {
    expect(flagsOf({ flag_release_new_chart: 'true' }, registry).read('release_new_chart')).toBe(
      false,
    )
  })

  test.for(['TRUE', '1', 'on', 'yes'])(
    'set to %s, stops the API from starting, and names the env var',
    (value) => {
      expect(() => flagsOf({ FLAG_OPS_SLOW_QUERY: value }, registry)).toThrow(/FLAG_OPS_SLOW_QUERY/)
    },
  )

  test('set in the env with no flag of its name in the registry, changes nothing', () => {
    const read = flagsOf({ FLAG_RELEASE_GONE: 'true' }, registry)

    expect(read.values()).toEqual({ release_new_chart: false, ops_slow_query: false })
  })
})

describe('the flag values', () => {
  test('carry every flag in the registry, with its value', () => {
    expect(flagsOf({ FLAG_OPS_SLOW_QUERY: 'true' }, registry).values()).toEqual({
      release_new_chart: false,
      ops_slow_query: true,
    })
  })
})

describe('the registry', () => {
  const real: readonly FlagDefinition[] = flags

  test('names each flag <kind>_<feature> in snake_case', () => {
    for (const flag of real)
      expect(flag.name).toMatch(new RegExp(`^${flag.kind}_[a-z0-9]+(_[a-z0-9]+)*$`))
  })

  test('gives each release flag an epic as a qualified issue reference', () => {
    for (const flag of real)
      if (flag.kind === 'release') expect(flag.epic).toMatch(/^[a-z0-9-]+#[1-9][0-9]*$/)
  })

  test('holds each name once', () => {
    const names = real.map(({ name }) => name)
    expect(new Set(names).size).toBe(names.length)
  })

  test('reads only a name it holds: any other name is a type error, and reads off', () => {
    // @ts-expect-error: no flag of this name is in the registry
    expect(flagsOf({ FLAG_RELEASE_MISSPELT: 'true' }).read('release_misspelt')).toBe(false)
  })

  test('with no env set, reads every flag off', () => {
    expect(Object.values(flagsOf({}).values()).every((value) => value === false)).toBe(true)
  })
})
