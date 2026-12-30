import type { ExtensionSurface } from '@creator-analytics/api-types'
import { element, newTabLink, whenOpened } from '../dom.ts'
import type { ComparisonView } from './comparison.ts'
import { markOf } from './mark.ts'
import {
  type LineClick,
  type LineView,
  type PageView,
  type PillView,
  type SurfaceLink,
  type SurfaceView,
  showsAnswer,
} from './states.ts'
import { surfaceText } from './text.ts'

// The engaged views pill: the extension icon, the figure, then the label. Its tint is the inherited
// text colour, faint, so it reads in Studio's light and dark themes with no colour of its own.
// The icon is centred out of baseline alignment: a flex container with no baseline item takes its
// baseline from the icon's bottom edge, which would sit the pill's words about 2px above the text
// beside it at 13px.
const pillStyle = `
.pill { display: inline-flex; align-items: baseline; gap: 0.35em; padding: 0.15em 0.6em; border-radius: 999px; background: color-mix(in srgb, currentColor 12%, transparent); font: inherit; color: inherit; }
.pill svg { height: 1em; width: 1em; flex: none; align-self: center; }
`

// Words a screen reader hears and nobody sees, such as "engaged views" beside a figure whose
// surface shows no label.
const visuallyHidden =
  'position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;'

// Font and colour inherit through the shadow boundary, so the row takes the type and colours of
// the Studio element it sits in, in light and dark theme alike, and Studio's own stylesheets
// cannot reach inside. Sizes are relative for the same reason.
const rowStyle = `
:host { display: block; }
.row { display: flex; justify-content: space-between; align-items: baseline; gap: 0.5em; padding: 0.5em 0; font: inherit; color: inherit; }
.name { display: flex; align-items: baseline; gap: 0.5em; }
.answer { text-align: end; }
.through { font-size: 0.8em; opacity: 0.7; }
.comparison { padding: 0 0 0.5em; text-align: end; }
a { color: inherit; text-decoration: underline; }
${pillStyle}`

// A figure in a cell of Studio's table, on a line of its own under Studio's number and aligned to
// the cell's end like it. Studio's Views cell lays the number and the host out as one row that does
// not wrap, packed to the end, so anything wide beside the number pushes it left over the Date
// column, and a figure squeezed in beside it breaks onto two lines (creator-analytics#219). So the
// host adds no width to that row: it is an anchor of zero width, held to a line by its zero-width
// character, and the figure draws out of flow from it, under the number, on one line. The host's
// height follows Studio's align-items, which the fixture does not show, and under stretch it is the
// whole row's, so the figure drops one line (1lh, the number's line height, inherited) from the
// host's top rather than from its bottom. Only the extension's own element is styled; Studio's cell
// keeps its styles.
const cellStyle = `
:host { display: inline-block; position: relative; inline-size: 0; flex: none; vertical-align: top; }
.anchor::before { content: "\\200B"; }
.cell { position: absolute; top: 1lh; inset-inline-end: 0; margin-block-start: 0.2em; display: flex; align-items: baseline; gap: 0.4em; white-space: nowrap; font: inherit; color: inherit; }
.cell .label { ${visuallyHidden} }
${pillStyle}`

// The Content list's pill in Studio's Views column heading: the engaged views pill with no figure,
// small, under Studio's word "Views" and ending where the word ends (creator-analytics#230). The h3
// that holds the word clips anything drawn outside its 32px, and an inline anchor inside it blanked
// the heading, so the pill draws from an anchor of no width placed as a flex item of the heading's
// cell directly after the h3, which widens no column. The cell's line height is its own 47px, and
// shadow text inherits it, so the host declares its own, 1, and the pill declares it again over
// pillStyle's `font: inherit`. The word's 14px text box is centred on the cell's middle, so the
// pill starts half the heading's 12px type plus 2px below the anchor's middle, just under the word,
// and at 0.8em it ends 4px above the cell's bottom. The saved fixtures carry no styles, so these
// sizes are from real Studio (2026-10-15), and none is read from the page, which
// test/page-boundary.test.ts forbids. The heading sorts the table when clicked, and the pill sits
// over it, so nothing here takes pointer events and a click falls through to Studio's heading.
const headingStyle = `
:host { display: block; position: relative; inline-size: 0; flex: none; pointer-events: none; line-height: 1; }
.anchor::before { content: "\\200B"; }
.under { position: absolute; top: calc(50% + 0.5em); margin-block-start: 2px; inset-inline-end: 0; display: flex; white-space: nowrap; pointer-events: none; }
${pillStyle}
.under .pill { font-size: 0.8em; padding: 0.1em 0.45em; line-height: 1; }
`

