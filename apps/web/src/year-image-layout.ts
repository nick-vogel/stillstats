import type { YearImage, YearImageSize } from './year-image.ts'
import { type BlockContent, type BlockSpec, blockOf } from './year-image-block.ts'
import {
  bodyStyle,
  displayStyle,
  fittedStyleOf,
  linesOf,
  type Mark,
  type Ruler,
  type TextStyle,
} from './year-image-text.ts'

// Where everything in a **Year image** goes (stillstats#688): a pure function of what the picture
// says and of how wide its fonts run, so a test reads it without a canvas. `year-image-draw.ts`
// draws the marks it returns, in their order.

/** The pixels a design unit takes in the file, whatever the screen's own pixel ratio. */
export const pixelsPerUnit = 3

export interface YearImageLayout {
  width: number
  height: number
  marks: Mark[]
}

/** The channel name's size, down to the smallest it goes before it takes another line. */
interface NameSpec {
  largest: number
  smallest: number
  lines: number
}

interface Frame {
  width: number
  height: number
  pad: number
  /** The top of the first line and the baseline of the last. */
  top: number
  bottom: number
  name: NameSpec
  foot: number
  space: number
}

const frames: Record<YearImageSize, Frame> = {
  // 11 to 7, the shape of the box Discord's web app gives one picture (550 by 350).
  chat: {
    width: 550,
    height: 350,
    pad: 26,
    top: 22,
    bottom: 329,
    name: { largest: 27, smallest: 19, lines: 2 },
    foot: 12.5,
    space: 13,
  },
  // 9 to 16. The text keeps clear of the top 250 pixels and the bottom 270, where a story's own
  // controls sit.
  story: {
    width: 360,
    height: 640,
    pad: 22,
    top: 85,
    bottom: 550,
    name: { largest: 32, smallest: 21, lines: 3 },
    foot: 12,
    space: 17,
  },
}

/** The channel name on a story of two or three metrics, whose two blocks need the height. */
const nameOverTwoBlocks: NameSpec = { largest: 32, smallest: 19, lines: 2 }

const chatOfOne: BlockSpec = {
  yearColumn: 70,
  gap: 14,
  year: 24.5,
  through: 14,
  label: [18, 18],
  change: [17, 17],
  row: 15,
  rows: [0, 44, 34, 25, 19],
  rowMost: [0, 72, 56, 42, 34],
  rowGaps: [4, 4, 4, 4, 4],
  barMost: 400,
  totalMost: 108,
  inset: 11,
  number: 14,
  numberInset: 11,
  least: 11.5,
  weights: [1],
  firstLeast: 1,
}

/** The chat's block by how many metrics it holds. */
const chatSpecs: BlockSpec[] = [
  chatOfOne,
  // Two metrics share every size but their totals', so their lines run level across the picture.
  { ...chatOfOne, label: [17.5, 17.5], change: [16, 16], weights: [1.45, 1], firstLeast: 0.5 },
  {
    ...chatOfOne,
    yearColumn: 68,
    label: [17.5, 14],
    change: [16, 13.5],
    number: 12,
    numberInset: 7,
    weights: [1.5, 1, 1],
    firstLeast: 0.36,
  },
]

const storyBlock: BlockSpec = {
  yearColumn: 63,
  gap: 14,
  year: 22,
  through: 13,
  label: [17.5, 14],
  change: [16, 12.5],
  row: 13.5,
  rows: [0, 32, 24, 18.5, 15.5],
  rowMost: [0, 46, 36, 30, 26],
  rowGaps: [3, 3, 3, 3, 3],
  barMost: 96,
  totalMost: 84,
  inset: 9,
  number: 12.5,
  numberInset: 9,
  least: 10.5,
  weights: [1],
  firstLeast: 1,
}

const storyOfOne: BlockSpec = {
  ...storyBlock,
  year: 22.5,
  through: 14,
  label: [21, 21],
  change: [19, 19],
  row: 16,
  rows: [0, 44, 38, 32, 28],
  rowMost: [0, 72, 60, 52, 44],
  rowGaps: [7, 7, 7, 7, 7],
  barMost: 128,
  totalMost: 104,
  inset: 11,
  number: 15,
  numberInset: 11,
}

/** The two smaller metrics of a story's three, side by side under the first. */
const storyPair: BlockSpec = {
  ...storyBlock,
  year: 20,
  through: 11.5,
  label: [13.2, 13.2],
  change: [12.5, 12.5],
  row: 11.5,
  number: 11,
  numberInset: 7,
  rows: [0, 28, 19, 15, 13.25],
  rowMost: [0, 40, 30, 24, 20.75],
  // Four earlier years stand closer, so each bar is tall enough for its number.
  rowGaps: [3, 3, 3, 3, 2],
  weights: [1, 1],
  firstLeast: 0.36,
}

/** The space between a story's two blocks, and the first bar's part of the height the two share. */
const twoBlocks = { between: 21, first: 0.62 }

/** Where everything in the picture goes, a story's in the middle of the height it may use. */
export function yearImageLayoutOf(
  image: YearImage,
  size: YearImageSize,
  ruler: Ruler,
): YearImageLayout {
  const { width, height } = frames[size]
  const { marks, left } = arrangedIn(frames[size], image, size, ruler)
  if (size === 'chat' || left <= 8) return { width, height, marks }
  const { top, bottom } = frames[size]
  const shorter = { ...frames[size], top: top + left / 2, bottom: bottom - left / 2 }
  return { width, height, marks: arrangedIn(shorter, image, size, ruler).marks }
}

