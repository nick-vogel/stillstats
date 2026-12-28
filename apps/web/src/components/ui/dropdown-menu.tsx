import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { CheckIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { layers, type PopupLayer } from './popup-layer.ts'

// shadcn's Dropdown Menu as the account menu's panel, on the theme's token colours (ADR 0014 rule
// 2). The visual system's `:focus-visible` ring, not a fill, marks the item that holds focus. The
// hover is `[&:hover]:`, not `hover:`, which Tailwind wraps in `@media (hover: hover)`. The radius
// is an arbitrary value because the theme drops Tailwind's radii. The positioner sits in the
// content's `layer`: over the controls bar for the account menu, under it for "Add card" in the
// page (popup-layer.ts), and below the toast (z-index 3) in both, which must show over an open menu
// (Nick, browser walk, 2026-10-11).
function DropdownMenu({ ...props }: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />
}

function DropdownMenuTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />
}

function DropdownMenuContent({
  align = 'start',
  side = 'bottom',
  sideOffset = 4,
  layer,
  className,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<MenuPrimitive.Positioner.Props, 'align' | 'side' | 'sideOffset'> & { layer: PopupLayer }) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        className={cn(layers[layer].className, 'outline-none')}
        collisionPadding={layers[layer].collisionPadding}
        align={align}
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(
            'grid max-w-[calc(100vw-2*var(--gutter))] min-w-56 justify-items-start gap-3 rounded-[1rem] border border-border bg-background px-5 py-4 text-foreground outline-none',
            className,
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
}

function DropdownMenuGroup({ className, ...props }: MenuPrimitive.Group.Props) {
  return (
    <MenuPrimitive.Group
      data-slot="dropdown-menu-group"
      className={cn('grid justify-items-start gap-3', className)}
      {...props}
    />
  )
}

function DropdownMenuLabel({ className, ...props }: MenuPrimitive.GroupLabel.Props) {
  return (
    <MenuPrimitive.GroupLabel
      data-slot="dropdown-menu-label"
      className={cn('text-[0.875rem] text-muted-foreground', className)}
      {...props}
    />
  )
}

const itemIconLayout =
  'inline-flex items-center gap-2 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground'

function DropdownMenuItem({ className, ...props }: MenuPrimitive.Item.Props) {
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      className={cn(
        itemIconLayout,
        'cursor-pointer [&:hover]:underline [&:hover]:decoration-primary',
        className,
      )}
      {...props}
    />
  )
}

function DropdownMenuLinkItem({ className, ...props }: MenuPrimitive.LinkItem.Props) {
  return (
    <MenuPrimitive.LinkItem
      data-slot="dropdown-menu-link-item"
      className={cn(itemIconLayout, className)}
      {...props}
    />
  )
}

function DropdownMenuRadioGroup({ className, ...props }: MenuPrimitive.RadioGroup.Props) {
  return (
    <MenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      className={cn('grid justify-items-start gap-3', className)}
      {...props}
    />
  )
}

function DropdownMenuRadioItem({ className, children, ...props }: MenuPrimitive.RadioItem.Props) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={cn(
        itemIconLayout,
        'cursor-pointer [&:hover]:underline [&:hover]:decoration-primary',
        className,
      )}
      {...props}
    >
      {children}
      {/* Hidden from the item's name by Base UI; the item's `aria-checked` says it is chosen. */}
      <MenuPrimitive.RadioItemIndicator
        data-slot="dropdown-menu-radio-item-indicator"
        className="inline-flex"
      >
        <CheckIcon aria-hidden="true" />
      </MenuPrimitive.RadioItemIndicator>
    </MenuPrimitive.RadioItem>
  )
}

function DropdownMenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn('h-px justify-self-stretch bg-border', className)}
      {...props}
    />
  )
}

export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
}
