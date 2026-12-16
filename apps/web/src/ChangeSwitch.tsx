import type { RangeBounds } from '@creator-analytics/api-types'
import { track } from './analytics.ts'
import { changeSwitchDatesOf, changeSwitchNameOf, changeToggledEvent } from './card-change.ts'
import { compareToEarlierRangeOf, usePreferences } from './preferences.ts'
import type { Route } from './route.ts'
import { Switch } from './Switch.tsx'

/**
 * The switch in the controls bar that turns the summary cards' **Change** on and off
 * (stillstats#279). Its state lives in the saved preferences alone, never in the address, as the
 * API reads the same saved value for the earlier read. With `release_date_range_picker` on
 * (`dateRangePicker`, stillstats#497), the earlier range's dates sit under its name as its
 * description, whether it is on or off, and its name counts their days.
 */
export function ChangeSwitch({
  route,
  bounds = null,
  dateRangePicker = false,
}: {
  route: Route
  bounds?: RangeBounds | null
  /** Whether `release_date_range_picker` is on, which App reads: off when absent. */
  dateRangePicker?: boolean
}) {
  const { saved, save } = usePreferences()
  const name = changeSwitchNameOf(route, bounds, dateRangePicker)
  if (name === null) return null
  return (
    <Switch
      label={name}
      // With the picker on, the dates come and go with the bounds, and a null keeps the switch's
      // element across that, so its focus stays (stillstats#520). With it off there are none.
      {...(dateRangePicker ? { hint: changeSwitchDatesOf(route, bounds) } : {})}
      checked={compareToEarlierRangeOf(saved)}
      onChange={(on) => {
        save({ compareToEarlierRange: on })
        track(changeToggledEvent(on))
      }}
    />
  )
}
