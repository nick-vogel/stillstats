import type { VideoWindow } from '@creator-analytics/api-types'
import { customRangeText } from './custom-range.ts'
import type { Option } from './ListSelect.tsx'

// The window names are approved word for word in creator-analytics#53, those of `first1`, `first90`
// and `first365` in creator-analytics#68, that of `custom` in creator-analytics#118, and those of
// `last12months` and `last24months` in stillstats#493 (Decisions, item 3, 2026-12-14). Change them
// only with Nick.
export const windowLabels: Record<VideoWindow, string> = {
  lifetime: 'Lifetime',
  last7: 'Last 7 days',
  last28: 'Last 28 days',
  last90: 'Last 90 days',
  last12months: 'Last 12 months',
  last24months: 'Last 24 months',
  last365: 'Last 365 days',
  custom: customRangeText.option,
  first1: 'Publish day',
  first7: 'First 7 days after publish',
  first28: 'First 28 days after publish',
  first90: 'First 90 days after publish',
  first365: 'First 365 days after publish',
}

export const windowOptions: Option<VideoWindow>[] = (
  Object.entries(windowLabels) as [VideoWindow, string][]
).map(([value, label]) => ({ value, label }))
