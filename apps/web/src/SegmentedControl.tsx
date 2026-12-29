import { type Ref, useId } from 'react'
import {
  RadioGroup,
  RadioGroupItem,
  radioGroupClasses,
  radioGroupItemClasses,
} from '@/components/ui/radio-group'
import type { Option } from './ListSelect.tsx'

const controlClasses = 'min-w-0 flex-[0_1_auto] text-[0.875rem] text-muted-foreground'
const labelClasses = 'mb-[0.35rem] block'

/**
 * One choice of a few, as Base UI's radio group drawn as one row of segments: the group is one tab
 * stop, on the chosen segment, and the arrow keys move the choice. The group is labelled by the
 * label above it.
 */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  ref,
}: {
  label: string
  value: T
  options: Option<T>[]
  onChange: (value: T) => void
  ref?: Ref<HTMLDivElement> | undefined
}) {
  const labelId = useId()
  return (
    <div className={controlClasses} ref={ref}>
      <span id={labelId} className={labelClasses}>
        {label}
      </span>
      <RadioGroup
        aria-labelledby={labelId}
        value={value}
        onValueChange={(chosen) => {
          const option = options.find((each) => each.value === chosen)
          if (option) onChange(option.value)
        }}
      >
        {options.map((option) => (
          <RadioGroupItem key={option.value} value={option.value}>
            {option.label}
          </RadioGroupItem>
        ))}
      </RadioGroup>
    </div>
  )
}

/**
 * A segmented control's place in a placeholder (stillstats#357): the control's own wrapper, label and
 * segments, each a box of its classes holding its text, with no radio and no handler, so the place
 * takes the control's box and wraps where it does. The placeholder hides the text in its fill.
 */
export function SegmentedControlPlace({
  label,
  options,
}: {
  label: string
  options: readonly Option<string>[]
}) {
  return (
    <div className={controlClasses}>
      <span data-slot="segmented-control-label" className={labelClasses}>
        {label}
      </span>
      <div data-slot="radio-group" className={radioGroupClasses}>
        {options.map((option) => (
          <span key={option.value} data-slot="radio-group-item" className={radioGroupItemClasses}>
            {option.label}
          </span>
        ))}
      </div>
    </div>
  )
}
