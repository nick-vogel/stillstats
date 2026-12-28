import { Toast as ToastPrimitive } from '@base-ui/react/toast'
import { CheckIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

// shadcn's Toast as the app's one toast, on the theme's token colours (ADR 0014 rule 2). The
// viewport's classes centre it in the window; beside the sidebar's column, app.css centres it in
// the screen to the sidebar's right instead (creator-analytics#508). It sits at z-index 3: above
// the controls bar (1 in app.css) and the popups (2 in popup-layer.ts) (Nick, browser walk,
// 2026-10-11). The bottom space keeps it clear of a phone's home bar. The radii are important
// because the visual system's `:focus-visible` rule sits outside Tailwind's layers and would
// otherwise round the focused toast, or its ×, to 0.25rem. The backgrounds are the shorthand: the
// minifier writes `background-color: transparent` as the colour literal #0000, which the rule 3
// test refuses. The hover is `[&:hover]:`, not `hover:`, which Tailwind wraps in `@media (hover:
// hover)`. The portal sits on the document's body, outside `.app`, so the description sets its own
// margin.
function ToastViewport({ className, ...props }: ToastPrimitive.Viewport.Props) {
  return (
    <ToastPrimitive.Viewport
      data-slot="toast-viewport"
      className={cn(
        'fixed inset-x-(--gutter) bottom-[max(1rem,env(safe-area-inset-bottom))] z-3 mx-auto w-fit',
        className,
      )}
      {...props}
    />
  )
}

function Toast({ className, ...props }: ToastPrimitive.Root.Props) {
  return (
    <ToastPrimitive.Root
      data-slot="toast"
      className={cn(
        'rounded-field! border border-primary py-2 pr-2 pl-4 text-foreground [background:linear-gradient(var(--bg-glow),var(--bg-glow)),var(--bg)]',
        className,
      )}
      {...props}
    />
  )
}

function ToastContent({ className, ...props }: ToastPrimitive.Content.Props) {
  return (
    <ToastPrimitive.Content
      data-slot="toast-content"
      className={cn('flex items-center gap-2', className)}
      {...props}
    />
  )
}

function ToastDescription({ className, ...props }: ToastPrimitive.Description.Props) {
  return (
    <ToastPrimitive.Description
      data-slot="toast-description"
      className={cn('m-0', className)}
      {...props}
    />
  )
}

/** The toast's ×: a round 2rem target in the toast's ink. */
function ToastClose({ className, children, ...props }: ToastPrimitive.Close.Props) {
  return (
    <ToastPrimitive.Close
      data-slot="toast-close"
      className={cn(
        'grid size-8 flex-none cursor-pointer place-items-center rounded-full! border-0 p-0 text-inherit [background:0_0] [&:hover]:[background:var(--bg-glow)]',
        className,
      )}
      {...props}
    >
      {children ?? <XIcon className="size-4" aria-hidden="true" />}
    </ToastPrimitive.Close>
  )
}

/** A success's check mark, in the accent, before its message. Any other toast has none. */
function ToastIcon({ type }: { type: string | undefined }) {
  if (type !== 'success') return null
  return (
    <CheckIcon
      data-slot="toast-icon"
      className="size-[1em] flex-none text-primary"
      strokeWidth={2.5}
      aria-hidden="true"
    />
  )
}

/**
 * Each toast the manager holds, its description a status a screen reader reads. The close button
 * stays on the accessibility tree, where Base UI hides it until the stack expands: only one toast
 * ever shows, so there is no stack.
 */
function ToastList({ closeLabel }: { closeLabel: string }) {
  const { toasts } = ToastPrimitive.useToastManager()

  return toasts.map((toastItem) => (
    <Toast key={toastItem.id} toast={toastItem}>
      <ToastContent>
        <ToastIcon type={toastItem.type} />
        <ToastDescription role="status" />
        <ToastClose aria-label={closeLabel} aria-hidden={false} />
      </ToastContent>
    </Toast>
  ))
}

/** The provider, and the viewport its toasts show in, with `children` able to add them. */
function Toaster({
  children,
  closeLabel,
  ...props
}: ToastPrimitive.Provider.Props & { closeLabel: string }) {
  return (
    <ToastPrimitive.Provider {...props}>
      {children}
      <ToastPrimitive.Portal>
        <ToastViewport>
          <ToastList closeLabel={closeLabel} />
        </ToastViewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  )
}

const useToastManager = ToastPrimitive.useToastManager

export { Toaster, useToastManager }