// The analytics page's figure, in Studio's Views tile after its number row: the words "engaged
// views", then the mark and the number, then "Lifetime" only when the figure's period is not
// Studio's. The label comes first in the markup too, so a screen reader hears it before the figure.
// The host inherits the number's bold display face, so the label and the period declare the font of
// Studio's own "Views" label, never read from the page (test/page-boundary.test.ts forbids it).
// Stacked lines add no width to a tile whose width Studio sets, and the host is as wide as the tile,
// so it centres its own content. It sets no colour of its own, so it reads in Studio's light and
// dark themes (creator-analytics#229).
const figureStyle = `
:host { display: block; text-align: center; }
.figure { display: inline-flex; align-items: baseline; gap: 0.35em; font: inherit; color: inherit; }
.figure svg { height: 1em; width: 1em; flex: none; align-self: center; }
.label { font-family: Roboto, Arial, sans-serif; font-weight: normal; font-size: 0.85em; opacity: 0.7; }
.period { font-family: Roboto, Arial, sans-serif; font-weight: normal; font-size: 0.68em; opacity: 0.7; }
`

// Read apart from Studio's blue line (#575bfe) in its light and dark themes, by a colour-blind viewer
// too: every check of the palette validator passes for the pair on white and on #0f0f0f.
const chartLineColour = '#eb6834'

// On Studio's new analytics page the Views card is wide and its number starts at the card's own 16px,
// so the figure starts there too, and the text around both is 10px, so each host sets the sizes of
// the card's own type: 14px for the words, as "Views • 48 hours" is, and 18px for the figure, as
// the card's heading is (stillstats#92). Studio's stylesheet sets every div's padding to none, the
// host's own included, so the space at the start is inside it.
const hubFigureStyle = `${figureStyle}
:host { text-align: start; font: 14px/20px Roboto, Arial, sans-serif; }
.figure { font-size: 18px; font-weight: 700; line-height: 26px; }
.label { font-size: 14px; opacity: 1; }
.words { opacity: 0.7; }
.period { font-size: 12px; }
.label, .figure, .period { margin-inline-start: 16px; }
.key { display: none; }
:host([data-chart-line]) .key { display: inline-block; inline-size: 14px; block-size: 2px; border-radius: 1px; margin-inline-end: 6px; vertical-align: 4px; background: ${chartLineColour}; }
`

// The engaged views line, over Studio's Views chart (stillstats#866), as thick as Studio's own. The
// host is a point at the start of the chart's holder and takes no pointer, so Studio's hover details
// work through it.
const chartLineStyle = `
:host { position: absolute; inset: 0 auto auto 0; inline-size: 0; block-size: 0; pointer-events: none; }
svg { position: absolute; overflow: visible; pointer-events: none; }
path { fill: none; stroke: ${chartLineColour}; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
`

// The day's engaged views in the card Studio opens on its Views chart (stillstats#917), under
// Studio's number: small, so the card grows as little as it can.
const hoverRowStyle = `
:host { display: block; font: 12px/16px Roboto, Arial, sans-serif; white-space: nowrap; }
.row { display: flex; align-items: center; gap: 4px; color: inherit; }
.row svg { height: 12px; width: 12px; flex: none; }
.number { font-weight: 700; }
.words { opacity: 0.7; }
`

