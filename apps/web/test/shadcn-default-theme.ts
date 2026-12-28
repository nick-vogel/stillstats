/** A CSS variable shadcn's default theme sets, and the value it sets it to. */
export type ThemeValue = { variable: string; value: string }

// The one value of shadcn's default theme that is no colour, from
// https://ui.shadcn.com/docs/theming, fetched 2026-11-02, for shadcn 4.23.0 (the CLI the web app
// pins). ADR 0014's rule 3 fails the build on it in the CSS the build emits, and on every colour
// outside the visual system's tokens, shadcn's included, with no list of them. When the pinned
// shadcn moves, read the page again and update the value and the version here.
export const shadcnDefaultTheme: readonly ThemeValue[] = [
  { variable: '--radius', value: '0.625rem' },
]
