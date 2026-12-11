import type { CardType } from '@creator-analytics/api-types'
import { revenueText } from './revenue.ts'

// The info buttons' names. Approved word for word in stillstats#255. Change them only with Nick.
// Each button names its toggletip too.
export const cardNoteNames = {
  revenue: 'About this revenue',
  history: 'About the stored history',
}

/**
 * A note a toggletip shows (`Toggletip`), a card's or the controls bar's: its info button's name,
 * and the note's texts, in the order the toggletip shows them.
 */
export interface ToggletipNote {
  name: string
  texts: string[]
}

// The heading and the info button's name are approved word for word in stillstats#383. Change them
// only with Nick.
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
