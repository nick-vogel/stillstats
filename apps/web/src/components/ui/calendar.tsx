import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import * as React from 'react'
import { type CustomComponents, type DayButton, DayPicker } from 'react-day-picker'
import { cn } from '@/lib/utils'

// shadcn's Calendar (react-day-picker) in the visual system (ADR 0014 rule 2), for the custom range
// (creator-analytics#690). The buttons are plain buttons, not our Button: the visual system's
// `.button` sits outside Tailwind's layers and would outrank every utility here. The radius is
// important because the visual system's `:focus-visible` rule would otherwise round a focused day
// to 0.25rem. The background is the shorthand: the minifier writes `background-color: transparent`
// as the colour literal #0000, which the rule 3 test refuses. The cell is 2.25rem, so one month
// fits the Popover at 375px and two at 40rem. The caption's month and year are native selects, laid
// transparent over their label, so a phone opens its own picker. Only the dropdown caption is
// styled, the one the custom range uses, and outside days are hidden, so two months never show a
// day twice. Dates go through Intl in the browser's locale, not date-fns's en-US. Tailwind reads
// this comment too, so it names no utility that would emit a colour.
type WeekInfo = { firstDay: 1 | 2 | 3 | 4 | 5 | 6 | 7 }

// Use the same locale as the weekday names. Older browsers expose weekInfo as a property,
// and browsers without either API keep Sunday. Intl numbers Sunday 7, DayPicker numbers it 0.
function weekStartsOn() {
  if (!Intl.Locale) return 0
  const locale = new Intl.Locale(
    new Intl.DateTimeFormat().resolvedOptions().locale,
  ) as Intl.Locale & {
    getWeekInfo?(): WeekInfo
    weekInfo?: WeekInfo
  }
  const day = (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay
  return day === undefined || day === 7 ? 0 : day
}

function Calendar({
  classNames,
  showOutsideDays = false,
  captionLayout = 'dropdown',
  formatters,
  labels,
  components,
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      weekStartsOn={weekStartsOn()}
      showOutsideDays={showOutsideDays}
      captionLayout={captionLayout}
      formatters={{
        formatCaption: (date) => date.toLocaleDateString(undefined, captionFormat),
        formatMonthDropdown: (date) => date.toLocaleDateString(undefined, { month: 'short' }),
        formatWeekdayName: (date) => date.toLocaleDateString(undefined, { weekday: 'short' }),
        ...formatters,
      }}
      labels={{
        labelGrid: (date) => date.toLocaleDateString(undefined, captionFormat),
        labelWeekday: (date) => date.toLocaleDateString(undefined, { weekday: 'long' }),
        ...labels,
      }}
      classNames={{
        root: 'w-fit [--cell-size:2.25rem]',
        months: 'relative flex gap-6',
        month: 'flex w-full flex-col gap-2',
        nav: 'pointer-events-none absolute inset-x-0 top-0 flex w-full items-center justify-between',
        button_previous:
          'pointer-events-auto inline-flex size-(--cell-size) cursor-pointer items-center justify-center rounded-full! border-0 [background:transparent] p-0 text-foreground select-none aria-disabled:cursor-default aria-disabled:opacity-50 [&:hover:not([aria-disabled])]:[background:var(--bg-glow)]',
        button_next:
          'pointer-events-auto inline-flex size-(--cell-size) cursor-pointer items-center justify-center rounded-full! border-0 [background:transparent] p-0 text-foreground select-none aria-disabled:cursor-default aria-disabled:opacity-50 [&:hover:not([aria-disabled])]:[background:var(--bg-glow)]',
        month_caption: 'flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)',
        dropdowns:
          'flex h-(--cell-size) w-full items-center justify-center gap-1 text-[0.9375rem] [font-weight:600]',
        dropdown_root:
          'relative rounded-[0.5rem] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary',
        dropdown: 'absolute inset-0 w-full cursor-pointer opacity-0',
        caption_label:
          'flex h-8 items-center gap-1 rounded-[0.5rem] ps-2 pe-1 whitespace-nowrap text-foreground select-none [&>svg]:size-3.5 [&>svg]:text-muted-foreground',
        month_grid: 'w-full border-collapse',
        weekdays: 'flex',
        weekday: 'flex-1 p-0 text-[0.8rem] font-normal text-muted-foreground select-none',
        week: 'mt-1 flex w-full',
        day: 'relative size-(--cell-size) p-0 text-center select-none',
        range_start: 'rounded-s-full [background:var(--bg-glow)]',
        range_middle: '[background:var(--bg-glow)]',
        range_end: 'rounded-e-full [background:var(--bg-glow)]',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Root: CalendarRoot,
        Chevron: CalendarChevron,
        DayButton: CalendarDayButton,
        ...components,
      }}
      {...props}
    />
  )
}

const captionFormat: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' }

function CalendarRoot({
  className,
  rootRef,
  ...props
}: React.ComponentProps<CustomComponents['Root']>) {
  return <div data-slot="calendar" ref={rootRef} className={className} {...props} />
}

function CalendarChevron({
  className,
  orientation,
}: React.ComponentProps<CustomComponents['Chevron']>) {
  const Icon =
    orientation === 'left'
      ? ChevronLeftIcon
      : orientation === 'right'
        ? ChevronRightIcon
        : ChevronDownIcon
  return <Icon className={cn('size-4', className)} aria-hidden="true" />
}

/**
 * A day's button. It takes focus when react-day-picker moves the focused day, so the arrow keys
 * walk the days; Enter and Space are the button's own press.
 */
function CalendarDayButton({
  className,
  day,
  modifiers,
  ...props
}: React.ComponentProps<typeof DayButton>) {
  const ref = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])

  return (
    <button
      ref={ref}
      data-day={day.isoDate}
      data-selected-single={
        modifiers.selected &&
        !modifiers.range_start &&
        !modifiers.range_end &&
        !modifiers.range_middle
      }
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      className={cn(
        'relative flex size-(--cell-size) cursor-pointer items-center justify-center rounded-full! border-0 [background:transparent] p-0 font-sans text-[0.9375rem] leading-none font-normal text-foreground disabled:cursor-default disabled:text-muted-foreground disabled:opacity-50 data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground [&:hover:not(:disabled)]:[box-shadow:inset_0_0_0_1px_var(--accent)]',
        className,
      )}
      {...props}
    />
  )
}

export { Calendar, CalendarDayButton }