// A page's line: the analytics page's above Studio's key metric card, outside it, and the Content
// list's under Studio's page title. The mark, then "Data from Stillstats as of" the day the figures
// run through, with the analytics page's link to the video in the web app, or the state's line.
// Inline, so the sentence's full stop sits against the link.
const lineStyle = `
:host { display: block; }
.line { padding: 0.5em 0; font: inherit; color: inherit; }
.line svg { height: 1em; width: 1em; vertical-align: -0.125em; margin-inline-end: 0.35em; }
.line .answer { display: inline; }
a { color: inherit; text-decoration: underline; }
`

// Under the Content list's page title where Studio pads the title's header by 32px each side
// (stillstats#857): the line starts where the title does. Declared, never read from the page, which
// test/page-boundary.test.ts forbids, and inside the host, since Studio's stylesheet sets every
// div's padding to none.
const insetLineStyle = `${lineStyle}
.line { margin-inline-start: 32px; }
`

const hubLineStyle = `${lineStyle}
:host { font: 14px/20px Roboto, Arial, sans-serif; }
`

// The engaged views pill on a public page, inline directly after YouTube's view count in a tile's
// metadata line, as one more of YouTube's metadata items: no capsule, so no background, border or
// padding, and the S mark the text's size (creator-analytics#627). Font, colour and weight inherit
// through the shadow boundary from YouTube's metadata text, so the pill reads as the date beside it
// in the light and dark themes, and YouTube's stylesheets cannot reach inside. The pill sets no
// pointer events of its own, so a click on it does what a click on YouTube's tile there does. jsdom
// lays nothing out: where it lands in the line, and how it reads in both themes, is #627's hand
// check in Chrome and Firefox. The space before the pill is its separator's (`PillSeparator`),
// not a margin on the host, so the pill on a line of its own starts where the line does. The dot's
// 4px each side is YouTube's usual metadata dot margin, declared and never read from the page,
// which test/page-boundary.test.ts forbids; the hand check tunes it. The host's own rules, and
// any the pill adds, are its `PillLayout`'s.
const publicPillStyle = (layout: PillLayout) => `
:host { ${publicLayouts[layout].host} }
.separator { font: inherit; color: inherit; }
.separator.dot { margin-inline: 4px; }
.pill { display: inline-flex; align-items: baseline; gap: 0.35em; font: inherit; color: inherit;${publicLayouts[layout].pill} }
.pill svg { height: 1em; width: 1em; flex: none; align-self: center; }
`

/**
 * How a public page pill's host sits among YouTube's elements: `inline`, an item of the line it
 * joins; `row`, a block of its own, one more of YouTube's metadata rows, under the row it follows
 * (the watch page's sidebar, whose narrow tiles broke the pill inline after the view count onto two
 * lines, creator-analytics#627's hand check); `under-channel-bar`, inline on a line of its own under
 * the Shorts player's channel bar, with space above it.
 */
export type PillLayout = 'inline' | 'row' | 'under-channel-bar'

/**
 * Each layout's declarations for the host, and any it adds to the pill. A row's pill does not wrap,
 * so "engaged views" stays on one line under YouTube's row however narrow the tile. Under the Shorts
 * player's channel bar the pill touched the avatar and handle row above it, so the pill keeps 8px
 * above it: a declared value, never read from the page, tuned by creator-analytics#627's hand check.
 * The margin is the pill's, not the host's. A `:host` rule loses to any normal declaration of the
 * page's that matches the host element, and YouTube's stylesheet resets that element's margin, so
 * Chrome computed the host's 8px as 0px. Inside the shadow root no page rule reaches the pill. The
 * pill is an inline-flex box in the inline-block host, and an atomic inline's top margin is part of
 * the line box it sits in, so the margin grows the host by 8px above the pill.
 */
