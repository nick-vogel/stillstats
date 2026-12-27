import { type CardType, gridColumns } from '@creator-analytics/api-types'
import { GripHorizontalIcon, XIcon } from 'lucide-react'
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
} from 'react'
import { editCardLabelOf, removeCardLabelOf, widthAfterDragOf } from './layout-edit.ts'
import type { Placed, SummaryGridItem } from './summary-grid.ts'

/**
 * What the grid needs in edit mode (stillstats#129): the handlers of a key on a card and of its
 * remove control, each by the card's index in the layout, the id of the cards' keyboard
 * instructions, the count of the layout's cards, and the card focus goes to: its key, and the number
 * of the request, which the grid takes once (`focusTaken`), so a later redraw steals no focus. A drag
 * (stillstats#130) calls `onMove` once, on release, with the place the card goes to, its own when it
 * was released over no other card; `onResize` each time the width under the pointer changes
 * (`done` false) and once on release (`done` true); and `onResizeCancel` with the width the card
 * started at when the browser takes the drag away.
 */
export interface GridEdit {
  onKey: (index: number, event: KeyboardEvent<HTMLElement>) => void
  onRemove: (index: number) => void
  onMove: (index: number, to: number) => void
  onResize: (index: number, width: number, done: boolean) => void
  onResizeCancel: (index: number, startWidth: number) => void
  instructionsId: string
  count: number
  focus: { key: string | null; request: number }
  focusTaken: RefObject<number>
}

/**
 * The channel summary's grid (stillstats#127): one child per item, in order, each carrying its card
 * type and its width, its row's height, start column and start row as custom properties, which
 * the stylesheet places it by on a wide screen, so a card shorter than its row spans the row
 * (stillstats#254); a phone stacks the children in the same order. React sets the
 * properties through the CSSOM, so the content security policy has nothing to allow. A metric
 * card's child is a `dl` around its `MetricCard`. In edit
 * mode (`edit`, stillstats#129) each card's child is a focusable `div` named by its card name and
 * place and described by the keyboard instructions, holding the card (a metric card's `dl` inside
 * it), then its drag handle and its resize edge (stillstats#130), and then its remove control; a key
 * acts only when the card itself has focus, not a control inside it, such as the charts' mode
 * buttons. The handle and the edge are for the pointer alone, hidden from assistive technology and
 * out of the focus order, as the card is the keyboard's control. The stylesheet sets a section's
 * start 1.5rem below what precedes it, and each child of a row after the first that holds a
 * section's start carries `data-section-row`, so on a wide screen the cards beside that start move
 * down with it (stillstats#256). With `compare` the grid carries `data-compare`, under which
 * the stylesheet gives each comparing card type the **Change** line's place (stillstats#277).
 * With `addChart`, the phone's chart-first order (stillstats#571), its heading is a child of its
 * own before the item it names, an `h2`, or with `held`, the placeholder's, its place alone, hidden
 * from assistive technology. A card that moves there as a press toggles its chart keeps its key,
 * so React moves its node, and React DOM gives focus back to the pressed button after the commit.
 */
