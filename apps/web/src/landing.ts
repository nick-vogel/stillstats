import type {
  BillingPlan,
  BuiltInLayoutKey,
  ChartCard,
  ChartGrouping,
  ChartMode,
  FeedbackType,
  PageSize,
  ReachTrafficSourceType,
  RevenueCurrency,
  VideoFormatFilter,
  VideoSort,
  VideoWindow,
  ViewPreference,
  Visibility,
  YearReportMetric,
} from '@creator-analytics/api-types'
import type { SiteNavLink } from '@creator-analytics/site/site-nav'
import type { FreeTool, ToolLinkSource } from './account-menu.ts'
import type { ConsentRequest } from './consent.ts'
import type { OptionalColumn } from './preferences.ts'
import type { AnswerCache, AnswerTrigger, BudgetScreen, ListFilter } from './screen-timing.ts'
import type { StudioLinkPlace, StudioLinkTarget } from './studio-links.ts'
import type { SupportSurface } from './support.ts'
import type { SourcesTable } from './tables.ts'
import type { UpgradeLinkSource } from './upgrade-prompt.ts'
import type { PlayerSeekInput, PlayerSeekPlot } from './video-player.ts'

/** A sort by impressions or CTR, in either direction, as `video_sort_changed` sends it. */
export type HistorySort = Extract<VideoSort, `${'' | '-'}${'impressions' | 'ctr'}`>

