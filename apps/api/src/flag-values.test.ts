// Limits: most of these tests read a test registry, since the real one is empty until a flagged
// epic's first ticket adds its release flag. The committed values files are read against the real
// registry, so a value for a flag the registry lacks fails the suite.

import { readFileSync } from 'node:fs'
import { type FlagDefinition, flags } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import {
  deployEnvironments,
  flagEnvOf,
  parseFlagValues,
  setFlagValue,
  valuesFile,
  withFlagEnv,
} from './flag-values.ts'

const registry = [
  { name: 'release_new_chart', kind: 'release', default: false, epic: 'stillstats#900' },
  { name: 'ops_slow_query', kind: 'ops', default: false },
] as const satisfies readonly FlagDefinition[]

const both = '{\n  "ops_slow_query": false,\n  "release_new_chart": true\n}\n'

describe('a values file', () => {
  test('reads each flag of the registry with its value', () => {
    expect(parseFlagValues(both, registry)).toEqual({
      ops_slow_query: false,
      release_new_chart: true,
    })
  })

  test('is refused when it names a flag the registry lacks, and the refusal names it', () => {
    const text = '{ "ops_slow_query": false, "release_new_chart": true, "release_gone": true }'
    expect(() => parseFlagValues(text, registry)).toThrow(/release_gone/)
  })

  test('is refused when it leaves out a flag of the registry, and the refusal names it', () => {
    expect(() => parseFlagValues('{ "ops_slow_query": false }', registry)).toThrow(
      /release_new_chart/,
    )
  })

  test.each([
    ['a string', '"true"'],
    ['a number', '1'],
    ['null', 'null'],
  ])('is refused when a value is %s, and the refusal names the flag', (_, value) => {
    const text = `{ "ops_slow_query": false, "release_new_chart": ${value} }`
    expect(() => parseFlagValues(text, registry)).toThrow(/release_new_chart/)
  })

  test.each([
    ['text that is not JSON', 'release_new_chart=true'],
    ['an array', '[]'],
    ['null', 'null'],
  ])('is refused when it holds %s, as no JSON object of flags', (_, text) => {
    expect(() => parseFlagValues(text, registry)).toThrow(/JSON/)
  })

  test('names every problem in one refusal', () => {
    const text = '{ "release_new_chart": "on", "release_gone": true }'
    expect(() => parseFlagValues(text, registry)).toThrow(
      /(?=[\s\S]*release_new_chart)(?=[\s\S]*release_gone)(?=[\s\S]*ops_slow_query)/,
    )
  })
})

describe('a change of one value', () => {
  test('changes that flag only, and the file reads back with it', () => {
    const changed = setFlagValue(both, 'ops_slow_query', true, registry)
    expect(parseFlagValues(changed, registry)).toEqual({
      ops_slow_query: true,
      release_new_chart: true,
    })
  })

  test('adds a flag of the registry that the file leaves out', () => {
    const changed = setFlagValue('{ "ops_slow_query": false }', 'release_new_chart', true, registry)
    expect(parseFlagValues(changed, registry)).toEqual({
      ops_slow_query: false,
      release_new_chart: true,
    })
  })

  test('writes the flags in name order, so a flip changes one line', () => {
    const changed = setFlagValue(
      '{ "release_new_chart": false, "ops_slow_query": false }',
      'release_new_chart',
      true,
      registry,
    )
    expect(changed).toBe(both)
  })

  test('is refused for a flag the registry lacks', () => {
    expect(() => setFlagValue(both, 'release_gone', true, registry)).toThrow(/release_gone/)
  })

  test('is refused when the file names a flag the registry lacks', () => {
    const text = '{ "ops_slow_query": false, "release_new_chart": true, "release_gone": true }'
    expect(() => setFlagValue(text, 'ops_slow_query', true, registry)).toThrow(/release_gone/)
  })
})

describe('the FLAG_ vars of an environment', () => {
  test('hold every flag of the registry as true or false', () => {
    expect(flagEnvOf({ ops_slow_query: false, release_new_chart: true }, registry)).toEqual({
      FLAG_OPS_SLOW_QUERY: 'false',
      FLAG_RELEASE_NEW_CHART: 'true',
    })
  })
})

describe('an application env with the FLAG_ vars laid on', () => {
  const secrets = 'DATABASE_URL=postgres://web:a-secret@db/app\nBETTER_AUTH_SECRET="quoted"\n'
  const flagEnv = { FLAG_OPS_SLOW_QUERY: 'false', FLAG_RELEASE_NEW_CHART: 'true' }

  test('keeps every other line as it was, and adds each FLAG_ var', () => {
    const { text, changed } = withFlagEnv(secrets, flagEnv)
    expect(text.startsWith(secrets)).toBe(true)
    expect(text.slice(secrets.length).split('\n').filter(Boolean).sort()).toEqual([
      'FLAG_OPS_SLOW_QUERY=false',
      'FLAG_RELEASE_NEW_CHART=true',
    ])
    expect(changed.sort()).toEqual(['FLAG_OPS_SLOW_QUERY', 'FLAG_RELEASE_NEW_CHART'])
  })

  test('replaces a FLAG_ var whose value differs, and removes one the values do not hold', () => {
    const env = `${secrets}FLAG_RELEASE_NEW_CHART=false\nFLAG_RELEASE_GONE=true\nFLAG_OPS_SLOW_QUERY=false\n`
    const { text, changed } = withFlagEnv(env, flagEnv)
    expect(text).not.toMatch(/FLAG_RELEASE_GONE/)
    expect(text).toMatch(/^FLAG_RELEASE_NEW_CHART=true$/m)
    expect(text).not.toMatch(/^FLAG_RELEASE_NEW_CHART=false$/m)
    expect(text.startsWith(secrets)).toBe(true)
    expect(changed.sort()).toEqual(['FLAG_RELEASE_GONE', 'FLAG_RELEASE_NEW_CHART'])
  })

  test('changes nothing when every FLAG_ var already holds its value, in any order', () => {
    const env = `FLAG_RELEASE_NEW_CHART=true\n${secrets}FLAG_OPS_SLOW_QUERY=false`
    expect(withFlagEnv(env, flagEnv)).toEqual({ text: env, changed: [] })
  })

  test('changes nothing when there are no flags and no FLAG_ vars', () => {
    expect(withFlagEnv(secrets, {})).toEqual({ text: secrets, changed: [] })
  })

  test('removes every FLAG_ var when the registry is empty', () => {
    const { text, changed } = withFlagEnv(`${secrets}FLAG_RELEASE_GONE=true\n`, {})
    expect(text).toBe(secrets)
    expect(changed).toEqual(['FLAG_RELEASE_GONE'])
  })

  test('gives an empty env one line per FLAG_ var', () => {
    expect(withFlagEnv('', { FLAG_OPS_SLOW_QUERY: 'true' }).text).toBe('FLAG_OPS_SLOW_QUERY=true\n')
  })
})

describe('the committed values files', () => {
  test.each(deployEnvironments)(
    'hold a value for each flag of the registry, and no other: %s',
    (environment) => {
      const text = readFileSync(valuesFile(environment), 'utf8')
      expect(Object.keys(parseFlagValues(text, flags)).sort()).toEqual(
        flags.map(({ name }) => name).sort(),
      )
    },
  )
})