export function SummaryGrid({
  items,
  children,
  edit,
  compare = false,
  chartFirst,
  addChart,
}: {
  items: Placed<SummaryGridItem>[]
  /** What the item's child holds. */
  children: (item: Placed<SummaryGridItem>) => ReactNode
  edit?: GridEdit | undefined
  /**
   * Whether the cards hold the **Change** line's place (`changeShownOf`, stillstats#277): off when
   * absent.
   */
  compare?: boolean | undefined
  /** Only the cards before the charts in the phone order take the shorter place. */
  chartFirst?: boolean
  /** "Add a chart" and the key of the item it heads, on a phone in chart-first order. */
  addChart?: { before: string; heading: string; held?: boolean } | undefined
}) {
  const grid = useRef<HTMLDivElement>(null)
  // The rows after the first that hold a section's start, the charts or the numbers table.
  const sectionRows = new Set(
    items
      .filter(({ type, row }) => row > 1 && (type === 'charts' || type === 'numbersTable'))
      .map(({ row }) => row),
  )
  // After every render, as the summary can land after edit mode starts.
  useEffect(() => {
    if (!edit || edit.focus.key === null) return
    if (edit.focus.request <= edit.focusTaken.current) return
    const card = [...(grid.current?.children ?? [])].find(
      (child) => (child as HTMLElement).dataset.editKey === edit.focus.key,
    )
    if (!(card instanceof HTMLElement)) return
    edit.focusTaken.current = edit.focus.request
    card.focus()
  })
  return (
    <div
      className="summary-grid"
      ref={grid}
      data-chart-first={chartFirst ? '' : undefined}
      data-compare={compare ? '' : undefined}
    >
      {items.flatMap((item) => {
        const heading =
          addChart?.before !== item.key
            ? []
            : addChart.held
              ? [<div key="add-chart" className="summary-add-chart" aria-hidden="true" />]
              : [
                  <h2 key="add-chart" className="summary-add-chart">
                    {addChart.heading}
                  </h2>,
                ]
        const style = {
          '--card-width': item.width,
          '--card-rows': item.rowRows,
          '--card-column': item.column,
          '--card-row': item.row,
        } as CSSProperties
        const sectionRow = sectionRows.has(item.row) ? '' : undefined
        if (edit) {
          const index = item.index
          return [
            ...heading,
            // biome-ignore lint/a11y/useSemanticElements: a fieldset groups form controls; this is one card, named by its place, that the keys move.
            <div
              key={item.key}
              className="summary-grid-editing"
              data-card-type={item.type}
              data-section-row={sectionRow}
              data-edit-key={item.key}
              style={style}
              // biome-ignore lint/a11y/noNoninteractiveTabindex: a card in edit mode is a control, moved and resized by its keys.
              tabIndex={0}
              role="group"
              aria-label={editCardLabelOf(item.type, index + 1, edit.count)}
              aria-describedby={edit.instructionsId}
              onKeyDown={(event) => {
                if (event.target === event.currentTarget) edit.onKey(index, event)
              }}
            >
              {item.card ? <dl>{children(item)}</dl> : children(item)}
              <MoveHandle
                index={index}
                indexOfKey={(key) => items.find((each) => each.key === key)?.index}
                grid={grid}
                onMove={edit.onMove}
              />
              <ResizeEdge
                index={index}
                type={item.type}
                width={item.width}
                grid={grid}
                onResize={edit.onResize}
                onResizeCancel={edit.onResizeCancel}
              />
              <button
                type="button"
                className="summary-grid-remove"
                aria-label={removeCardLabelOf(item.type)}
                onClick={() => edit.onRemove(index)}
              >
                <XIcon aria-hidden="true" />
              </button>
            </div>,
          ]
        }
        const Child = item.card ? 'dl' : 'div'
        return [
          ...heading,
          <Child
            key={item.key}
            data-card-type={item.type}
            data-section-row={sectionRow}
            // The short card's "(?)" is placed against its card.
            className={item.type === 'getMoreViews' ? 'relative' : undefined}
            style={style}
          >
            {children(item)}
          </Child>,
        ]
      })}
    </div>
  )
}

/** Whether a press starts a drag: the primary button, or a single touch or pen contact. */
function startsDrag(event: PointerEvent<HTMLElement>): boolean {
  return event.isPrimary && event.button === 0
}

/** The card the pointer is over in `grid`, or null over a gap or outside the grid. */
function cardUnder(grid: HTMLElement | null, x: number, y: number): HTMLElement | null {
  const card = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-edit-key]') ?? null
  return card && grid?.contains(card) ? card : null
}

/**
 * A card's drag handle (stillstats#130), at the middle of its top edge. A drag on it holds the
 * pointer, marks the card dragged and the card under the pointer the drop target, and moves nothing
 * until the release: then the card goes to the place of the card under the pointer, or stays, over
 * none. A drag the browser takes away moves nothing.
 */
