import { track } from './analytics.ts'
import { changeSwitchNameOf, changeToggledEvent } from './card-change.ts'
import { compareToEarlierRangeOf, usePreferences } from './preferences.ts'
import type { Route } from './route.ts'
import { Switch } from './Switch.tsx'

/**
 * The switch in the controls bar that turns the summary cards' **Change** on and off
 * (stillstats#279), named for the **Earlier range** (`changeSwitchNameOf`), on where the saved
 * preference is (`compareToEarlierRangeOf`). A press saves the preference and sends
 * `card_change_toggled`. It shows only on a window with an earlier range, and never in the address.
 */
export function ChangeSwitch({ route }: { route: Route }) {
  const { saved, save } = usePreferences()
  const name = changeSwitchNameOf(route)
  if (name === null) return null
  return (
    <Switch
      label={name}
      checked={compareToEarlierRangeOf(saved)}
      onChange={(on) => {
        save({ compareToEarlierRange: on })
        track(changeToggledEvent(on))
      }}
    />
  )
}
