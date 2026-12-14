import type { CardType, Layout } from '@creator-analytics/api-types'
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

/**
 * "Add card" (stillstats#129): a menu of the catalog's card types in their groups, each the layout
 * holds offered disabled. Edit mode's bar holds one, and the empty grid another (stillstats#132).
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
  return (
    <DropdownMenu>
      <DropdownMenuTrigger ref={triggerRef} className="button">
        {addCardText}
      </DropdownMenuTrigger>
      <DropdownMenuContent layer="page">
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
  )
}
