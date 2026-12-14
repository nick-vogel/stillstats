// Run from the repo root: node docs/reviews/stillstats-257/repro/flag-off-placement.ts
// Compares the base's placementsOf with the branch's over every layout of up to 5 cards, 3 widths each,
// with the flag off (itemOf's catalog heights). Prints MISMATCH lines, or "same: <n> layouts".

import { placementsOf as branch } from '../../../../apps/web/src/summary-grid.ts'
import { type CardType, cardTypes } from '../../../../packages/api-types/src/index.ts'
import { placementsOf as base } from './summary-grid.base.ts'

const types = Object.keys(cardTypes) as CardType[]
const widths = [3, 4, 6, 8, 12]
let count = 0
let bad = 0
function* layouts(len: number): Generator<{ type: CardType; width: number; rows: number }[]> {
  if (len === 0) return yield []
  for (const rest of layouts(len - 1))
    for (const type of types)
      for (const width of widths) yield [...rest, { type, width, rows: cardTypes[type].rows }]
}
for (let len = 1; len <= 4; len++) {
  for (const items of layouts(len)) {
    count++
    const a = JSON.stringify(base(items))
    const b = JSON.stringify(branch(items))
    if (a !== b && bad++ < 5)
      console.log('MISMATCH', JSON.stringify(items.map((i) => `${i.type}:${i.width}`)))
  }
}
console.log(bad === 0 ? `same: ${count} layouts` : `${bad} mismatches of ${count}`)
