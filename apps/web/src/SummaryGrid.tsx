import type { CardType } from '@creator-analytics/api-types'
import { XIcon } from 'lucide-react'
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
} from 'react'
import { cardNameOf, editCardLabelOf, removeCardLabelOf } from './layout-edit.ts'
import type { Placed, SummaryGridItem } from './summary-grid.ts'

/**
 * What the grid needs in edit mode (stillstats#129): the handlers of a key on a card and of its
 * remove control, each by the card's index in the layout, the id of the cards' keyboard
 * instructions, the count of the layout's cards, and the card focus goes to: its key, and the number
 * of the request, which the grid takes once (`focusTaken`), so a later redraw steals no focus.
 */
export interface GridEdit {
  onKey: (index: number, event: KeyboardEvent<HTMLElement>) => void
  onRemove: (index: number) => void
  instructionsId: string
  count: number
  focus: { key: string | null; request: number }
  focusTaken: RefObject<number>
}

/**
 * The channel summary's grid (stillstats#127): one child per item, in order, each carrying its card
 * type and its width, height, start column and start row as custom properties, which the stylesheet
 * places it by on a wide screen; a phone stacks the children in the same order. React sets the
 * properties through the CSSOM, so the content security policy has nothing to allow. A metric
 * card's child is a `dl` around its `MetricCard`; the notes' child carries no card type. In edit
 * mode (`edit`, stillstats#129) each card's child is a focusable `div` named by its card name and
 * place and described by the keyboard instructions, holding the card (a metric card's `dl` inside
 * it) and then its remove control; a key acts only when the card itself has focus, not a control
 * inside it, such as the charts' mode buttons. A metric card with no built card draws its name.
 */
export function SummaryGrid({
  items,
  children,
  edit,
}: {
  items: Placed<SummaryGridItem>[]
  /** What the item's child holds. */
  children: (item: Placed<SummaryGridItem>) => ReactNode
  edit?: GridEdit | undefined
}) {
  const grid = useRef<HTMLDivElement>(null)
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
    <div className="summary-grid" ref={grid}>
      {items.map((item) => {
        const style = {
          '--card-width': item.width,
          '--card-rows': item.rows,
          '--card-column': item.column,
          '--card-row': item.row,
        } as CSSProperties
        if (item.type === 'notes') {
          return (
            <div key={item.key} className="summary-grid-notes" style={style}>
              {children(item)}
            </div>
          )
        }
        if (edit && item.index !== undefined) {
          const index = item.index
          return (
            // biome-ignore lint/a11y/useSemanticElements: a fieldset groups form controls; this is one card, named by its place, that the keys move.
            <div
              key={item.key}
              className="summary-grid-editing"
              data-card-type={item.type}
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
              {item.card ? (
                <dl>{children(item)}</dl>
              ) : (
                (children(item) ?? <NamedCard type={item.type} />)
              )}
              <button
                type="button"
                className="summary-grid-remove"
                aria-label={removeCardLabelOf(item.type)}
                onClick={() => edit.onRemove(index)}
              >
                <XIcon aria-hidden="true" />
              </button>
            </div>
          )
        }
        const Child = item.card ? 'dl' : 'div'
        return (
          <Child key={item.key} data-card-type={item.type} style={style}>
            {children(item)}
          </Child>
        )
      })}
    </div>
  )
}

/** A metric card the summary has no card for, in edit mode: an empty card holding its name. */
function NamedCard({ type }: { type: CardType }) {
  return <div className="card summary-grid-named">{cardNameOf(type)}</div>
}
