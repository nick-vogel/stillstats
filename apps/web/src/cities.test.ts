// Limits: these tests cover the city bars as pure functions. No test here draws the bars or can
// prove which city names Google answers. Nick checks those at /app in a real browser.
import type { City } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { cityBarsOf } from './cities.ts'

/** Cities with engaged views from `first` down by one, each name from the list given. */
function citiesOf(names: string[], first = 100): City[] {
  return names.map((name, i) => ({ name, engagedViews: first - i, views: first - i + 1 }))
}

describe('the city bars', () => {
  test('draw two cities of one name as two bars, each with its own key', () => {
    const bars = cityBarsOf(citiesOf(['Springfield', 'Springfield']), 'en-US')

    expect(bars.map(({ name }) => name)).toEqual(['Springfield', 'Springfield'])
    expect(new Set(bars.map(({ key }) => key)).size).toBe(2)
  })
})
