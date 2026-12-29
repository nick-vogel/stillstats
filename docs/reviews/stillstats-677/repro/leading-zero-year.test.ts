import { expect, test } from 'vitest'
import { routeOf, searchOf } from '../../../../apps/web/src/route.ts'

test('a year with a leading zero leaves an address that reads back as the same route', () => {
  const route = routeOf('year-report', '?year=0999')
  expect(routeOf('year-report', searchOf(route))).toEqual(route)
})

test('a year the page sends to the API is always four digits, which is all it accepts', () => {
  const { year } = routeOf('year-report', '?year=0999')
  expect(year === undefined || /^\d{4}$/.test(String(year))).toBe(true)
})
