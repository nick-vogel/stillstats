import type { ReactNode, Ref } from 'react'

export function QuietButton({
  onClick,
  disabled = false,
  ref,
  children,
}: {
  onClick: () => void
  disabled?: boolean
  ref?: Ref<HTMLButtonElement>
  children: ReactNode
}) {
  return (
    <button
      className="button button-quiet"
      type="button"
      ref={ref}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
