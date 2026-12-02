import { type Ref, useId } from 'react'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'

export interface Option<T extends string> {
  value: T
  label: string
}

/**
 * The web app's one select: a label over the copied Native Select, whose lucide chevron has room
 * of its own, so every select looks the same in the visual system. Inline sets the label beside the
 * select, as the header does, rather than above it, as a form field does. `className` places the
 * label in its screen's layout. The label both holds the select and names it with `htmlFor`, so
 * the name holds and lint sees the control a component renders. `ref` reaches the select. With
 * `hint`, a line under the label that the select is described by, kept outside the label so the
 * name stays the label's, as `Switch` keeps its hint.
 */
export function ListSelect<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
  inline = false,
  className,
  ref,
}: {
  label: string
  /** A line under the label that says more, which the select is described by. */
  hint?: string
  value: T
  options: Option<T>[]
  onChange: (value: T) => void
  inline?: boolean
  className?: string
  ref?: Ref<HTMLSelectElement> | undefined
}) {
  const id = useId()
  const hintId = useId()
  const control = (
    <label
      htmlFor={id}
      className={cn(
        inline ? 'flex items-center gap-[0.5rem]' : 'grid gap-[0.35rem]',
        'text-[0.875rem] text-muted-foreground',
        // With a hint, the class places the select and its hint together.
        hint === undefined && className,
      )}
    >
      {label}
      <NativeSelect
        id={id}
        ref={ref}
        className={inline ? 'w-auto font-medium' : undefined}
        aria-describedby={hint === undefined ? undefined : hintId}
        value={value}
        onChange={({ target }) => {
          const chosen = options.find((option) => option.value === target.value)
          if (chosen) onChange(chosen.value)
        }}
      >
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  )
  if (hint === undefined) return control
  return (
    <div className={cn('hinted-select', className)}>
      {control}
      <p className="select-hint" id={hintId}>
        {hint}
      </p>
    </div>
  )
}
