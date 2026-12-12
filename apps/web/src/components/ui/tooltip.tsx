import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip'
import { cn } from '@/lib/utils'
import { type PopupLayer, usePopupLayer } from './popup-layer.ts'

// shadcn's Tooltip, restyled as the collapsed sidebar's names: a bordered box on the page's
// background in the body's ink, at the support item's 0.875rem, on the theme's token colours (ADR
// 0014 rule 2), with shadcn's inverted fill, radius, kbd, slide, fade, zoom and motion classes gone,
// and its arrow, whose fill was shadcn's ink, dropped. The positioner sits in the content's
// `layer`: under the controls bar for a tooltip on the page, over it for one on the sidebar
// (popup-layer.ts). Base UI opens it on a hover and on a focus of its trigger, and not on a touch
// device.
function TooltipProvider({ delay = 0, ...props }: TooltipPrimitive.Provider.Props) {
  return <TooltipPrimitive.Provider data-slot="tooltip-provider" delay={delay} {...props} />
}

function Tooltip({ ...props }: TooltipPrimitive.Root.Props) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />
}

function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

function TooltipContent({
  className,
  side = 'top',
  sideOffset = 4,
  align = 'center',
  alignOffset = 0,
  layer,
  children,
  ...props
}: TooltipPrimitive.Popup.Props &
  Pick<TooltipPrimitive.Positioner.Props, 'align' | 'alignOffset' | 'side' | 'sideOffset'> & {
    layer: PopupLayer
  }) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPositioner
        layer={layer}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          className={cn(
            'w-fit max-w-xs rounded-[0.5rem] border border-border bg-background px-2 py-1 text-[0.875rem] text-foreground',
            className,
          )}
          {...props}
        >
          {children}
        </TooltipPrimitive.Popup>
      </TooltipPositioner>
    </TooltipPrimitive.Portal>
  )
}

function TooltipPositioner({
  layer,
  ...props
}: Omit<TooltipPrimitive.Positioner.Props, 'className' | 'collisionPadding'> & {
  layer: PopupLayer
}) {
  const { className, collisionPadding } = usePopupLayer(layer)
  return (
    <TooltipPrimitive.Positioner
      className={className}
      collisionPadding={collisionPadding}
      {...props}
    />
  )
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger }
