// The suite's flag values, which the API's test harness and the web app's fake API answer by
// default. Most of these tests read a test registry, so their cases do not depend on which flags
// the real one holds.

import { describe, expect, test } from 'vitest'
import type { FlagDefinition } from '../src/flags.ts'
import { suiteFlags } from './testing.ts'

const registry = [
  { name: 'release_new_chart', kind: 'release', default: false, epic: 'stillstats#900' },
  { name: 'ops_slow_query', kind: 'ops', default: false },
] as const satisfies readonly FlagDefinition[]

describe("the suite's flags", () => {
  test('with STILLSTATS_SUITE_FLAGS unset, hold every flag at its registry default', () => {
    expect(suiteFlags(undefined, registry)).toEqual({
      release_new_chart: false,
      ops_slow_query: false,
    })
  })

  test('with STILLSTATS_SUITE_FLAGS unset, hold the real registry at its defaults', () => {
    expect(suiteFlags(undefined)).toEqual({
      release_summary_rhythm: false,
      release_card_comparison: false,
      release_chart_grouping: false,
      release_chart_toggles: false,
      release_date_range_picker: false,
    })
  })

  test("with STILLSTATS_SUITE_FLAGS set to a values file's JSON, hold its values", () => {
    expect(suiteFlags('{"ops_slow_query":false,"release_new_chart":true}', registry)).toEqual({
      release_new_chart: true,
      ops_slow_query: false,
    })
  })

  test.each([
    ['a name the registry lacks', '{"release_gone":true}', /release_gone/],
    ['a value that is not true or false', '{"release_new_chart":"true"}', /release_new_chart/],
    ['text that is not JSON', 'release_new_chart=true', /STILLSTATS_SUITE_FLAGS/],
    ['an array', '[]', /STILLSTATS_SUITE_FLAGS is not a JSON object/],
    ['true', 'true', /STILLSTATS_SUITE_FLAGS is not a JSON object/],
    ['false', 'false', /STILLSTATS_SUITE_FLAGS is not a JSON object/],
    ['a number', '123', /STILLSTATS_SUITE_FLAGS is not a JSON object/],
    ['an empty JSON string', '""', /STILLSTATS_SUITE_FLAGS is not a JSON object/],
    ['a JSON string', '"abc"', /STILLSTATS_SUITE_FLAGS is not a JSON object/],
    ['null', 'null', /STILLSTATS_SUITE_FLAGS is not a JSON object/],
  ])('refuse %s, so the run never quietly uses the defaults', (_, json, named) => {
    expect(() => suiteFlags(json, registry)).toThrow(named)
  })
})
