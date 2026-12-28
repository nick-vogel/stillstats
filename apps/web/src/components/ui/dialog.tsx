import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { cn } from '@/lib/utils'

// shadcn's Dialog as the layout dialog's box (stillstats#128), on the theme's token colours (ADR
// 0014 rule 2). The radius is an arbitrary value because the theme drops Tailwind's radii. The
// backdrop is the page's own background at 80% opacity, so it dims the page in either theme with no
// colour of its own. The backdrop and the popup sit at z-index 2: above the sidebar's column and
// the controls bar (1 in app.css) and below the toast (3), so a failed save's notice shows over an
// open dialog. `DialogSheet` shares the modal backdrop for a bottom sheet on phones
// (stillstats#498).
function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogBackdrop() {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className="fixed inset-0 isolate z-2 bg-background opacity-80"
    />
  )
}

function DialogContent({ className, ...props }: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Portal data-slot="dialog-portal">
      <DialogBackdrop />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          'fixed top-1/2 left-1/2 z-2 grid max-h-[calc(100dvh-2*var(--gutter))] w-[28rem] max-w-[calc(100vw-2*var(--gutter))] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-[1rem] border border-border bg-background px-5 py-4 text-foreground outline-none',
          className,
        )}
        {...props}
      />
    </DialogPrimitive.Portal>
  )
}

function DialogSheet({ className, ...props }: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Portal data-slot="dialog-portal">
      <DialogBackdrop />
      <DialogPrimitive.Popup
        data-slot="dialog-sheet"
        aria-modal="true"
        className={cn(
          'fixed inset-x-0 bottom-0 z-2 flex max-h-[85dvh] w-full flex-col rounded-t-[1.25rem] border-t border-border bg-background text-foreground outline-none',
          className,
        )}
        {...props}
      />
    </DialogPrimitive.Portal>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn('text-[1.5rem]', className)}
      {...props}
    />
  )
}

export { Dialog, DialogClose, DialogContent, DialogSheet, DialogTitle, DialogTrigger }
