/**
 * A percent (22.5 for 22.5%) in the locale's percent with up to one decimal place, in full past
 * 100%, as "134.2%": the one way every screen writes an average view percentage. It is rounded to a
 * tenth in its own unit, with the binary error of the scaling cleared first, so 40.05 shows as
 * 40.1%.
 */
export function averageViewedTextOf(percent: number, locale?: string): string {
  const tenths = Math.round(Number((percent * 10).toFixed(6)))
  return (tenths / 1000).toLocaleString(locale, { style: 'percent', maximumFractionDigits: 1 })
}
