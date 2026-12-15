import type { CustomRange, RangeBounds } from '@creator-analytics/api-types'
import { useState } from 'react'
import type { DateRange, Matcher } from 'react-day-picker'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  calendarMonthOf,
  calendarText,
  customRangeText,
  dateOfDay,
  dayOfDate,
  disabledDaysOf,
  monthSpanOf,
} from './custom-range.ts'
import { longDateOf } from './processing.ts'

/** The `YYYY-MM` month a Calendar `Date` falls in. */
function monthOfDate(date: Date): string {
  return dayOfDate(date).slice(0, 7)
}

/** The shown range as the Calendar's `selected`: its start, and its end once one is picked. */
function rangeOfFields({ from, to }: CustomRange): DateRange {
  return { from: dateOfDay(from), to: to ? dateOfDay(to) : undefined }
}

/** The disabled days (`disabledDaysOf`) as the Calendar's matchers. */
function disabledMatchersOf({
  before,
  after,
}: {
  before: string | null
  after: string
}): Matcher[] {
  return [...(before ? [{ before: dateOfDay(before) }] : []), { after: dateOfDay(after) }]
}

/**
 * The custom range's form, which its Popover holds: the Calendar in range mode, then the error
 * Apply answered and Apply, in a column with room under the Calendar for more. The Calendar shows
 * `fields`, the range on screen, and `months` months, and a tap names its day to `onPick`, which
 * decides the range (`rangePickedOf`). Once the `bounds` of the screen's answer have landed, the
 * days outside them are disabled and the caption's dropdowns span their months. It opens with the
 * range's end in its last month, moves there once when the range first fills as the bounds land,
 * and after that only the creator's own paging moves it. The browser's own checks are off, so
 * Apply's approved texts show.
 */
export function CustomRangeCalendar({
  fields,
  bounds,
  error,
  months,
  status,
  onPick,
  onApply,
}: {
  fields: CustomRange
  bounds: RangeBounds | null
  error: string | null
  months: 1 | 2
  /** Optional count ("30 days", "1 day") or hint ("Pick an end day.") shown by the date picker. */
  status?: string | null
  onPick: (day: string) => void
  onApply: () => void
}) {
  const shownMonth = calendarMonthOf(fields, months)
  const [paged, setPaged] = useState<string | null>(null)
  const month = paged ?? shownMonth
  const disabled = disabledDaysOf(bounds)
  const span = monthSpanOf(bounds)
  return (
    <form
      className="grid justify-items-start gap-[0.75rem]"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        onApply()
      }}
    >
      <Calendar
        mode="range"
        numberOfMonths={months}
        {...(month ? { month: dateOfDay(`${month}-01`) } : {})}
        onMonthChange={(date) => setPaged(monthOfDate(date))}
        {...(span?.start ? { startMonth: dateOfDay(`${span.start}-01`) } : {})}
        {...(span ? { endMonth: dateOfDay(`${span.end}-01`) } : {})}
        {...(fields.from ? { selected: rangeOfFields(fields) } : {})}
        onSelect={(_range, picked) => {
          if (!paged) setPaged(month ?? monthOfDate(new Date()))
          onPick(dayOfDate(picked))
        }}
        {...(disabled ? { disabled: disabledMatchersOf(disabled) } : {})}
        labels={{
          labelDayButton: (date) => longDateOf(dayOfDate(date)),
          labelPrevious: () => calendarText.previousMonth,
          labelNext: () => calendarText.nextMonth,
          labelMonthDropdown: () => calendarText.month,
          labelYearDropdown: () => calendarText.year,
        }}
      />
      {error && <p role="alert">{error}</p>}
      {status === undefined ? (
        <Button variant="quiet" type="submit" className="py-[0.6rem]!">
          {customRangeText.apply}
        </Button>
      ) : (
        <div className="date-picker-custom-footer">
          {status && (
            <p className="date-picker-custom-status" data-slot="picker-custom-status">
              {status}
            </p>
          )}
          <Button variant="quiet" type="submit" className="py-[0.6rem]!">
            {customRangeText.apply}
          </Button>
        </div>
      )}
    </form>
  )
}
