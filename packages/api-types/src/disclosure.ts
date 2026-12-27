// Approved word for word in creator-analytics#56. Change them only with Nick: the web app's
// connection screen and the extension's first-run page both say them, so the two never disagree.
// Line 2 approved word for word in stillstats#746, and line 4 in creator-analytics#6 on 2026-11-27.
/** What Stillstats asks YouTube for and keeps of a creator's data, for how long, and who sees it. */
export const retentionAndSharingLines = [
  'Numbers refresh every 6 hours.',
  "When you connect a channel, Stillstats also asks YouTube to prepare a daily report of your videos' impressions and click-through rate.",
  "It stores an encrypted token so it can read on your behalf. Disconnect, and it deletes your channel's data within 24 hours; backups expire within 5 days.",
  'It never sells your data, shares it only with the services the privacy policy names, and never shows it to anyone but you.',
] as const
