// Limits: these tests read a test registry, since the real one is empty until a flagged epic's
// first ticket adds its release flag. flags-command.test.ts runs the check on the committed files.

import type { FlagDefinition } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { parseFlagValues, setFlagValue } from './flag-values.ts'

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

  test("is refused when it is not JSON, and the refusal keeps the parser's own error", () => {
    const text = '{ "release_new_chart": true, }'
    let parserError = ''
    try {
      JSON.parse(text)
    } catch (error) {
      parserError = (error as Error).message
    }
    expect(() => parseFlagValues(text, registry)).toThrow(parserError)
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
