// Limits: this reads the style each card is given, not what a browser paints from it. The radii are
// what YouTube drew on 2026-12-26 (`docs/research/youtube-corner-radius.md`), so a later change on
// YouTube's side shows only in a new measurement.
import { expect, test } from 'vitest'
import { cardStyle } from '../src/rails.tsx'
import { LANDSCAPE_TILES, SHORTS_TILES } from '../src/thumbnail-sizes.ts'

test('each card draws the corner radius YouTube gives its surface, and a stress tile, which stands for none, sets no radius', () => {
  const cornerOf = (tile: (typeof LANDSCAPE_TILES)[number]) => [
    tile.width,
    cardStyle(tile, { title: 'A title' })['--t-corner'],
  ]

  expect(LANDSCAPE_TILES.map(cornerOf)).toEqual([
    [500, '12px'],
    [376, '12px'],
    [347, '12px'],
    [220, '8px'],
    [160, '8px'],
    [72, undefined],
  ])
  expect(SHORTS_TILES.map(cornerOf)).toEqual([
    [208, '8px'],
    [186, '8px'],
    [148, '8px'],
    [72, undefined],
  ])
})
