import type { ComponentProps } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getMoreViewsHelp } from './studio-links.ts'

/**
 * The "(?)" beside "Get more views" (stillstats#531): a hover or keyboard focus opens what the link
 * does, which is also its accessible name, so a screen reader reads it on focus. A press leaves the
 * tooltip open. It opens with no delay in the header's Menu too, which no `TooltipProvider` is over.
 * It lies over its row or card, `className` its place after the text, so the link keeps the full
 * width of either. Base UI opens no tooltip on a touch, so a touch screen shows no "(?)". Its
 * utilities are important because `.card-info`, the info button's look, sits in no layer.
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
        className={`card-info absolute! inset-y-0 my-auto! [font:inherit] pointer-coarse:hidden! ${className}`}
      >
        (?)
      </TooltipTrigger>
      <TooltipContent layer={layer}>{getMoreViewsHelp}</TooltipContent>
    </Tooltip>
  )
}
