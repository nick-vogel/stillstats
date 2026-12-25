import type { CardType, Layout } from '@creator-analytics/api-types'
import { type RefObject, useEffect, useRef } from 'react'
import { AddCardMenu } from './AddCardMenu.tsx'
import {
  editBarLabel,
  editDoneText,
  editInstructions,
  editScreenNames,
  saveAsNewLayoutText,
  saveLayoutText,
} from './layout-edit.ts'
import { Switch } from './Switch.tsx'

/**
 * Edit mode's bar above the channel summary's grid (stillstats#129), a region named for it:
 * "Add card" (`AddCardMenu`), a menu of the catalog's card types in their groups, each held one
 * offered disabled; the Audience and Retention switches; "Save layout", only while the current layout came from a
 * saved layout the creator still holds, and "Save as new layout" (stillstats#131); and "Done". It holds the cards' keyboard instructions, which
 * each card is described by, and the live region that says each edit, in a new node each time, so a
 * press that changes nothing at either end is said again (stillstats#189). Focus goes to "Add card"
 * when the request to focus (`focus`) names no card, as after the last card's removal.
 */
export function EditLayoutBar({
  layout,
  announcement,
  instructionsId,
  focus,
  focusTaken,
  onAdd,
  onScreen,
  onSaveLayout,
  saving,
  onSaveAsNew,
  onDone,
}: {
  layout: Readonly<Layout>
  /** What the live region says: the last edit's sentence. */
  announcement: string
  instructionsId: string
  focus: { key: string | null; request: number }
  focusTaken: RefObject<number>
  onAdd: (type: CardType) => void
  onScreen: (screen: 'audience' | 'retention', on: boolean) => void
  /** Updates the saved layout the current layout came from; null when there is none to update. */
  onSaveLayout: (() => void) | null
  /**
   * Whether a save of the draft is on its way, which disables "Save layout", "Save as new layout"
   * and "Done"; focus goes back to the one of "Save layout" and "Done" pressed when it ends with
   * edit mode still on view.
   */
  saving: boolean
  /** Asks a name and saves the draft as a new saved layout; given the button, focus's way back. */
  onSaveAsNew: (button: HTMLButtonElement) => void
  onDone: () => void
}) {
  const addCard = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (focus.key !== null || focus.request <= focusTaken.current) return
    focusTaken.current = focus.request
    addCard.current?.focus()
  })
  // The button pressed for the last save. A focused button disabled for its save loses focus to
  // the body, and a failed save leaves edit mode on view, so focus goes back to that button once
  // it is enabled again, unless the creator moved it meanwhile. A save that lands ends edit mode.
  const pressed = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (saving) return
    const button = pressed.current
    pressed.current = null
    const lost = document.activeElement === null || document.activeElement === document.body
    if (button?.isConnected && lost) button.focus()
  }, [saving])
  return (
    <section className="edit-layout-bar" aria-label={editBarLabel}>
      <AddCardMenu layout={layout} onAdd={onAdd} triggerRef={addCard} />
      <Switch
        label={editScreenNames.audience}
        checked={layout.audience}
        onChange={(on) => onScreen('audience', on)}
      />
      <Switch
        label={editScreenNames.retention}
        checked={layout.retention}
        onChange={(on) => onScreen('retention', on)}
      />
      {onSaveLayout && (
        <button
          type="button"
          className="button"
          disabled={saving}
          onClick={(event) => {
            pressed.current = event.currentTarget
            onSaveLayout()
          }}
        >
          {saveLayoutText}
        </button>
      )}
      <button
        type="button"
        className="button"
        disabled={saving}
        onClick={(event) => onSaveAsNew(event.currentTarget)}
      >
        {saveAsNewLayoutText}
      </button>
      <button
        type="button"
        className="button"
        disabled={saving}
        onClick={(event) => {
          pressed.current = event.currentTarget
          onDone()
        }}
      >
        {editDoneText}
      </button>
      <p id={instructionsId} className="visually-hidden">
        {editInstructions}
      </p>
      <p className="visually-hidden" aria-live="polite">
        <span key={focus.request}>{announcement}</span>
      </p>
    </section>
  )
}
