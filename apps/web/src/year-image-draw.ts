import type { YearImage, YearImageSize } from './year-image.ts'
import { pixelsPerUnit, type YearImageLayout, yearImageLayoutOf } from './year-image-layout.ts'
import {
  bodyStyle,
  displayStyle,
  type Mark,
  monoStyle,
  type Ruler,
  type TextStyle,
} from './year-image-text.ts'

// Draws a **Year image** in the browser (stillstats#688): the marks of `yearImageLayoutOf`, in the
// theme and the fonts the page shows, to a PNG of the size's exact pixels on any screen.

/** A drawn picture: the file, and the same bytes as an address the panel's preview shows. */
export interface YearPicture {
  blob: Blob
  /** A `data:` URL, since the app's content security policy allows no `blob:` image. */
  url: string
  /** In pixels. */
  width: number
  height: number
}

/**
 * How long a drawing waits for the app's fonts, in milliseconds. Past it, or where one cannot load,
 * the picture takes the next font of the same stack, as the page around it does.
 */
const fontsWait = 5000

export async function drawYearImage(image: YearImage, size: YearImageSize): Promise<YearPicture> {
  const theme = getComputedStyle(document.documentElement)
  const tokenOf = (name: string) => theme.getPropertyValue(name).trim()
  const families = {
    display: tokenOf('--font-display'),
    body: tokenOf('--font-body'),
    mono: tokenOf('--font-mono'),
  }
  const fontOf = ({ face, weight, size }: TextStyle) => `${weight} ${size}px ${families[face]}`
  const styles = [displayStyle(16), bodyStyle(16), { ...bodyStyle(16), weight: 400 }, monoStyle(16)]
  await loaded(styles.map(fontOf))

  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser gave no canvas to draw the picture on.')
  const write = (style: TextStyle) => {
    context.font = fontOf(style)
    // Safari takes the letter spacing from 18.4. An older one sets and measures the text without it.
    if ('letterSpacing' in context) context.letterSpacing = `${style.track}px`
  }
  const ruler: Ruler = {
    widthOf: (text, style) => {
      write(style)
      return context.measureText(text).width
    },
    riseOf: (style) => {
      write(style)
      return context.measureText('0').actualBoundingBoxAscent
    },
  }
  const layout = yearImageLayoutOf(image, size, ruler)
  canvas.width = layout.width * pixelsPerUnit
  canvas.height = layout.height * pixelsPerUnit
  context.scale(pixelsPerUnit, pixelsPerUnit)
  // A canvas outside the page takes its direction from nothing, and every mark starts at its left.
  context.direction = 'ltr'

  drawGround(context, layout, tokenOf('--bg'), tokenOf('--bg-glow'))
  const colors = {
    ink: tokenOf('--ink'),
    inkSoft: tokenOf('--ink-soft'),
    onAccent: tokenOf('--on-accent'),
    line: tokenOf('--line'),
    accent: tokenOf('--accent'),
    ground: tokenOf('--bg'),
  }
  for (const mark of layout.marks) {
    context.save()
    if (mark.kind === 'text') write(mark.style)
    drawMark(context, mark, colors)
    context.restore()
  }

  // Not `toBlob`, which Chrome runs once the page is idle: a second later in a still window.
  const url = canvas.toDataURL('image/png')
  if (!url.startsWith('data:image/png'))
    throw new Error('This browser made no file of the picture.')
  return { blob: blobOf(url), url, width: canvas.width, height: canvas.height }
}

/** The file a `data:` URL holds. */
function blobOf(url: string): Blob {
  const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (byte) => byte.charCodeAt(0))
  return new Blob([bytes], { type: 'image/png' })
}

/** Waits until every font has loaded or failed to, or for `fontsWait` at most. */
async function loaded(fonts: string[]): Promise<void> {
  const loads = Promise.allSettled(fonts.map((font) => document.fonts.load(font)))
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise((resolve) => {
    timer = setTimeout(resolve, fontsWait)
  })
  await Promise.race([loads, late])
  clearTimeout(timer)
}

/** The page's own ground and the glow from its top edge, without its grain, which triples the file. */
function drawGround(
  context: CanvasRenderingContext2D,
  { width, height }: YearImageLayout,
  ground: string,
  glow: string,
): void {
  context.fillStyle = ground
  context.fillRect(0, 0, width, height)
  context.save()
  context.scale(1, (height * 0.6) / width)
  const gradient = context.createRadialGradient(width / 2, 0, 0, width / 2, 0, width)
  gradient.addColorStop(0, glow)
  // The glow's own color, so it fades without the grey that a fade to `transparent` passes through.
  gradient.addColorStop(1, glow.replace(/\/[^)]*/, '/ 0'))
  context.fillStyle = gradient
  context.fillRect(0, 0, width, width / 0.6)
  context.restore()
}

type Colors = Record<'ink' | 'inkSoft' | 'onAccent' | 'line' | 'accent' | 'ground', string>

function drawMark(context: CanvasRenderingContext2D, mark: Mark, colors: Colors): void {
  if (mark.kind === 'text') {
    if (mark.within) {
      const { x, y, width, height } = mark.within
      context.beginPath()
      context.rect(x, y, width, height)
      context.clip()
    }
    context.fillStyle = colors[mark.ink]
    context.fillText(mark.text, mark.x, mark.y)
    return
  }
  if (mark.kind === 'dot') {
    const { x, y, radius, open } = mark
    const edge = 1.5
    context.beginPath()
    context.arc(x, y, open ? radius - edge / 2 : radius, 0, Math.PI * 2)
    // An open dot hides the line it stands on.
    context.fillStyle = open ? colors.ground : colors.accent
    context.fill()
    if (!open) return
    context.strokeStyle = colors.accent
    context.lineWidth = edge
    context.stroke()
    return
  }
  if (mark.kind === 'circle') {
    const { x, y, radius, thick, share, soft } = mark
    const top = -Math.PI / 2
    const arcOf = (part: number, color: string) => {
      context.beginPath()
      context.arc(x, y, radius - thick / 2, top, top + part * Math.PI * 2)
      context.strokeStyle = color
      context.lineWidth = thick
      context.stroke()
    }
    arcOf(1, colors.line)
    if (soft) context.globalAlpha = 0.6
    if (share > 0) arcOf(share, colors.accent)
    return
  }
  const { kind, x, y, width, height } = mark
  context.fillStyle = {
    solid: colors.accent,
    outlined: colors.line,
    axis: colors.inkSoft,
    zero: colors.inkSoft,
    stem: colors.accent,
  }[kind]
  // The line is the quietest part of a number line, behind zero's mark and the dot.
  if (kind === 'axis') context.globalAlpha = 0.55
  context.fillRect(x, y, width, height)
  if (kind !== 'outlined') return
  context.strokeStyle = colors.accent
  context.lineWidth = 1
  context.strokeRect(x + 0.5, y + 0.5, Math.max(0, width - 1), Math.max(0, height - 1))
}
