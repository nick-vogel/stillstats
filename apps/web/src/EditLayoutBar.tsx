import type { CardType, Layout } from '@creator-analytics/api-types'
import { type RefObject, useEffect, useRef } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  addCardGroupsOf,
  addCardText,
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
 * "Add card", a menu of the catalog's card types in their groups, each held one offered disabled;
 * the Audience and Retention switches; "Save layout", only while the current layout came from a
 * saved layout the creator still holds, and "Save as new layout" (stillstats#131); and "Done". It holds the cards' keyboard instructions, which
 * each card is described by, and the live region that says each edit. Focus goes to "Add card"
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
  /** Whether "Save layout"'s write is on its way, which disables the button. */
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
  return (
    <section className="edit-layout-bar" aria-label={editBarLabel}>
      <DropdownMenu>
        <DropdownMenuTrigger ref={addCard} className="button">
          {addCardText}
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {addCardGroupsOf(layout).map(({ group, label, cards }) => (
            <DropdownMenuGroup key={group}>
              <DropdownMenuLabel>{label}</DropdownMenuLabel>
              {cards.map(({ type, name, held }) => (
                <DropdownMenuItem key={type} disabled={held} onClick={() => onAdd(type)}>
                  {name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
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
        <button type="button" className="button" disabled={saving} onClick={onSaveLayout}>
          {saveLayoutText}
        </button>
      )}
      <button
        type="button"
        className="button"
        onClick={(event) => onSaveAsNew(event.currentTarget)}
      >
        {saveAsNewLayoutText}
      </button>
      <button type="button" className="button" onClick={onDone}>
        {editDoneText}
      </button>
      <p id={instructionsId} className="visually-hidden">
        {editInstructions}
      </p>
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </section>
  )
}
