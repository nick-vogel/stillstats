// Limits: most of these tests read a test registry and values files in a temporary folder, since
// the real registry is empty until a flagged epic's first ticket adds its release flag. One test
// reads the committed values files against the real registry.

import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type FlagDefinition, flags } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { flagsOf, flagsOfEnvironment } from './flags.ts'

const registry = [
  { name: 'release_new_chart', kind: 'release', default: false, epic: 'stillstats#900' },
  { name: 'ops_slow_query', kind: 'ops', default: false },
] as const satisfies readonly FlagDefinition[]

async function valuesRoot(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'flag-values-'))
  for (const [environment, text] of Object.entries(files))
    await writeFile(join(root, `${environment}.json`), text)
  return root
}

describe('a flag', () => {
  test('reads the value it is given', () => {
    const read = flagsOf({ release_new_chart: true, ops_slow_query: false }, registry)

    expect(read.read('release_new_chart')).toBe(true)
    expect(read.read('ops_slow_query')).toBe(false)
  })

  test('with no value given, reads its default, off', () => {
    expect(flagsOf({}, registry).read('release_new_chart')).toBe(false)
  })
})

describe('the flag values', () => {
  test('carry every flag in the registry, with its value', () => {
    expect(flagsOf({ ops_slow_query: true }, registry).values()).toEqual({
      release_new_chart: false,
      ops_slow_query: true,
    })
  })
})

describe("the flags of the API's environment", () => {
  test("come from that environment's values file, not the other's", async () => {
    const root = await valuesRoot({
      staging: '{ "release_new_chart": true, "ops_slow_query": false }',
      production: '{ "release_new_chart": false, "ops_slow_query": true }',
    })

    expect(flagsOfEnvironment('staging', registry, root).values()).toEqual({
      release_new_chart: true,
      ops_slow_query: false,
    })
    expect(flagsOfEnvironment('production', registry, root).values()).toEqual({
      release_new_chart: false,
      ops_slow_query: true,
    })
  })

  test('stop the API from starting when the file is missing, and name the file', async () => {
    const root = await valuesRoot({ staging: '{}' })

    expect(() => flagsOfEnvironment('production', registry, root)).toThrow(
      /production\.json.*ENOENT/,
    )
  })

  test.for([
    [
      'a name the registry lacks',
      '{ "release_new_chart": false, "ops_slow_query": false, "release_gone": true }',
      /release_gone/,
    ],
    ['a flag left out', '{ "release_new_chart": false }', /ops_slow_query/],
    [
      'a value that is not true or false',
      '{ "release_new_chart": "true", "ops_slow_query": false }',
      /release_new_chart/,
    ],
  ] as const)('stop the API from starting on %s, and name it', async ([, text, named]) => {
    const root = await valuesRoot({ production: text })

    expect(() => flagsOfEnvironment('production', registry, root)).toThrow(named)
  })

  test('read the committed values file of each environment against the real registry', () => {
    for (const environment of ['staging', 'production'] as const)
      expect(Object.keys(flagsOfEnvironment(environment).values()).sort()).toEqual(
        flags.map(({ name }) => name).sort(),
      )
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
    expect(flagsOf({}).read('release_misspelt')).toBe(false)
  })
})
