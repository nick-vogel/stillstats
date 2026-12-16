import { useId } from 'react'

/**
 * An on and off switch: a native checkbox with the switch role, named by its label alone. With
 * `hint`, a line under the label that the switch is described by, kept outside the label so the
 * name stays the label's. The video list's column switches and the RPM switch on Settings share it.
 * A switch whose hint comes and goes, as the Change switch's dates do while the channel's bounds
 * load, passes `null` while it has none: it keeps the hint's wrapper, so React keeps the same input
 * and a keyboard user's focus stays on it (stillstats#520). With `look` `toggle`, as the Change
 * switch takes it with `release_date_range_picker` on (stillstats#533), the same checkbox draws as a
 * sliding toggle on the left, its name in bold beside it and the hint under the name; its role, its
 * name, its description and its keyboard stay the checkbox's.
 */
export function Switch({
  label,
  hint,
  checked,
  onChange,
  look = 'checkbox',
}: {
  label: string
  /**
   * A line under the label that says more, which the switch is described by. `null` for a hint that
   * can come later, and `undefined` for a switch that never has one.
   */
  hint?: string | null
  checked: boolean
  onChange: (on: boolean) => void
  /** How the switch draws: a checkbox by default, or a sliding toggle. */
  look?: 'checkbox' | 'toggle'
}) {
  const hintId = useId()
  const hinted = hint !== undefined && hint !== null
  const control = (
    <label className={look === 'toggle' ? 'list-switch toggle-switch' : 'list-switch'}>
      <input
        type="checkbox"
        // biome-ignore lint/a11y/useAriaPropsForRole: ARIA in HTML forbids aria-checked on a checkbox, whose checked state the browser exposes.
        role="switch"
        checked={checked}
        aria-describedby={hinted ? hintId : undefined}
        onChange={({ target }) => onChange(target.checked)}
      />
      {look === 'toggle' && <span className="toggle-track" aria-hidden="true" />}
      {look === 'toggle' ? <span className="toggle-switch-name">{label}</span> : label}
    </label>
  )
  if (hint === undefined) return control
  return (
    <div className={look === 'toggle' ? 'hinted-switch toggled-hint' : 'hinted-switch'}>
      {control}
      {hinted && (
        <p className="switch-hint" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  )
}
