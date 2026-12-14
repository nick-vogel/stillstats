import type { CardType } from '@creator-analytics/api-types'
import { revenueText } from './revenue.ts'

// The info buttons' names. Approved word for word in stillstats#255. Change them only with Nick.
// Each button names its toggletip too.
export const cardNoteNames = {
  revenue: 'About this revenue',
  history: 'About the stored history',
}

/**
 * A note a toggletip shows (`Toggletip`), a card's, a column heading's or the controls bar's: its
 * info button's name, and the note's texts, in the order the toggletip shows them.
 */
export interface ToggletipNote {
  name: string
  texts: string[]
}

// The heading and the info button's name are approved word for word in stillstats#383. Change them
// only with Nick. Nick approved the note's place in the "Estimated revenue" heading while the
// revenue sources are hidden, under the revenue card's button name, on 2026-12-11.
/**
 * The other sources column's heading in the numbers table and the video list with
 * `release_summary_rhythm` on, and the note its toggletip holds: the line that sits under the
 * numbers table with the flag off, word for word.
 */
export const otherSourcesHeading: { label: string; note: ToggletipNote } = {
  label: 'Other',
  note: { name: 'About other sources', texts: [revenueText.otherSourcesNote] },
}

/**
 * The note on other sources a revenue column's heading holds with `release_summary_rhythm` on
 * (stillstats#383), by the column's key, the same in the numbers table and the video list: the
 * other sources heading's while the revenue sources show, and, while they are hidden and there is
 * no other sources column, the revenue heading's, named as the revenue card's button is. So the
 * note is in one heading at a time. Null for any other heading.
 */
export function otherSourcesNoteOf(column: string, sourcesShown: boolean): ToggletipNote | null {
  if (column === 'otherSources') return otherSourcesHeading.note
  if (column === 'estimatedRevenue' && !sourcesShown) {
    return { name: cardNoteNames.revenue, texts: [revenueText.otherSourcesNote] }
  }
  return null
}

/**
 * The note on the stored history a history column's heading in the video list holds with
 * `release_summary_rhythm` on (stillstats#386), `text` being the line that sits above the list with
 * the flag off, under the history cards' button name: the Impressions heading's, or, with
 * impressions out of the metric set and CTR in it, the CTR heading's. So the note is in one heading
 * at a time. Null for any other heading.
 */
export function storedHistoryNoteOf(
  column: string,
  text: string,
  impressionsShown: boolean,
): ToggletipNote | null {
  if (column === 'impressions' || (column === 'ctr' && !impressionsShown)) {
    return { name: cardNoteNames.history, texts: [text] }
  }
  return null
}

// The info button's name on the net subscribers chart's heading and on the Cities and US states
// headings, the same in all three. Approved word for word by Nick on 2026-12-13 (stillstats#482).
// Change it only with Nick.
export const sectionNoteName = 'About these numbers'

/**
 * The note a section's heading holds with `release_summary_rhythm` on (stillstats#482), the net
 * subscribers chart's or the Cities or US states section's: `texts`, the lines that sit under the
 * heading or the bars with the flag off, word for word and in their order, under
 * "About these numbers". Null with no text, as no line shows then.
 */
export function sectionNoteOf(texts: readonly string[]): ToggletipNote | null {
  return texts.length > 0 ? { name: sectionNoteName, texts: [...texts] } : null
}

/**
 * The summary view's notes a card can hold, each null when it does not show. Written out, not
 * picked from `SummaryView`, so the browser walk reads the names here without the view's modules.
 */
interface CardNotesView {
  currencyNote: string | null
  noFormatNote: string | null
  historyNote: string | null
}

/**
 * The note a summary card of this type holds in its toggletip, with `release_summary_rhythm` on
 * (stillstats#255), or null for none. The revenue card holds the note on the currency, then the
 * note on the revenue tied to no format, each when it shows; the impressions card and the CTR card
 * each hold the note on the stored history when it shows. No other card holds a note, and the note
 * on a purge date is never a card's: it stays visible text at the end of the summary.
 */
export function cardNoteOf(view: CardNotesView, type: CardType): ToggletipNote | null {
  const note = (name: string, texts: (string | null)[]): ToggletipNote | null => {
    const shown = texts.filter((text): text is string => text !== null)
    return shown.length > 0 ? { name, texts: shown } : null
  }
  if (type === 'revenue') {
    return note(cardNoteNames.revenue, [view.currencyNote, view.noFormatNote])
  }
  if (type === 'impressions' || type === 'ctr') {
    return note(cardNoteNames.history, [view.historyNote])
  }
  return null
}