function MoveHandle({
  index,
  indexOfKey,
  grid,
  onMove,
}: {
  index: number
  indexOfKey: (key: string) => number | undefined
  grid: RefObject<HTMLDivElement | null>
  onMove: (index: number, to: number) => void
}) {
  const drag = useRef<{ pointerId: number; card: HTMLElement; target: HTMLElement | null } | null>(
    null,
  )
  const end = () => {
    const last = drag.current
    drag.current = null
    if (!last) return
    delete last.card.dataset.dragging
    if (last.target) delete last.target.dataset.dropTarget
  }
  return (
    <div
      className="summary-grid-handle"
      data-edit-drag="move"
      aria-hidden="true"
      onPointerDown={(event) => {
        const card = event.currentTarget.closest<HTMLElement>('[data-edit-key]')
        if (!startsDrag(event) || !card) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { pointerId: event.pointerId, card, target: null }
        card.dataset.dragging = ''
      }}
      onPointerMove={(event) => {
        const held = drag.current
        if (!held || event.pointerId !== held.pointerId) return
        const over = cardUnder(grid.current, event.clientX, event.clientY)
        const target = over === held.card ? null : over
        if (target === held.target) return
        if (held.target) delete held.target.dataset.dropTarget
        if (target) target.dataset.dropTarget = ''
        held.target = target
      }}
      onPointerUp={(event) => {
        const held = drag.current
        if (!held || event.pointerId !== held.pointerId) return
        end()
        const over = cardUnder(grid.current, event.clientX, event.clientY)
        const key = over?.dataset.editKey
        onMove(index, (key === undefined ? undefined : indexOfKey(key)) ?? index)
      }}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <GripHorizontalIcon aria-hidden="true" />
    </div>
  )
}

/**
 * A card's resize edge (stillstats#130), along its inline end. A drag on it holds the pointer and
 * sets the card's width live, in whole columns of the grid it is on, between its type's minimum and
 * the full row; the release keeps the width, and a drag the browser takes away puts the width it
 * started at back.
 */
function ResizeEdge({
  index,
  type,
  width,
  grid,
  onResize,
  onResizeCancel,
}: {
  index: number
  type: CardType
  width: number
  grid: RefObject<HTMLDivElement | null>
  onResize: (index: number, width: number, done: boolean) => void
  onResizeCancel: (index: number, startWidth: number) => void
}) {
  const drag = useRef<{
    pointerId: number
    startX: number
    startWidth: number
    pitch: number
    width: number
  } | null>(null)
  return (
    <div
      className="summary-grid-edge"
      data-edit-drag="resize"
      aria-hidden="true"
      onPointerDown={(event) => {
        if (!startsDrag(event) || !grid.current) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        const gap = Number.parseFloat(getComputedStyle(grid.current).columnGap) || 0
        drag.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: width,
          // One column and one gap: the grid's width is 12 columns and 11 gaps.
          pitch: (grid.current.getBoundingClientRect().width + gap) / gridColumns,
          width,
        }
      }}
      onPointerMove={(event) => {
        const held = drag.current
        if (!held || event.pointerId !== held.pointerId) return
        const next = widthAfterDragOf(
          held.startWidth,
          event.clientX - held.startX,
          held.pitch,
          type,
        )
        if (next === held.width) return
        held.width = next
        onResize(index, next, false)
      }}
      onPointerUp={(event) => {
        const held = drag.current
        if (!held || event.pointerId !== held.pointerId) return
        drag.current = null
        onResize(index, held.width, true)
      }}
      onPointerCancel={() => {
        const held = drag.current
        drag.current = null
        if (held) onResizeCancel(index, held.startWidth)
      }}
      onLostPointerCapture={() => {
        const held = drag.current
        drag.current = null
        if (held) onResizeCancel(index, held.startWidth)
      }}
    />
  )
}
