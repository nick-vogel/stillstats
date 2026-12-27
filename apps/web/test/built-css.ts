import { type Colour, declarationsIn } from '@creator-analytics/visual-system/testing'
import type { ThemeValue } from './shadcn-default-theme.ts'

type Declaration = { property: string; value: string }

const quoted = String.raw`"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'`

// Comments, quoted strings and url() hold text that is no declared value, such as the `%23fff`
// fill of the grain's data URI or a `content` string. A url() is read to its closing quote first:
// the grain's quoted SVG names `url(%23n)`, whose `)` would otherwise end the url() inside the
// quotes and pair every later quote with the wrong one.
const notValueText = new RegExp(
  String.raw`\/\*[\s\S]*?\*\/|url\(\s*(?:${quoted})\s*\)|url\([^)]*\)|${quoted}`,
  'gi',
)

// A declaration opens after `{` or `;` and closes at `;` or `}`, so a selector such as `a:hover`
// and a media feature such as `(min-width:53.625rem)` never read as one.
const declarationPattern = /(?<=[{;]\s*)([-\w]+)\s*:([^;{}]*)(?=[;}])/g

function declarationsWrittenIn(css: string): Declaration[] {
  return [...css.replace(notValueText, ' ').matchAll(declarationPattern)].map(
    ([, property = '', value = '']) => ({ property: property.toLowerCase(), value: value.trim() }),
  )
}

function coloursOf({ property, value }: Declaration): Colour[] {
  return declarationsIn(`{${property}:${value}}`).flatMap(({ colours }) => colours)
}

function outsideTokens(css: string, tokens: readonly string[]): Declaration[] {
  const declaredByTheVisualSystem = new Set(tokens)
  return declarationsWrittenIn(css).filter(
    ({ property }) => !declaredByTheVisualSystem.has(property),
  )
}

/**
 * Every colour a stylesheet writes in a declaration whose property is not one of the visual
 * system's `tokens`. The tokens' own declarations, in either colour scheme, are the only place a
 * colour may be written. A colour keyword or a colour function the visual system's colour reader
 * cannot read, such as `color-mix()`, throws, so it never passes unseen.
 */
export function coloursOutsideTokens(
  css: string,
  tokens: readonly string[],
): { property: string; written: string }[] {
  return outsideTokens(css, tokens).flatMap((declaration) =>
    coloursOf(declaration).map(({ written }) => ({ property: declaration.property, written })),
  )
}

const length = /^(-?\d*\.?\d+)([a-z%]*)$/i

// A minifier writes `0.625rem` as `.625rem`, so a length is compared by number and unit, and only
// as a declaration's whole value: `53.625rem` and `1.625rem` hold `.625rem` but are not it.
function isSameValue(written: string, expected: string): boolean {
  const [, number = '', unit = ''] = length.exec(written) ?? []
  const [, expectedNumber = '', expectedUnit = ''] = length.exec(expected) ?? []
  if (number && expectedNumber) {
    return Number(number) === Number(expectedNumber) && unit.toLowerCase() === expectedUnit
  }
  return written.replace(/\s+/g, ' ') === expected
}

/**
 * Every declaration outside the visual system's `tokens` that writes one of shadcn's default theme
 * values as its whole value. Its colours need no list: `coloursOutsideTokens` refuses every one.
 */
export function shadcnDefaultsIn(
  css: string,
  tokens: readonly string[],
  defaults: readonly ThemeValue[],
): (Declaration & { variable: string })[] {
  return outsideTokens(css, tokens).flatMap((declaration) => {
    const match = defaults.find(({ value }) => isSameValue(declaration.value, value))
    return match ? [{ ...declaration, variable: match.variable }] : []
  })
}

/** The text between the braces of the block that opens at `open`, nested blocks included. */
export function blockAt(css: string, open: number): string {
  let depth = 0
  for (let at = open; at < css.length; at++) {
    if (css[at] === '{') depth += 1
    if (css[at] === '}') depth -= 1
    if (depth === 0) return css.slice(open + 1, at)
  }
  return css.slice(open + 1)
}

function selectorsIn(css: string): string[] {
  return [...css.matchAll(/([^{};]+)\{[^{}]*\}/g)].map(([, selector = '']) => selector.trim())
}

/**
 * The selector of every Preflight rule in a stylesheet: each rule in a `base` layer, which is the
 * layer Tailwind imports Preflight into, and any rule naming `::file-selector-button`, which only
 * Preflight's box reset does here.
 */
export function preflightRulesIn(css: string): string[] {
  const uncommented = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const inBase = [...uncommented.matchAll(/@layer\s+base\s*\{/g)].flatMap((opening) =>
    selectorsIn(blockAt(uncommented, (opening.index ?? 0) + opening[0].length - 1)),
  )
  const fileButtonResets = selectorsIn(uncommented).filter((selector) =>
    selector.includes('::file-selector-button'),
  )
  return [...new Set([...inBase, ...fileButtonResets])]
}
