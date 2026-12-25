import { ChevronDownIcon } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import { cn } from '@/lib/utils'

/** The look of the button that opens a picker, a select's, with the accent's border while open. */
export function pickerTriggerClassOf(open: boolean): string {
  return cn(
    'w-full min-w-0 cursor-pointer rounded-field! border border-input [background:transparent] py-[0.6rem] ps-[0.8rem] pe-[2.25rem] text-start font-sans text-base/[1.2] font-normal text-foreground [&:hover]:border-primary',
    open && 'border-primary',
  )
}

/**
 * A field whose control is a button that opens a picker, drawn as `ListSelect` draws a select: its
 * label, the button (`children`, in `pickerTriggerClassOf`'s look and with `triggerId` as its id),
 * and a select's chevron over the button's end. `className` places it in its bar.
 */
export function PickerField({
  label,
  triggerId,
  className,
  ref,
  children,
}: {
  label: string
  triggerId: string
  className: string
  ref?: Ref<HTMLDivElement> | undefined
  children: ReactNode
}) {
  return (
    <div
      ref={ref}
      className={cn('grid gap-[0.35rem] text-[0.875rem] text-muted-foreground', className)}
    >
      <label htmlFor={triggerId} className="cursor-pointer">
        {label}
      </label>
      <span className="relative grid min-w-0">
        {children}
        <ChevronDownIcon
          className="pointer-events-none absolute inset-e-[0.8rem] top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
      </span>
    </div>
  )
}
