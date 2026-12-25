import { isCalendarMonthWindow, type RangeBounds } from '@creator-analytics/api-types'
import { track } from './analytics.ts'
import { changeSwitchDatesOf, changeSwitchNameOf, changeToggledEvent } from './card-change.ts'
import { compareToEarlierRangeOf, usePreferences } from './preferences.ts'
import type { Route } from './route.ts'
import { Switch } from './Switch.tsx'

/**
 * The switch in the controls bar that turns the summary cards' **Change** on and off
 * (stillstats#279). Its state lives in the saved preferences alone, never in the address, as the
 * API reads the same saved value for the earlier read. The earlier range's dates sit under its
 * name as its description, whether it is on or off (stillstats#497), and its name names the
 * earlier period that matches the selection (stillstats#533). It draws as a sliding toggle with
 * its name in bold and the dates under it (stillstats#533). While the bounds are read, the stylesheet
 * holds the dates' line, and over 12 or 24 months, whose name waits for the bounds too, an empty box
 * holds the switch's place while an answer is on its way (`reading`, stillstats#687).
 */
export function ChangeSwitch({
  route,
  bounds = null,
  reading = false,
}: {
  route: Route
  bounds?: RangeBounds | null
  /** Whether an answer that can bring the bounds is on its way: off when absent. */
  reading?: boolean
}) {
  const { saved, save } = usePreferences()
  const name = changeSwitchNameOf(route, bounds)
  if (name === null) {
    return reading && bounds === null && isCalendarMonthWindow(route.window) ? (
      <div className="hinted-switch toggled-hint" />
    ) : null
  }
  return (
    <Switch
      label={name}
      // The dates come and go with the bounds, and a null keeps the switch's element across that,
      // so its focus stays (stillstats#520).
      hint={changeSwitchDatesOf(route, bounds)}
      look="toggle"
      checked={compareToEarlierRangeOf(saved)}
      onChange={(on) => {
        save({ compareToEarlierRange: on })
        track(changeToggledEvent(on))
      }}
    />
  )
}
