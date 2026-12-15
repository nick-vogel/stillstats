import type { RangeBounds } from '@creator-analytics/api-types'
import { track } from './analytics.ts'
import { changeSwitchNameOf, changeToggledEvent } from './card-change.ts'
import { compareToEarlierRangeOf, usePreferences } from './preferences.ts'
import type { Route } from './route.ts'
import { Switch } from './Switch.tsx'

/**
 * The switch in the controls bar that turns the summary cards' **Change** on and off
 * (stillstats#279). Its state lives in the saved preferences alone, never in the address, as the
 * API reads the same saved value for the earlier read.
 */
export function ChangeSwitch({
  route,
  bounds = null,
}: {
  route: Route
  bounds?: RangeBounds | null
}) {
  const { saved, save } = usePreferences()
  const name = changeSwitchNameOf(route, bounds)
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
