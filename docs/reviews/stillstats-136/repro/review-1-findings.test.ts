import assert from 'node:assert/strict'
import test from 'node:test'
import { setFlagValue } from '../../../../apps/api/src/flag-values.ts'
import { flagsOf } from '../../../../apps/api/src/flags.ts'
import type { FlagDefinition } from '../../../../packages/api-types/src/flags.ts'
import { suiteFlags } from '../../../../packages/api-types/test/testing.ts'

const registry = [
  { name: 'release_new_chart', kind: 'release', default: false, epic: 'stillstats#900' },
  { name: 'ops_slow_query', kind: 'ops', default: false },
] as const satisfies readonly FlagDefinition[]

test('Finding 1: suiteFlags refuses non-object JSON instead of returning defaults or throwing TypeError', () => {
  for (const raw of ['[]', 'true', 'false', '123', '""', 'null', '"abc"']) {
    assert.throws(
      () => suiteFlags(raw, registry),
      /STILLSTATS_SUITE_FLAGS.*JSON object/,
      `expected STILLSTATS_SUITE_FLAGS object refusal for ${raw}`,
    )
  }
})

test('Finding 2: setFlagValue refuses non-object and invalid JSON with the values-file refusal message', () => {
  for (const raw of ['null', '123', 'true', '"hello"', '[]']) {
    assert.throws(
      () => setFlagValue(raw, 'release_new_chart', true, registry),
      /The values file is not a JSON object/,
      `expected JSON-object refusal for ${raw}`,
    )
  }
  assert.throws(
    () => setFlagValue('{ bad', 'release_new_chart', true, registry),
    /The values file is not JSON/,
  )
})

test('Finding 3: flagsOf.read returns false for names outside the registry even when values carries them', () => {
  const empty = flagsOf({ release_misspelt: true })
  assert.equal(empty.read('release_misspelt' as never), false)

  const populated = flagsOf({ release_misspelt: true }, registry)
  assert.equal(populated.read('release_misspelt' as never), false)

  assert.equal(empty.read('toString' as never), false)
})
