import { describe, expect, test } from 'vitest'
import { chartOptionsButtonOf } from './chart-options.ts'

describe('the Chart options button names the grouping and the mode (stillstats#572)', () => {
  test('a grouping other than Day names its period, with the running total after a middle dot', () => {
    expect(
      chartOptionsButtonOf({
        grouping: 'month',
        groupingShown: true,
        mode: 'daily',
        modesShown: true,
      }),
    ).toEqual({ text: 'Monthly', name: 'Chart options, Monthly' })
    expect(
      chartOptionsButtonOf({
        grouping: 'quarter',
        groupingShown: true,
        mode: 'aggregate',
        modesShown: true,
      }),
    ).toEqual({
      text: 'Quarterly · Running total',
      name: 'Chart options, Quarterly · Running total',
    })
    expect(
      chartOptionsButtonOf({
        grouping: 'week',
        groupingShown: true,
        mode: 'aggregate',
        modesShown: true,
      }).text,
    ).toBe('Weekly · Running total')
  })

  test('Day, or no grouping at all as on one video, names the mode alone, so the button never says "Daily · Running total"', () => {
    expect(
      chartOptionsButtonOf({
        grouping: 'day',
        groupingShown: true,
        mode: 'daily',
        modesShown: true,
      }).text,
    ).toBe('Daily')
    expect(
      chartOptionsButtonOf({
        grouping: 'day',
        groupingShown: true,
        mode: 'aggregate',
        modesShown: true,
      }).text,
    ).toBe('Running total')
    expect(
      chartOptionsButtonOf({
        grouping: 'day',
        groupingShown: false,
        mode: 'aggregate',
        modesShown: true,
      }),
    ).toEqual({ text: 'Running total', name: 'Chart options, Running total' })
  })

  test('a saved running total the charts do not draw, as over the rates alone, is not named', () => {
    expect(
      chartOptionsButtonOf({
        grouping: 'month',
        groupingShown: true,
        mode: 'aggregate',
        modesShown: false,
      }).text,
    ).toBe('Monthly')
    expect(
      chartOptionsButtonOf({
        grouping: 'day',
        groupingShown: false,
        mode: 'aggregate',
        modesShown: false,
      }).text,
    ).toBe('Daily')
  })
})
