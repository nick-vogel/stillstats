import { Popover as PopoverPrimitive } from '@base-ui/react/popover'
import { cn } from '@/lib/utils'
import { type PopupLayer, usePopupLayer } from './popup-layer.ts'

// shadcn's Popover, restyled as the account menu's panel (dropdown-menu.tsx): a bordered box on the
// page's background, on the theme's token colours (ADR 0014 rule 2), no wider than the screen
// between its gutters, with shadcn's popover colours, shadow, ring, fixed width, text size and
// motion classes gone. The radius is an arbitrary value because the theme drops Tailwind's radii.
// Only the parts the app uses are kept: the header, title and description were shadcn's own type
// scale, and a later use copies them again. The CLI's `cn` import named an npm package,
// not the app's utility, and its dependency was reverted. The positioner sits in the content's
// `layer`, not shadcn's z-index 50: under the controls bar for a Popover opened from the page, over
// it for one opened from the bar (popup-layer.ts). The content passes the positioner's `anchor` and
// `collisionAvoidance` through, so the Popover sits against the control that opened it and its user
// chooses where it goes without room, and the popup's `initialFocus` and `finalFocus`.
function Popover({ ...props }: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

function PopoverContent({
  align = 'start',
  alignOffset = 0,
  side = 'bottom',
  sideOffset = 4,
  anchor,
  collisionAvoidance,
  layer,
  className,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    'align' | 'alignOffset' | 'side' | 'sideOffset' | 'anchor' | 'collisionAvoidance'
  > & { layer: PopupLayer }) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPositioner
        layer={layer}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        anchor={anchor}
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
      </PopoverPositioner>
    </PopoverPrimitive.Portal>
  )
}

function PopoverPositioner({
  layer,
  ...props
}: Omit<PopoverPrimitive.Positioner.Props, 'className' | 'collisionPadding'> & {
  layer: PopupLayer
}) {
  const { className, collisionPadding } = usePopupLayer(layer)
  return (
    <PopoverPrimitive.Positioner
      className={cn(className, 'outline-none')}
      collisionPadding={collisionPadding}
      {...props}
    />
  )
}

export { Popover, PopoverContent, PopoverTrigger }
