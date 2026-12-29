import { InfoIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getMoreViewsHelp } from './studio-links.ts'

/**
 * The info button beside "Get more views" (stillstats#531): a hover or keyboard focus opens what the
 * link does, which is also its accessible name, so a screen reader reads it on focus. A press leaves
 * the tooltip open. It opens with no delay in the header's Menu too, which no `TooltipProvider` is
 * over. It lies over its row or card, `className` its place after the text, so the link keeps the
 * full width of either. Base UI opens no tooltip on a touch, so a touch screen shows no info button.
 * Its utilities are important because `.card-info`, the info button's look, sits in no layer. The
 * tooltip is at most as wide as the window leaves it, so its text wraps inside the narrowest one.
 */
export function UploadLinkHelp({
  layer,
  className,
}: Pick<ComponentProps<typeof TooltipContent>, 'layer' | 'className'>) {
  return (
    <Tooltip>
      <TooltipTrigger
        delay={0}
        closeOnClick={false}
        aria-label={getMoreViewsHelp}
        className={`card-info absolute! inset-y-0 my-auto! pointer-coarse:hidden! ${className}`}
      >
        <InfoIcon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent layer={layer} className="max-w-[min(20rem,var(--available-width))]">
        {getMoreViewsHelp}
      </TooltipContent>
    </Tooltip>
  )
}
