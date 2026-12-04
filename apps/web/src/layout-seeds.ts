// Test only: the saved preferences of a creator on each built-in layout, for the tests that feed a
// layout through the preferences. No production file imports it. It sits apart from `fake-api.ts`
// so the tests of pure modules, which run outside happy-dom, need not load App.
import { appliedCopyOf, type Preferences, type ViewPreference } from '@creator-analytics/api-types'

/**
 * The preferences of a creator on the Revenue only layout, as the layout dialog (stillstats#128) or
 * the layout migration (stillstats#126) leaves them. The layout alone, with no view, so a test fed it shows
 * the screens read the layout.
 */
export const revenueOnlySaved: Preferences = { layout: appliedCopyOf('revenue_only') }

/** The preferences of a creator on the Everything layout, as a reset leaves them. */
export const everythingSaved: Preferences = { layout: appliedCopyOf('everything') }

/** The preferences of a creator on the built-in layout the view `view` names. */
export function layoutSavedOf(view: ViewPreference): Preferences {
  return view === 'revenue' ? revenueOnlySaved : everythingSaved
}
