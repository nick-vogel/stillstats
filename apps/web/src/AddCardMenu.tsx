import { type CardType, hiddenCardTypesOf, type Layout } from '@creator-analytics/api-types'
import type { RefObject } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { addCardGroupsOf, addCardText } from './layout-edit.ts'
import { usePreferences } from './preferences.ts'

// Every card type a release flag hides, as with every flag off, for a context that names none.
const hiddenAtFlagDefaults = hiddenCardTypesOf(() => false)

/**
 * "Add card" (stillstats#129): a menu of the catalog's card types in their groups, each the layout
 * holds offered disabled, and none a release flag hides (stillstats#634). Edit mode's bar holds
 * one, and the empty grid another (stillstats#132).
 */
export function AddCardMenu({
  layout,
  onAdd,
  triggerRef,
}: {
  layout: Readonly<Layout>
  onAdd: (type: CardType) => void
  /** The trigger, for a caller that moves focus to it. */
  triggerRef?: RefObject<HTMLButtonElement | null>
}) {
  const { hiddenCards = hiddenAtFlagDefaults } = usePreferences()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger ref={triggerRef} className="button">
        {addCardText}
      </DropdownMenuTrigger>
      <DropdownMenuContent layer="page">
        {addCardGroupsOf(layout, hiddenCards).map(({ group, label, cards }) => (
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
  )
}