const publicLayouts: Record<PillLayout, { host: string; pill: string }> = {
  inline: { host: 'display: inline-block;', pill: '' },
  row: { host: 'display: block;', pill: ' white-space: nowrap;' },
  'under-channel-bar': { host: 'display: inline-block;', pill: ' margin-block-start: 8px;' },
}

/** A link that tells the surface when the creator opens it, with a click or a middle-click. */
export interface OpenedLink extends SurfaceLink {
  opened(): void
}

/** Told which line link the creator opened, with a click or a middle-click. */
export type LineOpened = (click: LineClick) => void

function lineOf(document: Document, view: LineView, lineOpened: LineOpened): HTMLElement {
  if (view.line === 'access-line')
    return element(document, 'div', { className: 'answer', text: view.text })
  const line = element(document, 'div', { className: 'answer' })
  if (view.text) line.append(view.text, ' ')
  line.append(whenOpened(newTabLink(document, view.link), () => lineOpened(view.click)))
  return line
}

/** A line in the small style of the day, such as "Through 7 Oct" or "First 3 days". */
function throughOf(document: Document, text: string): HTMLElement {
  return element(document, 'div', { className: 'through', text })
}

function answerOf(
  document: Document,
  view: Exclude<SurfaceView, { kind: 'nothing' }>,
  lineOpened: LineOpened,
): HTMLElement {
  if (view.kind === 'line') return lineOf(document, view, lineOpened)
  const answer = element(document, 'div', { className: 'answer' })
  if (view.kind === 'not-processed') {
    answer.textContent = surfaceText.notProcessed
    return answer
  }
  if (view.day) answer.append(throughOf(document, surfaceText.through(view.day)))
  return answer
}

const surfaceAttribute = 'data-stillstats-surface'

/** Removes the surface's elements under `root`, including one left beside a row Studio redrew. */
export function removeSurface(root: ParentNode, surface: ExtensionSurface): void {
  for (const host of root.querySelectorAll(`[${surfaceAttribute}="${surface}"]`)) host.remove()
}

/**
 * Removes the surface's elements beside `element`, its siblings, such as a copy left by a Studio
 * redraw of the page title the Content list's line follows, and none inside a sibling.
 */
export function removeSurfaceBeside(element: Element, surface: ExtensionSurface): void {
  const siblings = element.parentElement?.querySelectorAll(
    `:scope > [${surfaceAttribute}="${surface}"]`,
  )
  for (const host of siblings ?? []) host.remove()
}

/** A host carrying the surface's name, whose open shadow root holds `style` and `content`. */
function hostOf(
  document: Document,
  surface: ExtensionSurface,
  style: string,
  ...content: HTMLElement[]
): HTMLElement {
  const host = document.createElement('div')
  host.setAttribute(surfaceAttribute, surface)
  const root = host.attachShadow({ mode: 'open' })
  root.append(element(document, 'style', { text: style }), ...content)
  return host
}

/** A page's line: a host whose open shadow root holds `style`, then the mark and `content`. */
function markedLine(
  document: Document,
  surface: ExtensionSurface,
  style: string,
  ...content: (Node | string)[]
): HTMLElement {
  const line = element(document, 'div', { className: 'line' })
  line.append(markOf(document), ...content)
  return hostOf(document, surface, style, line)
}

/**
 * The comparison row: the video's place, then the days since publish it counts, such as "First 3
 * days", in the small style of the day.
 */
function comparisonRow(document: Document, view: ComparisonView): HTMLElement {
  const row = element(document, 'div', { className: 'comparison' })
  row.append(
    element(document, 'div', { className: 'place', text: view.place }),
    throughOf(document, view.through),
  )
  return row
}

/** The engaged views pill: the extension icon, then `figure` when there is one, then the label. */
function pillOf(document: Document, figure?: string): HTMLElement {
  const pill = element(document, 'span', { className: 'pill' })
  pill.append(markOf(document))
  if (figure !== undefined)
    pill.append(element(document, 'span', { className: 'figure', text: figure }), ' ')
  pill.append(element(document, 'span', { className: 'label', text: surfaceText.label }))
  return pill
}

