// Moved from nick-vogel/nlvogel-site at `6d5d921`. The AC and issue numbers, the gate, the check
// scripts and any path outside `docs/research/` and this package that these comments cite are
// nlvogel-site's.

/**
 * The two grayscale conversions the tool renders, and the `feColorMatrix` string that carries them.
 *
 * The weights are fitted to Photoshop's Black and White sliders, never typed. To change one, change
 * its sliders in `test/grayscale-weights.test.ts`, which derives the fit again.
 *
 * A matrix has no branch on hue, so it only approximates Photoshop's adjustment, and no
 * visitor-facing claim may say it reproduces it.
 *
 * Every filter that takes these needs `color-interpolation-filters="sRGB"`. SVG's default is
 * linearRGB, which draws different pixels with no error.
 */

/**
 * `[red, green, blue]` coefficients, on the scale where white's response is 1.0.
 * Every triple sums to 1 by construction, which is the white normalization.
 */
export type GrayscaleWeights = readonly [number, number, number]

/**
 * High Contrast Red Filter. Slider inputs 120, 120, -10, -50, -50, 120.
 * Darkens sky, brightens skin, and it is the conversion Nick judged visibly
 * better on 2026-08-23.
 */
export const RED_FILTER_WEIGHTS = [1.4865, -0.1351, -0.3514] as const

/**
 * High Contrast Blue Filter. Slider inputs -50, -50, -50, 150, 150, 150.
 * The opposite trade: it darkens skin and brightens sky, so a subject that
 * survives this one separates on its own shape rather than on its warmth.
 */
export const BLUE_FILTER_WEIGHTS = [-0.2941, -0.2941, 1.5882] as const

/**
 * The 20-value `values` string for one triple: the triple as each colour row, then the identity
 * alpha row. Derived, so the string and the weights cannot disagree.
 */
export const colorMatrixValues = (weights: GrayscaleWeights): string => {
  const row = `${weights[0]} ${weights[1]} ${weights[2]} 0 0`
  return `${row} ${row} ${row} 0 0 0 1 0`
}
