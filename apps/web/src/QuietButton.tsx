import type { ReactNode } from 'react'

export function QuietButton({
  onClick,
  disabled = false,
  children,
}: {
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button className="button button-quiet" type="button" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}