/** The pill holding `figure` if given, then `answer`. */
function labelledRow(document: Document, answer: HTMLElement, figure?: string): HTMLElement {
  const name = element(document, 'div', { className: 'name' })
  name.append(pillOf(document, figure))
  const row = element(document, 'div', { className: 'row' })
  row.append(name, answer)
  return row
}

/**
 * The extension's element for a surface: a host whose open shadow root holds the engaged views
 * pill, with the figure when the view has one, then the day the figure runs through, "Not processed
 * yet" or the state's line, and under that the `comparison` row when one is given.
 * A line with a link links the web app itself and tells `lineOpened` when the creator opens it.
 * Undefined for a view that shows nothing.
 */
export function renderSurface({
  document,
  surface,
  view,
  comparison,
  lineOpened,
}: {
  document: Document
  surface: ExtensionSurface
  view: SurfaceView
  comparison?: ComparisonView | undefined
  lineOpened: LineOpened
}): HTMLElement | undefined {
  if (view.kind === 'nothing') return undefined
  const answer = answerOf(document, view, lineOpened)
  const figure = view.kind === 'figure' ? view.figure : undefined
  return hostOf(
    document,
    surface,
    rowStyle,
    labelledRow(document, answer, figure),
    ...(comparison ? [comparisonRow(document, comparison)] : []),
  )
}

/**
 * The analytics page's two elements. `figure` goes in Studio's Views tile: "engaged views", seen
 * and heard once, then the mark and the figure or "Not processed yet" under it, then the
 * `periodLabel` when one is given. `line` goes above Studio's key metric card: the mark, then
 * "Data from Stillstats as of" the day the figure runs through, and `link`; or, for a view that
 * shows a state's line in place of the figure, the mark and that line, whose link, if it has one,
 * tells `lineOpened` when the creator opens it, and no figure. Neither for a view that shows
 * nothing. `hub` draws both for Studio's new analytics page.
 */
export function renderVideoAnalytics({
  document,
  surface,
  view,
  periodLabel,
  link,
  lineOpened,
  hub,
}: {
  document: Document
  surface: ExtensionSurface
  view: SurfaceView
  periodLabel?: string | undefined
  link?: OpenedLink | undefined
  lineOpened: LineOpened
  hub: boolean
}): { figure: HTMLElement | undefined; line: HTMLElement | undefined } {
  if (view.kind === 'nothing') return { figure: undefined, line: undefined }
  const styles = hub
    ? { figure: hubFigureStyle, line: hubLineStyle }
    : { figure: figureStyle, line: lineStyle }
  if (view.kind === 'line')
    return {
      figure: undefined,
      line: markedLine(document, surface, styles.line, lineOf(document, view, lineOpened)),
    }
  const opened = link ? [' ', whenOpened(newTabLink(document, link), () => link.opened()), '.'] : []
  const label = element(document, 'div', { className: 'label' })
  if (hub) label.append(element(document, 'span', { className: 'key' }))
  label.append(element(document, 'span', { className: 'words', text: surfaceText.label }))
  const figure = element(document, 'div', { className: 'figure' })
  figure.append(
    markOf(document),
    view.kind === 'figure'
      ? element(document, 'span', { className: 'number', text: view.figure })
      : element(document, 'span', { className: 'not-processed', text: surfaceText.notProcessed }),
  )
  const period = periodLabel
    ? [element(document, 'div', { className: 'period', text: periodLabel })]
    : []
  return {
    figure: hostOf(document, surface, styles.figure, label, figure, ...period),
    line: markedLine(document, surface, styles.line, surfaceText.dataFrom(view.day), ...opened),
  }
}

/** Shows or hides, beside the words "engaged views" of `figure`, the key of the chart's line. */
export function keyChartLine(figure: Element, shown: boolean): void {
  figure.toggleAttribute('data-chart-line', shown)
}

