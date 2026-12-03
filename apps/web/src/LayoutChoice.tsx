import type { BuiltInLayoutKey, CardType, Layout } from '@creator-analytics/api-types'
import { useEffect, useId, useRef, useState } from 'react'
import { AddCardMenu } from './AddCardMenu.tsx'
import {
  chooseDefaultLayoutText,
  chooseLayoutText,
  startBlankText,
  startChoices,
} from './layout-choice.ts'

/**
 * "Choose a layout" (stillstats#132): a section named by its heading, then one button per built-in
 * layout, Everything then Revenue only, Revenue only described by the layout dialog's line, then
 * "Start blank" when `blankOffered`. A press on a layout calls `onChoose` with its key, and applies
 * it with no confirmation; "Start blank" calls `onStartBlank`. With `autoFocus` focus goes to the
 * first button as it shows.
 */
export function LayoutChoice({
  blankOffered,
  onChoose,
  onStartBlank,
  autoFocus = false,
}: {
  blankOffered: boolean
  onChoose: (key: BuiltInLayoutKey) => void
  onStartBlank: () => void
  autoFocus?: boolean
}) {
  const id = useId()
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (autoFocus) first.current?.focus()
  }, [autoFocus])
  return (
    <section className="layout-start" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{chooseLayoutText}</h2>
      <ul className="layout-choices">
        {startChoices.map((choice, index) => {
          const descriptionId = `${id}-${choice.key}`
          return (
            <li key={choice.key}>
              <button
                type="button"
                className="layout-choice"
                ref={index === 0 ? first : undefined}
                aria-describedby={choice.description ? descriptionId : undefined}
                onClick={() => onChoose(choice.key)}
              >
                {choice.name}
              </button>
              {choice.description && (
                <p id={descriptionId} className="layout-choice-description">
                  {choice.description}
                </p>
              )}
            </li>
          )
        })}
        {blankOffered && (
          <li>
            <button type="button" className="layout-choice" onClick={onStartBlank}>
              {startBlankText}
            </button>
          </li>
        )}
      </ul>
    </section>
  )
}

/**
 * The channel summary's place when the layout on view holds no cards (stillstats#132), in edit mode
 * or not: "Add card", when edit mode is offered (`addOffered`), and "Choose default layout". A press
 * on "Choose default layout" shows "Choose a layout" in their place, focus on Everything, whose
 * pick applies with no confirmation; it offers "Start blank" only outside edit mode, where the grid
 * is not already the blank draft, and only where "Add card" shows. It has no way back: the creator
 * picks, or leaves the screen.
 */
export function EmptyGrid({
  layout,
  addOffered,
  editing,
  onAdd,
  onChoose,
  onStartBlank,
}: {
  layout: Readonly<Layout>
  addOffered: boolean
  editing: boolean
  onAdd: (type: CardType) => void
  onChoose: (key: BuiltInLayoutKey) => void
  onStartBlank: () => void
}) {
  const [choosing, setChoosing] = useState(false)
  return (
    <div className="empty-grid">
      {choosing ? (
        <LayoutChoice
          blankOffered={addOffered && !editing}
          onChoose={onChoose}
          onStartBlank={onStartBlank}
          autoFocus
        />
      ) : (
        <div className="empty-grid-actions">
          {addOffered && <AddCardMenu layout={layout} onAdd={onAdd} />}
          <button type="button" className="button" onClick={() => setChoosing(true)}>
            {chooseDefaultLayoutText}
          </button>
        </div>
      )}
    </div>
  )
}