export type ProductEvent =
  /** A link in the site's header on the signed-out screen, as the site sends it (stillstats#240). */
  | { name: 'site_nav_clicked'; link: SiteNavLink }
  | { name: 'connect_channel_clicked' }
  | { name: 'disconnect_channel_clicked' }
  | { name: 'delete_user_clicked' }
  | { name: 'channel_connected' }
  | { name: 'channel_connect_refused'; refusal: string }
  | { name: 'give_revenue_consent_clicked' }
  | { name: 'revenue_consent_given' }
  | { name: 'revenue_consent_refused'; refusal: string }
  | { name: 'video_list_viewed' }
  | { name: 'consent_screen_continued'; consent: ConsentRequest['consent'] }
  | { name: 'video_window_changed'; window: Exclude<VideoWindow, 'custom'> }
  /** A custom range sends its length in days, both ends counted, and never a date. */
  | { name: 'video_window_changed'; window: 'custom'; days: number }
  | { name: 'video_sort_changed'; sort: VideoSort }
  /** Once a session, the first time a Pro creator sorts the list by impressions or CTR. */
  | { name: 'repackaging_view_opened'; sort: HistorySort }
  /**
   * The same once-a-session event, when the creator's first step into the repackaging view filters
   * the list to one traffic source, sent with the source's type code.
   */
  | { name: 'repackaging_view_opened'; source: ReachTrafficSourceType }
  | { name: 'video_format_changed'; format: VideoFormatFilter }
  | { name: 'video_detail_opened' }
  | { name: 'video_stepped'; direction: 'previous' | 'next' }
  | { name: 'video_player_loaded' }
  | { name: 'video_player_seeked'; plot: PlayerSeekPlot; input: PlayerSeekInput }
  | { name: 'settings_opened' }
  | { name: 'views_chart_mode_changed'; mode: ChartMode }
  /** A grouping chosen in the charts' "Group by" control (stillstats#336), never a fallback. */
  | { name: 'chart_grouping_changed'; grouping: ChartGrouping }
  /** A card toggling its chart (stillstats#290). */
  | { name: 'chart_toggled'; metric: ChartCard; on: boolean }
  | { name: 'currency_changed'; currency: RevenueCurrency }
  | { name: 'rpm_sources_toggled'; state: 'on' | 'off' }
  /** The switch in the controls bar that turns the cards' **Change** on or off (stillstats#279). */
  | { name: 'card_change_toggled'; state: 'on' | 'off' }
  | { name: 'page_size_changed'; size: PageSize }
  | { name: 'visibility_changed'; visibility: Visibility }
  | { name: 'list_column_toggled'; column: OptionalColumn; state: 'on' | 'off' }
  | { name: 'revenue_sources_toggled'; table: SourcesTable; state: 'shown' | 'hidden' }
  | { name: 'tool_link_clicked'; tool: FreeTool; source: ToolLinkSource }
  /** "Get more views" or "Edit in YouTube Studio" opened, with no channel, user or video id. */
  | {
      name: 'studio_link_opened'
      target: StudioLinkTarget
      place: StudioLinkPlace
      view: ViewPreference
    }
  /**
   * A layout applied from the layout dialog (stillstats#128), or with no confirmation from the
   * first-run choice and "Choose default layout" (stillstats#132): a built-in layout's key, or
   * `saved` for a saved layout (stillstats#131), and no layout name, channel or user ID. It replaces
   * `dashboard_view_changed`, which Settings' view switch sent.
   */
  | { name: 'layout_applied'; layout: BuiltInLayoutKey | 'saved' }
  /**
   * "Start blank" in the first-run choice opened edit mode on an empty grid (stillstats#132): no
   * property, no channel or user ID.
   */
  | { name: 'layout_start_blank' }
  /**
   * "Save layout" in edit mode updated the saved layout the current layout came from
   * (stillstats#131): no layout name, channel or user ID.
   */
  | { name: 'layout_saved' }
  /**
   * "Save as new layout" in edit mode saved a new named layout (stillstats#131): no layout name,
   * channel or user ID.
   */
  | { name: 'layout_saved_as_new' }
  | { name: 'preferences_reset' }
  | { name: 'support_opened'; surface: SupportSurface }
  | { name: 'support_prompt_dismissed' }
  | { name: 'whats_new_opened'; from: 'sidebar' | 'banner' }
  | { name: 'whats_new_banner_closed' }
  | { name: 'feedback_opened' }
  | { name: 'feedback_sent'; type: FeedbackType }
  | { name: 'checkout_started'; plan: BillingPlan }
  | { name: 'customer_portal_opened' }
  /** A pick of a Pro channel the API accepted: the user's blocks, and no channel or figure. */
  | { name: 'pro_channel_selected'; blocks: number }
  /**
   * A channel taken out of Pro the API accepted (stillstats#62): the user's blocks, paid and
   * granted, as a pick sends them, and no channel or figure.
   */
  | { name: 'pro_channel_unselected'; blocks: number }
  /** A block of Pro the API added: the user's blocks after it, and no channel, user or amount. */
  | { name: 'block_added'; blocks: number }
  /**
   * An add the API refused because the card was declined, which voided its invoice: the blocks the
   * user tried to reach, and no channel, user or amount.
   */
  | { name: 'block_add_declined'; blocks: number }
  /**
   * An add whose charge the bank asks the user to authenticate, sent before the page goes to
   * Stripe's invoice page: the blocks the user tried to reach, and no channel, user or amount.
   */
  | { name: 'block_add_needs_authentication'; blocks: number }
  /**
   * A block removal the API accepted (stillstats#23): the user's paid blocks once it takes effect,
   * and no channel, user or amount.
   */
  | { name: 'block_removed'; blocks: number }
  /**
   * "Keep the block" undid a pending removal, once the API accepted it (stillstats#62): the user's
   * paid blocks, and no channel, user or amount.
   */
  | { name: 'block_removal_kept'; blocks: number }
  | { name: 'upgrade_screen_viewed' }
  | { name: 'upgrade_link_clicked'; source: Exclude<UpgradeLinkSource, 'homepage'> }
  | { name: 'upgrade_prompt_dismissed' }
  /** A pick change on the retention page drew 2 or more stored curves: how many it drew. */
  | { name: 'retention_curves_compared'; count: number }
  /** The Year report opened, once a visit (stillstats#677): no channel, user or figure. */
  | { name: 'year_report_opened' }
  /**
   * A year picked on the Year report (stillstats#677): how many years before the channel's newest
   * it is, and no channel, user or figure.
   */
  | { name: 'year_report_year_changed'; yearsBack: number }
  /**
   * A metric ticked or unticked in the Year report's checklist (stillstats#679): its name and
   * whether it is on, and no channel, user or figure.
   */
  | { name: 'year_report_metric_toggled'; metric: YearReportMetric; on: boolean }
  /** The Year report's "Share image" panel opened (stillstats#688), each time: no property. */
  | { name: 'year_report_image_opened' }
  /**
   * The Year report's picture copied, saved or shared (stillstats#688): its size and how many metrics
   * it held, and never which, so none says that revenue was in it. No channel, user or figure. A
   * share the creator cancels sends none.
   */
  | {
      name: 'year_report_image_copied' | 'year_report_image_saved' | 'year_report_image_shared'
      size: 'chat' | 'story'
      metrics: number
    }
  /** The Year report's "Save as PDF" button (stillstats#680): the count of metrics it shows alone. */
  | { name: 'year_report_saved'; metrics: number }
  /** The sponsor report's "Save as PDF" button: the count of figures it shows, and no video id. */
  | { name: 'sponsor_export_downloaded'; figures: number }
  /** A budget screen's LCP or INP, in whole ms, the screen named by its route template. */
  | {
      name: 'web_vital'
      metric: 'LCP' | 'INP'
      value: number
      screen: BudgetScreen
      beforeScreen?: true
    }
  /**
   * The wait for a budget screen's answer, in whole ms, from navigation start for the page's first
   * answer, else from the input. The filter only with the `filter` trigger; a custom range sends
   * `window: 'custom'` and no dates.
   */
  | {
      name: 'answer_shown'
      screen: BudgetScreen
      trigger: AnswerTrigger
      filter?: ListFilter
      window: VideoWindow
      cache: AnswerCache
      ms: number
    }

