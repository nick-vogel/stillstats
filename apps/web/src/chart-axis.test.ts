// Limits: these tests use supplied plot widths and estimated text widths. The Chrome walk
// checks the rendered labels for overlap and the weekly ticks against the plotted points.
// Check the typography in a real browser with the reader's locale and zoom level.
import { describe, expect, test } from 'vitest'
import { axisTicksOf, periodDotsFit } from './chart-axis.ts'

describe('the x axis', () => {
  const day = (index: number) => `Day ${index + 1}`

  test('centres one day and labels both ends before measurement', () => {
    expect(axisTicksOf(1, 24, day)).toEqual([{ place: 0.5, label: 'Day 1' }])
    expect(axisTicksOf(28, 0, day)).toEqual([
      { place: 0, label: 'Day 1' },
      { place: 1, label: 'Day 28' },
    ])
  })

  test('uses fewer labels in a narrow plot and puts every label on a real day', () => {
    const narrow = axisTicksOf(28, 17, day)
    const wide = axisTicksOf(28, 48, day)
    expect(narrow.length).toBeGreaterThan(2)
    expect(narrow.length).toBeLessThan(wide.length)
    for (const { place, label } of [...narrow, ...wide]) {
      expect(label).toBe(day(place * 27))
    }
  })

  test('allows for the first and last labels facing inwards', () => {
    const labels = ['Dec 2025', 'Jan 2026', 'Feb 2026']
    expect(axisTicksOf(3, 12, (i) => labels[i] as string)).toHaveLength(2)
    expect(axisTicksOf(3, 16, (i) => labels[i] as string)).toHaveLength(3)
  })

  test('gives spaced periods a tick between labels and hides crowded dots', () => {
    expect(periodDotsFit(13, 18)).toBe(true)
    expect(periodDotsFit(53, 18)).toBe(false)
    const ticks = axisTicksOf(13, 18, day, { minorTicks: true })
    expect(ticks).toHaveLength(13)
    expect(ticks[1]).toEqual({ place: 1 / 12, label: null })
    expect(ticks.at(-1)).toEqual({ place: 1, label: 'Day 13' })
  })
})
