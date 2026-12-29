// What the labels along the edges of Studio's Views chart say, and where a day's engaged views go on
// it (stillstats#866). A line at the wrong height or on the wrong day is a wrong number that looks
// right, so every label must agree with what is expected of it, and one that does not gives no line.

const dayMs = 86_400_000
const minuteMs = 60_000

/** A point of the line, as shares of the chart's width from its start and of its height from 0. */
export interface ChartPoint {
  x: number
  y: number
}

/** A day of the video's engaged views, YYYY-MM-DD in Pacific Time. */
export interface EngagedDay {
  day: string
  engagedViews: number
}

const decimalDigit = /\p{Nd}/u

/**
 * `text` with every decimal digit written as 0 to 9, since Studio writes some languages' numbers in
 * their own digits ("২৮" is 28). Unicode keeps each script's ten digits in a row, from its zero.
 */
export function withAsciiDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (digit) => {
    const code = digit.codePointAt(0) ?? 0
    let zero = code
    while (decimalDigit.test(String.fromCodePoint(zero - 1))) zero -= 1
    return String((code - zero) % 10)
  })
}

const numbersIn = (label: string): number[] =>
  (withAsciiDigits(label).match(/\d+/g) ?? []).map(Number)

const sameNumbers = (some: number[], others: number[]): boolean =>
  some.length === others.length &&
  some.toSorted((a, b) => a - b).join() === others.toSorted((a, b) => a - b).join()

/** An Intl formatter's answer, or undefined for a language tag the browser refuses. */
function known<Answer>(format: () => Answer): Answer | undefined {
  try {
    return format()
  } catch {
    return undefined
  }
}

/**
 * The number a scale label names, "540", "2.1K" or "2,1 mil": the one number that the browser
 * writes the same way in the page's language, so no shortening is guessed at.
 */
function numberOn(label: string, language: string): number | undefined {
  const written = withAsciiDigits(label).replace(/\s/g, '')
  const digits = Number(written.replace(/\D/g, ''))
  if (!/\d/.test(written)) return undefined
  if (digits === 0) return written === '0' ? 0 : undefined
  const styles = [{}, { notation: 'compact', maximumFractionDigits: 2 }] as const
  return known(() => {
    const writers = styles.map((style) => new Intl.NumberFormat(language, style))
    for (let power = 0; power <= 12; power += 1) {
      const number = digits * 10 ** power
      for (const writer of writers)
        if (withAsciiDigits(writer.format(number)).replace(/\s/g, '') === written) return number
    }
    return undefined
  })
}

/**
 * The number at the top of the chart's scale, from its labels, top first. Every label must be read,
 * the last must be 0 and the steps between them equal, so a label rounded as it was shortened
 * ("1.3K" for 1,250) gives none.
 */
export function scaleTopOf(labels: string[], language: string): number | undefined {
  const numbers = labels.map((label) => numberOn(label, language))
  const steps = labels.length - 1
  const [top] = numbers
  if (!top || steps < 1) return undefined
  return numbers.every((number, index) => number === (top * (steps - index)) / steps)
    ? top
    : undefined
}

/** The browser's ways to write a date in `language`, its month as a number, short and in full. */
const writersOf = (language: string, fields: Intl.DateTimeFormatOptions): Intl.DateTimeFormat[] =>
  (['numeric', 'short', 'long'] as const).map(
    (month) =>
      new Intl.DateTimeFormat(language, {
        calendar: 'gregory',
        year: 'numeric',
        month,
        day: 'numeric',
        ...fields,
      }),
  )

/**
 * Whether `label` names the time `at` as one of `writers` writes it: the same numbers in the same
 * order, since 4:05 is not 5:04, with the month's and the half day's words in it.
 */
function isWritten(label: string, at: number, writers: Intl.DateTimeFormat[]): boolean {
  const numbers = numbersIn(label).join()
  const words = label.toLowerCase()
  return writers.some((writer) => {
    const parts = writer.formatToParts(at).filter(({ type }) => type !== 'literal')
    return (
      parts.flatMap(({ value }) => numbersIn(value)).join() === numbers &&
      parts
        .filter(({ value }) => numbersIn(value).length === 0)
        .every(({ value }) => words.includes(value.toLowerCase().replace(/\.$/, '')))
    )
  })
}

const pacificDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** `day` moved by `by` days. */
const dayFrom = (day: string, by: number): string =>
  new Date(Date.parse(day) + by * dayMs).toISOString().slice(0, 10)

