import { Popover as PopoverPrimitive } from '@base-ui/react/popover'
import { cn } from '@/lib/utils'
import { layers, type PopupLayer } from './popup-layer.ts'

// shadcn's Popover as the account menu's panel (dropdown-menu.tsx), on the theme's token colours
// (ADR 0014 rule 2). The radius is an arbitrary value because the theme drops Tailwind's radii. The
// positioner sits in the content's `layer`: under the controls bar for a Popover opened from the
// page, over it for one opened from the bar (popup-layer.ts).
function Popover({ ...props }: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

function PopoverContent({
  collisionAvoidance,
  layer,
  className,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<PopoverPrimitive.Positioner.Props, 'collisionAvoidance'> & { layer: PopupLayer }) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        className={cn(layers[layer].className, 'outline-none')}
        collisionPadding={layers[layer].collisionPadding}
        align="start"
        sideOffset={4}
        collisionAvoidance={collisionAvoidance}
      >
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={cn(
            'max-w-[calc(100vw-2*var(--gutter))] rounded-[1rem] border border-border bg-background px-5 py-4 text-foreground outline-none',
            className,
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
}

export { Popover, PopoverContent, PopoverTrigger }
