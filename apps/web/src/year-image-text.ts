// The marks a **Year image** is made of (stillstats#688), its type styles, and how its text fits a
// width. `year-image-layout.ts` and the files under it place the marks, and `year-image-draw.ts`
// draws them. Every length is in design units (`pixelsPerUnit`).

export interface TextStyle {
  face: 'display' | 'body' | 'mono'
  weight: number
  size: number
  /** The letter spacing. */
  track: number
}

/** How the fonts measure. `riseOf` is the height of a figure above its baseline. */
export interface Ruler {
  widthOf(text: string, style: TextStyle): number
  riseOf(style: TextStyle): number
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** A line of text from its left end, `x`, on its baseline, `y`. */
export interface TextMark {
  kind: 'text'
  text: string
  x: number
  y: number
  style: TextStyle
  ink: 'ink' | 'inkSoft' | 'onAccent'
  /** Only the part inside this box shows: a total again, over its own bar, in the bar's ink. */
  within?: Box
}

/**
 * The selected year's bar or an earlier year's (`outlined`), or a part of a year's number line: the
 * line itself (`axis`), the upright mark at zero, and the heavier line from there to its dot (`stem`).
 */
export interface BoxMark extends Box {
  kind: 'solid' | 'outlined' | 'axis' | 'zero' | 'stem'
}

/** The dot at a year's place on a number line, from its middle: open for an earlier year. */
export interface DotMark {
  kind: 'dot'
  x: number
  y: number
  radius: number
  open: boolean
}

/** A circle from its middle, `thick` inside its `radius`, filled clockwise from the top to `share`. */
export interface CircleMark {
  kind: 'circle'
  x: number
  y: number
  radius: number
  thick: number
  /** From 0 to 1. */
  share: number
  /** Whether it is an earlier year's, in a softer color. */
  soft: boolean
}

export type Mark = TextMark | BoxMark | DotMark | CircleMark

export function displayStyle(size: number): TextStyle {
  return { face: 'display', weight: 800, size, track: -0.03 * size }
}

export function bodyStyle(size: number): TextStyle {
  return { face: 'body', weight: 500, size, track: 0 }
}

/** The figure font runs wide, so the picture sets it a little closer than the page does. */
export function monoStyle(size: number): TextStyle {
  return { face: 'mono', weight: 500, size, track: -0.05 * size }
}

/** The style at `size`, or as much smaller as the widest of the texts needs to fit `width`. */
export function fittedStyleOf(
  ruler: Ruler,
  texts: string[],
  styleOf: (size: number) => TextStyle,
  size: number,
  width: number,
): TextStyle {
  const style = styleOf(size)
  const widest = Math.max(0, ...texts.map((text) => ruler.widthOf(text, style)))
  return widest <= width ? style : styleOf((size * width) / widest)
}

const segmenter = 'Segmenter' in Intl ? new Intl.Segmenter() : null

/** The text's letters as a reader counts them, so no accent or emoji is cut in two. */
function lettersOf(text: string): string[] {
  return segmenter ? Array.from(segmenter.segment(text), ({ segment }) => segment) : [...text]
}

/** The text on as many lines as `width` needs, up to `most`, the last cut short with an ellipsis. */
export function linesOf(
  ruler: Ruler,
  text: string,
  style: TextStyle,
  width: number,
  most: number,
): string[] {
  const fits = (line: string) => ruler.widthOf(line, style) <= width
  const lines: string[] = []
  const add = (piece: string, joint = '') => {
    const longer = `${lines.at(-1)}${joint}${piece}`
    if (lines.length > 0 && fits(longer)) lines[lines.length - 1] = longer
    else lines.push(piece)
  }
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (fits(word)) {
      add(word, ' ')
      continue
    }
    // A name with no spaces, as many scripts write one, breaks between its letters.
    const [first = '', ...others] = lettersOf(word)
    lines.push(first)
    for (const letter of others) add(letter)
  }
  if (lines.length <= most) return lines
  const last = lettersOf(lines.slice(most - 1).join(' '))
  const cut = () => `${last.join('').trimEnd()}…`
  while (last.length > 0 && !fits(cut())) last.pop()
  return [...lines.slice(0, most - 1), cut()]
}