/** Where a chart's scale runs, in the page: from its start, `width` wide, from its top to its 0. */
export interface ChartBox {
  left: number
  top: number
  width: number
  height: number
}

/**
 * Draws the line through `points` over the chart in `holder`, whose scale runs over `box`, as the
 * last child of the holder, and answers its host. The place is worked out from where the host lands,
 * so it does not rest on how Studio lays the holder out.
 */
export function renderChartLine({
  document,
  surface,
  holder,
  box,
  points,
}: {
  document: Document
  surface: ExtensionSurface
  holder: Element
  box: ChartBox
  points: readonly { x: number; y: number }[]
}): HTMLElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', surfaceText.chartLine)
  svg.setAttribute('width', String(box.width))
  svg.setAttribute('height', String(box.height))
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  const steps = points.map(
    ({ x, y }) => `${(x * box.width).toFixed(2)},${((1 - y) * box.height).toFixed(2)}`,
  )
  // A line of one day is a dot: a round cap at each end of no length.
  line.setAttribute('d', `M${steps.join('L')}${steps.length === 1 ? 'h0' : ''}`)
  svg.append(line)
  const host = document.createElement('div')
  host.setAttribute(surfaceAttribute, surface)
  const root = host.attachShadow({ mode: 'open' })
  root.append(element(document, 'style', { text: chartLineStyle }), svg)
  holder.append(host)
  const origin = host.getBoundingClientRect()
  svg.style.left = `${box.left - origin.left}px`
  svg.style.top = `${box.top - origin.top}px`
  return host
}

/** Studio leaves this much room between its hover card and the top of the window. */
const hoverCardTop = 10

/**
 * Puts `figure`, a day's engaged views, under Studio's number in its hover card, whose `body` holds
 * the two, or nothing for a day with none, and answers how to take it out. Studio has placed the
 * card just above the day's dot by then, for the height the body had, `placed`, so an element before
 * the body moves it by what that height is off, up as far as the window has room, and the dot stays
 * in sight. A card at the window's top is beside the dot, whatever its height, and is not moved.
 */
export function renderHoverRow({
  document,
  surface,
  content,
  body,
  placed,
  figure,
}: {
  document: Document
  surface: ExtensionSurface
  content: Element
  body: Element
  placed: DOMRect
  figure: string | undefined
}): { lift: HTMLElement; remove: () => void } {
  const row = element(document, 'div', { className: 'row' })
  const host = hostOf(document, surface, hoverRowStyle, row)
  if (figure !== undefined) {
    row.append(
      markOf(document),
      element(document, 'span', { className: 'number', text: figure }),
      element(document, 'span', { className: 'words', text: surfaceText.label }),
    )
    body.append(host)
  }
  const added = body.getBoundingClientRect().height - placed.height
  const room = Math.max(0, placed.top - hoverCardTop)
  const lift = hostOf(document, surface, '')
  lift.style.marginTop = `${room && -Math.min(added, room)}px`
  content.prepend(lift)
  return {
    lift,
    remove() {
      host.remove()
      lift.remove()
    },
  }
}

/**
 * The extension's line for a page of videos, such as the Content list's under Studio's page title:
 * the mark, then "Data from Stillstats as of" the day the page's figures run through, with no link;
 * or, for a line state such as signed out, the mark and the state's line, whose link, if it has
 * one, tells `lineOpened` when the creator opens it. `inset` starts it where Studio's title starts
 * when the title's header is padded.
 */
export function renderPageLine({
  document,
  surface,
  view,
  inset,
  lineOpened,
}: {
  document: Document
  surface: ExtensionSurface
  view: PageView
  inset: boolean
  lineOpened: LineOpened
}): HTMLElement {
  return markedLine(
    document,
    surface,
    inset ? insetLineStyle : lineStyle,
    view.kind === 'line' ? lineOf(document, view, lineOpened) : surfaceText.dataFrom(view.day),
  )
}