/** The picture's marks from its frame's top to its bottom, and the height they left over. */
function arrangedIn(frame: Frame, image: YearImage, size: YearImageSize, ruler: Ruler) {
  const { width, pad, foot, space } = frame
  const inner = width - pad * 2
  const twoBlocksTall = size === 'story' && image.metrics.length > 1
  const name = nameMarksOf(frame, twoBlocksTall ? nameOverTwoBlocks : frame.name, image, ruler)
  const footer = footMarksOf(frame, image, ruler)
  const top = name.base + space
  const room = footer.base - foot * 0.85 - space - top
  const blocks = blocksOf(image, size, ruler, pad, inner, top, room)
  return { marks: [...name.marks, ...footer.marks, ...blocks.marks], left: blocks.left }
}

function nameMarksOf(frame: Frame, spec: NameSpec, { channel }: YearImage, ruler: Ruler) {
  const { width, pad, top } = frame
  const inner = width - pad * 2
  let style = displayStyle(spec.largest)
  while (style.size > spec.smallest && ruler.widthOf(channel, style) > inner) {
    style = displayStyle(style.size - 0.5)
  }
  const lines = linesOf(ruler, channel, style, inner, spec.lines)
  const baseOf = (index: number) => top + style.size * (0.8 + index * 1.06)
  const marks = lines.map((text, index): Mark => {
    return { kind: 'text', text, x: pad, y: baseOf(index), style, ink: 'ink' }
  })
  return { marks, base: baseOf(Math.max(0, lines.length - 1)) }
}

/**
 * The foot: the address at the right, and at the left what the picture must say to stay true away
 * from the page. The small print goes beside the address where there is room, or else under it.
 */
function footMarksOf(frame: Frame, { through, print }: YearImage, ruler: Ruler) {
  const { width, pad, bottom, foot } = frame
  const address = 'stillstats.com'
  const addressStyle: TextStyle = { ...displayStyle(foot + 2.5), track: -0.4 }
  const addressWidth = ruler.widthOf(address, addressStyle)
  const room = width - pad * 2 - addressWidth - 18
  const printStyle: TextStyle = { ...bodyStyle(9), weight: 400 }
  const under = print !== null && (through !== null || ruler.widthOf(print, printStyle) > room)
  const base = under ? bottom - printStyle.size * 1.6 : bottom
  const x = width - pad - addressWidth
  const marks: Mark[] = [
    { kind: 'text', text: address, x, y: base, style: addressStyle, ink: 'ink' },
  ]
  if (through !== null) {
    const text = `Every year ${through}`
    const style = fittedStyleOf(ruler, [text], bodyStyle, foot, room)
    marks.push({ kind: 'text', text, x: pad, y: base, style, ink: 'inkSoft' })
  }
  if (print !== null) {
    marks.push({ kind: 'text', text: print, x: pad, y: bottom, style: printStyle, ink: 'inkSoft' })
  }
  return { marks, base }
}

/**
 * The years: one block, or on a story of two or three metrics the first over the others. Where the
 * bars of one block have no room for their numbers, those of the other go without them too.
 */
function blocksOf(
  image: YearImage,
  size: YearImageSize,
  ruler: Ruler,
  x: number,
  width: number,
  top: number,
  room: number,
): { marks: Mark[]; left: number } {
  const blocksWith = (numbers: boolean) =>
    placedBlocksOf(image, size, ruler, x, width, top, room, numbers)
  const blocks = blocksWith(true)
  return blocks.numbered ? blocks : blocksWith(false)
}

function placedBlocksOf(
  { metrics, year, through }: YearImage,
  size: YearImageSize,
  ruler: Ruler,
  x: number,
  width: number,
  top: number,
  room: number,
  numbers: boolean,
): { marks: Mark[]; left: number; numbered: boolean } {
  const chat = size === 'chat'
  if (chat || metrics.length === 1) {
    const spec = (chat ? chatSpecs[metrics.length - 1] : undefined) ?? storyOfOne
    const content = { metrics, year, through, spec, numbers, minor: false }
    return blockOf(ruler, x, width, content).place(top, room)
  }
  const minor = metrics.length > 2
  const blockAs = (content: Pick<BlockContent, 'metrics' | 'spec' | 'minor'>) =>
    blockOf(ruler, x, width, { ...content, year, through, numbers })
  const first = { metrics: metrics.slice(0, 1), spec: storyBlock, minor: false }
  const spec = minor ? storyPair : storyBlock
  const others = { metrics: metrics.slice(1), spec, minor }
  const upper = blockAs(first)
  const { fixed } = blockAs(others)
  const upperRoom = upper.fixed + (room - twoBlocks.between - upper.fixed - fixed) * twoBlocks.first
  const above = upper.place(top, upperRoom)
  // The first metric's total is the picture's largest.
  const totalMost = Math.min(spec.totalMost, above.total)
  const below = blockAs({ ...others, spec: { ...spec, totalMost } }).place(
    top + upperRoom - above.left + twoBlocks.between,
    room - twoBlocks.between - upperRoom,
  )
  return {
    marks: [...above.marks, ...below.marks],
    left: above.left + below.left,
    numbered: above.numbered && below.numbered,
  }
}