const connectRefusals: Record<string, string> = {
  channel_held_elsewhere: 'Another user has already connected this channel.',
  // Approved word for word in creator-analytics#119 (W23). Change it only with Nick.
  channel_disconnecting: 'This channel is still disconnecting. Try again in a minute.',
  consent_denied: 'Google did not grant access, so no channel was connected.',
  scopes_missing: 'Both YouTube permissions are needed to connect a channel.',
  no_channel: 'The Google account you picked has no YouTube channel.',
  state_invalid: 'The connection expired. Start it again.',
  google_failed: 'YouTube did not answer. Start the connection again.',
}

const revenueRefusals: Record<string, string> = {
  channel_mismatch:
    'You picked a different channel on Google. Give revenue consent again and pick this channel.',
  consent_denied: 'Google did not grant access, so no revenue consent was recorded.',
  scopes_missing: 'The revenue permission is needed to give revenue consent.',
  no_channel: 'The Google account you picked has no YouTube channel.',
  not_connected: 'This channel is no longer connected.',
  connection_revoked: 'This channel is no longer connected.',
  google_failed: 'YouTube did not answer. Give revenue consent again.',
}

// Approved word for word in creator-analytics#119 (W28). Change it only with Nick. Better Auth puts
// Google's error code in `error`, and `access_denied` is Google's code for a cancelled sign-in.
const signInCancelled = 'You cancelled the Google sign-in, so you are not signed in.'
const signInFailed = 'Google sign-in failed. Try again.'
// Better Auth's code when a Google account the API has never seen holds an address a user already
// holds: only the Google account that user signed up with signs in to it (apps/api/src/auth.ts).
const signInAccountNotLinked =
  'This email address belongs to a Stillstats account that signs in with a different Google account, so you are not signed in. Sign in with that Google account.'
const signInMessages: Record<string, string> = {
  access_denied: signInCancelled,
  account_not_linked: signInAccountNotLinked,
}

/** The query parameters the API redirects back to the web app with. */
export const landingParameters = [
  'error',
  'connected',
  'connect_error',
  'revenue_consented',
  'revenue_error',
]

export interface Landing {
  message: string | null
  event: ProductEvent | null
}

/**
 * Reads how the web app was reached: after sign-in, after a connect or a revenue consent, or none
 * of them.
 */
export function readLanding(search: string): Landing {
  const query = new URLSearchParams(search)
  const signInError = query.get('error')
  if (signInError) {
    return {
      message: Object.hasOwn(signInMessages, signInError)
        ? (signInMessages[signInError] ?? signInFailed)
        : signInFailed,
      event: null,
    }
  }
  if (query.has('connected')) return { message: null, event: { name: 'channel_connected' } }
  if (query.has('revenue_consented')) {
    return { message: null, event: { name: 'revenue_consent_given' } }
  }
  const revenueRefusal = query.get('revenue_error')
  if (revenueRefusal !== null) {
    return refusedLanding(
      revenueRefusals,
      revenueRefusal,
      'Revenue consent failed',
      'revenue_consent_refused',
    )
  }
  const connectRefusal = query.get('connect_error')
  if (connectRefusal === null) return { message: null, event: null }
  return refusedLanding(
    connectRefusals,
    connectRefusal,
    'Connecting failed',
    'channel_connect_refused',
  )
}

function refusedLanding(
  messages: Record<string, string>,
  refusal: string,
  failure: string,
  event: 'channel_connect_refused' | 'revenue_consent_refused',
): Landing {
  const known = Object.hasOwn(messages, refusal)
  return {
    // Only the object's own codes: a code named like a member every object has is unknown too.
    message: (known && messages[refusal]) || `${failure}: ${refusal}`,
    // The query is whatever the address bar holds, so only a known refusal code is sent on.
    event: { name: event, refusal: known ? refusal : 'unknown' },
  }
}