/**
 * The extension's anchor in a table's Views column heading, for a page with figures, which goes in
 * the heading cell directly after the line that holds Studio's word "Views", never inside it: it
 * draws the engaged views pill with no figure, small, under the word and ending where it ends. It
 * holds no link and takes no click, so a click on the pill sorts the table as a click on Studio's
 * heading does.
 */
export function renderViewsHeading({
  document,
  surface,
}: {
  document: Document
  surface: ExtensionSurface
}): HTMLElement {
  const under = element(document, 'span', { className: 'under' })
  under.append(pillOf(document))
  return hostOf(
    document,
    surface,
    headingStyle,
    element(document, 'span', { className: 'anchor' }),
    under,
  )
}

/**
 * The extension's element in one video's cell of a table: the engaged views pill with the figure,
 * or the pill then "Not processed yet", on a line of its own under the cell's own figure. The pill
 * shows the icon and the figure, or the icon alone before "Not processed yet", and "engaged views"
 * is heard and not seen, since the pill in the table's Views heading says it. Undefined for a view
 * that adds no number, since a line shows once per page.
 */
export function renderCellFigure({
  document,
  surface,
  view,
}: {
  document: Document
  surface: ExtensionSurface
  view: SurfaceView
}): HTMLElement | undefined {
  if (!showsAnswer(view)) return undefined
  const cell = element(document, 'div', { className: 'cell' })
  if (view.kind === 'figure') cell.append(pillOf(document, view.figure))
  else
    cell.append(
      pillOf(document),
      element(document, 'span', { className: 'not-processed', text: surfaceText.notProcessed }),
    )
  return hostOf(
    document,
    surface,
    cellStyle,
    element(document, 'span', { className: 'anchor' }),
    cell,
  )
}

/**
 * What sits before the pill on a public page, as YouTube separates the items of the line it joins:
 * `dot`, YouTube's "•" (a search result's metadata line, which draws its dot before each later
 * item); `space`, the one space YouTube's delimiter span holds between the view count and the date
 * in a lockup's metadata line (the channel tabs, the home feed and the watch sidebar), with no dot;
 * `two-spaces`, the two spaces YouTube writes between the view count and the date in the info line
 * under the watch page's title; `none`, where the pill has a line of its own (the Shorts player and
 * the Shorts tab, and the watch sidebar's row of its own).
 */
export type PillSeparator = 'dot' | 'space' | 'two-spaces' | 'none'

/**
 * The separator's text, drawn by the extension, never read from YouTube's markup. The spaces are
 * no-break spaces, since ordinary spaces at the start of the inline-block host collapse away.
 */
const separatorText: Record<Exclude<PillSeparator, 'none'>, string> = {
  dot: '•',
  space: '\u00a0',
  'two-spaces': '\u00a0\u00a0',
}

/**
 * The engaged views pill on a public page: `separator`'s mark, hidden from a screen reader, then
 * the extension icon, the compact figure and "engaged views". The pill is one image to a screen
 * reader, named with the full figure and its day, which is its hover too, so the icon's name and
 * the compact figure are not read on their own. It holds no link and takes no click. The host sits
 * as `layout` says, inline unless given.
 */
export function renderEngagedViewsPill({
  document,
  surface,
  view,
  separator,
  layout = 'inline',
}: {
  document: Document
  surface: ExtensionSurface
  view: PillView
  separator: PillSeparator
  layout?: PillLayout | undefined
}): HTMLElement {
  const pill = pillOf(document, view.figure)
  pill.title = view.name
  pill.setAttribute('role', 'img')
  pill.setAttribute('aria-label', view.name)
  const style = publicPillStyle(layout)
  if (separator === 'none') return hostOf(document, surface, style, pill)
  const mark = element(document, 'span', {
    className: `separator ${separator}`,
    text: separatorText[separator],
  })
  mark.setAttribute('aria-hidden', 'true')
  return hostOf(document, surface, style, mark, pill)
}