/** The month of `day` as `language` writes it in a date, short and long, in lower case. */
const monthNames = (day: string, language: string): string[] =>
  (['short', 'long'] as const).flatMap((month) =>
    new Intl.DateTimeFormat(language, { timeZone: 'UTC', day: 'numeric', month })
      .formatToParts(Date.parse(day))
      .flatMap(({ type, value }) =>
        type === 'month' ? [value.toLowerCase().replace(/\.$/, '')] : [],
      ),
  )

/** Whether a label names `day`, with its month in words or as a number, in any order. */
function namesDay(label: string, day: string, language: string): boolean {
  const [year = 0, month = 0, date = 0] = day.split('-').map(Number)
  const numbers = numbersIn(label)
  if (sameNumbers(numbers, [year, month, date])) return true
  const words = label.toLowerCase()
  return (
    sameNumbers(numbers, [year, date]) &&
    monthNames(day, language).some((name) => words.includes(name))
  )
}

/**
 * The last day on a chart of `length` days, from the labels at its two ends: today or one of the
 * three days before it, in Pacific Time, when the first label is `length` days back from it.
 */
export function lastDayOn({
  labels,
  length,
  now,
  language,
}: {
  labels: string[]
  length: number
  now: number
  language: string
}): string | undefined {
  const [first, last, ...others] = labels
  if (first === undefined || last === undefined || others.length > 0) return undefined
  const today = pacificDay.format(now)
  return known(() =>
    [0, -1, -2, -3]
      .map((by) => dayFrom(today, by))
      .find(
        (day) =>
          namesDay(last, day, language) && namesDay(first, dayFrom(day, 1 - length), language),
      ),
  )
}

/**
 * The time a chart since publish covers: from the publish time, which the first label must name, to
 * the minute the last label names, the latest in the day before `now`. Studio writes both in the
 * browser's own time zone.
 */
export function spanSincePublish({
  labels,
  publishedAt,
  now,
  language,
  zone,
}: {
  labels: string[]
  publishedAt: string | null
  now: number
  language: string
  /** Undefined takes the browser's time zone. */
  zone?: string | undefined
}): { from: number; to: number } | undefined {
  const [first, last, ...others] = labels
  if (first === undefined || last === undefined || others.length > 0) return undefined
  const from = publishedAt === null ? Number.NaN : Date.parse(publishedAt)
  if (Number.isNaN(from)) return undefined
  return known(() => {
    const writers = writersOf(language, { timeZone: zone, hour: 'numeric', minute: 'numeric' })
    const names = (label: string, at: number) => isWritten(label, at, writers)
    if (!names(first, from)) return undefined
    const latest = Math.floor(now / minuteMs) * minuteMs
    for (let to = latest; to > Math.max(from, latest - dayMs); to -= minuteMs)
      if (names(last, to)) return { from, to }
    return undefined
  })
}

/** The points, or none when there is none or one is above the scale, which was then misread. */
const onScale = (points: ChartPoint[]): ChartPoint[] | undefined =>
  points.length > 0 && points.every(({ y }) => y <= 1) ? points : undefined

/**
 * The line over a chart of `length` days that ends on `lastDay`, a point per day that `days` holds.
 * It ends at the last day YouTube has processed, before the chart does.
 */
export function linePoints({
  days,
  lastDay,
  length,
  top,
}: {
  days: readonly EngagedDay[]
  lastDay: string
  length: number
  top: number
}): ChartPoint[] | undefined {
  const start = Date.parse(dayFrom(lastDay, 1 - length))
  return onScale(
    days.flatMap(({ day, engagedViews }) => {
      const index = Math.round((Date.parse(day) - start) / dayMs)
      return index >= 0 && index < length
        ? [{ x: index / (length - 1), y: engagedViews / top }]
        : []
    }),
  )
}

/** When `day` ends in Pacific Time, which is 7 or 8 hours behind UTC. */
function endOfPacificDay(day: string): number {
  const next = dayFrom(day, 1)
  const summer = Date.parse(`${next}T07:00:00Z`)
  return pacificDay.format(summer) === next ? summer : Date.parse(`${next}T08:00:00Z`)
}

/**
 * The line over a chart since publish, whose own line is a running total: 0 at the publish time,
 * then the total at the end of each day, to the last day YouTube has processed.
 */
export function runningPoints({
  days,
  from,
  to,
  top,
}: {
  days: readonly EngagedDay[]
  from: number
  to: number
  top: number
}): ChartPoint[] | undefined {
  let total = 0
  const points = days.flatMap(({ day, engagedViews }) => {
    const end = endOfPacificDay(day)
    if (end <= from || end > to) return []
    total += engagedViews
    return [{ x: (end - from) / (to - from), y: total / top }]
  })
  return points.length > 0 ? onScale([{ x: 0, y: 0 }, ...points]) : undefined
}
