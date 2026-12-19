import { useState } from 'react'
import { phoneControlsBarClass } from '../../controls-bar.ts'

/**
 * Where a Popover, a Tooltip or a Dropdown Menu draws (stillstats#384). Its button is either in the
 * page, or in the sticky controls bar, the header or the sidebar.
 *
 * - `page`: the positioner at z-index 0, under the controls bar's 1 (app.css), so a popup never
 *   covers the bar: as its button scrolls under the stuck bar, the popup scrolls under with it. It
 *   keeps the bar's height clear above it as it opens, so one that would open upward into the bar
 *   flips below its button instead.
 * - `top`: the positioner at z-index 2, over the page and the bar, and below the toast's 3.
 *
 * Both are portaled to the body's end, so a 0 there is later in the page than every card. A page
 * element whose own z-index is 1 or more would paint over a `page` popup, so each one inside the
 * page, as a card's info button or a chart's hover card, sits in a stacking context of its own
 * (app.css). The bar and the header's Menu panel are meant to paint over it.
 */
export type PopupLayer = 'page' | 'top'

/**
 * Base UI's own default `collisionPadding` in @base-ui/react 1.9.0, the space a popup keeps from
 * the window's edges.
 */
const edgePadding = 5

type Padding = number | { top: number; right: number; bottom: number; left: number }

/**
 * How far down the window a sticky controls bar reaches now: 0 on a screen without one, or when
 * the bar scrolls away with the page (`.controls-bar-phone`, stillstats#570).
 */
export function controlsBarBottom(): number {
  const bar = document.querySelector(`.controls-bar:not(.${phoneControlsBarClass})`)
  return bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0
}

const layers: Record<PopupLayer, { className: string; padding: () => Padding }> = {
  page: {
    className: 'isolate z-0',
    padding: () => ({
      top: controlsBarBottom() + edgePadding,
      right: edgePadding,
      bottom: edgePadding,
      left: edgePadding,
    }),
  },
  top: { className: 'isolate z-2', padding: () => edgePadding },
}

/**
 * The positioner's class and collision padding for `layer`. The component that calls it renders
 * inside the Portal, which Base UI mounts only while the popup is open, so the bar is measured as
 * the popup opens, not on every render of a closed one. The bar stuck at the window's top reaches
 * least far, so a scroll after the popup opened leaves the padding at least as tall as the bar.
 */
export function usePopupLayer(layer: PopupLayer) {
  const [collisionPadding] = useState(layers[layer].padding)
  return { className: layers[layer].className, collisionPadding }
}
