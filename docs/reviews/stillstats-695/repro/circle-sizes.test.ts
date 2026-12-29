// Limits: the ruler adds up each letter's own advance and leaves out kerning. Headless Chrome with the
// app's fonts shows the same fault, by up to 1.65 units (pre-pr-review-1.md, issue 2).

import { expect, test } from 'vitest'
import { yearImageOf } from '../../../../apps/web/src/year-image.ts'
import { answer, running, totals } from '../../../../apps/web/src/year-image-fixture.ts'
import { yearImageLayoutOf } from '../../../../apps/web/src/year-image-layout.ts'
import type { Ruler, TextStyle } from '../../../../apps/web/src/year-image-text.ts'
import type { YearReportMetric } from '../../../../packages/api-types/src/index.ts'

/**
 * Each letter's advance at a size of 1, measured from the app's own fonts in Chrome on 2026-12-25.
 * Every figure of the mono font is 0.6 wide.
 */
const advances: Record<'display' | 'body', [number, string][]> = {
  display: [
    [0.191, ' '],
    [0.22, '.,:'],
    [0.244, 'ijl'],
    [0.252, 'I'],
    [0.33, '()-'],
    [0.339, '1'],
    [0.363, 'f'],
    [0.404, 't'],
    [0.418, '+'],
    [0.425, '/'],
    [0.439, '−'],
    [0.472, 'r'],
    [0.485, 's'],
    [0.5, 'z'],
    [0.506, '–'],
    [0.515, '7'],
    [0.518, 'ac'],
    [0.53, 'g'],
    [0.535, 'ev'],
    [0.542, 'x'],
    [0.546, 'y'],
    [0.548, 'L'],
    [0.551, 'o'],
    [0.555, 'hnu'],
    [0.558, 'k'],
    [0.56, 'F'],
    [0.561, 'd'],
    [0.565, 'bpq'],
    [0.571, 'T'],
    [0.58, 'E'],
    [0.587, 'JZ'],
    [0.609, '8'],
    [0.615, '2'],
    [0.621, '36'],
    [0.624, '9'],
    [0.626, 'P'],
    [0.628, '5'],
    [0.629, 'S4'],
    [0.646, 'B$'],
    [0.647, '…'],
    [0.655, 'R'],
    [0.656, 'K'],
    [0.66, 'U'],
    [0.664, 'Y'],
    [0.669, 'V'],
    [0.67, 'X'],
    [0.675, '0€'],
    [0.68, 'HN'],
    [0.682, 'D'],
    [0.692, 'C'],
    [0.696, 'A'],
    [0.72, 'G'],
    [0.744, 'OQ'],
    [0.783, 'w'],
    [0.83, 'M'],
    [0.841, 'm'],
    [0.85, '%'],
    [0.974, 'W'],
  ],
  body: [
    [0.196, ' '],
    [0.236, 'ijl.,:'],
    [0.258, 'I'],
    [0.286, 'f'],
    [0.316, 't'],
    [0.333, '()'],
    [0.35, '/'],
    [0.383, 'r'],
    [0.396, '-'],
    [0.5, '–'],
    [0.508, 'z'],
    [0.523, 's'],
    [0.531, 'v'],
    [0.534, 'x'],
    [0.539, 'k'],
    [0.54, 'Jy'],
    [0.544, 'L'],
    [0.554, 'c'],
    [0.572, 'u'],
    [0.576, 'Faeo0123456789$€+−'],
    [0.578, 'hn'],
    [0.581, 'bd'],
    [0.582, 'gpq'],
    [0.584, 'E'],
    [0.61, 'P'],
    [0.611, 'S'],
    [0.618, 'Z'],
    [0.619, 'Y'],
    [0.623, 'T'],
    [0.63, 'R'],
    [0.635, 'B'],
    [0.638, 'K'],
    [0.655, 'X'],
    [0.685, 'U'],
    [0.686, 'C'],
    [0.688, 'AV'],
    [0.7, 'HN'],
    [0.701, 'D'],
    [0.706, 'G'],
    [0.742, '…'],
    [0.751, 'OQ'],
    [0.796, '%'],
    [0.83, 'w'],
    [0.872, 'M'],
    [0.873, 'm'],
    [1.052, 'W'],
  ],
}

const advanceOfLetter = Object.fromEntries(
  Object.entries(advances).map(([face, rows]) => [
    face,
    new Map(rows.flatMap(([advance, letters]) => [...letters].map((each) => [each, advance]))),
  ]),
)

function advanceOf(face: TextStyle['face'], letter: string): number {
  return advanceOfLetter[face]?.get(letter) ?? 0.6
}

/** How far a figure rises at a size of 1, measured with the advances. */
const rises: Record<TextStyle['face'], number> = { display: 0.68, body: 0.66, mono: 0.74 }

const ruler: Ruler = {
  widthOf: (text, { face, size, track }) =>
    [...text].reduce((sum, letter) => sum + advanceOf(face, letter) * size + track, 0),
  riseOf: ({ face, size }) => size * rises[face],
}

test.for<YearReportMetric[]>([
  ['estimatedMinutesWatched', 'averageViewPercentage', 'estimatedRevenue'],
  ['estimatedRevenue', 'averageViewPercentage', 'estimatedMinutesWatched'],
])("the selected year's circle is the largest: %s, %s, %s", (metrics) => {
  const report = answer(running, 2026, [totals(740), totals(1104), totals(912), totals(688)])
  const image = yearImageOf(report, 'Sample channel', metrics, 'en-US')
  const circles = yearImageLayoutOf(image, 'chat', ruler).marks.filter(
    (mark) => mark.kind === 'circle',
  )
  const [selected, ...earlier] = circles
  expect(earlier).toHaveLength(3)
  for (const { radius } of earlier) expect(radius).toBeLessThan(selected?.radius ?? 0)
})
