import newestHighlight from 'virtual:newest-highlight'
import type {
  AppBootstrap,
  BillingPlan,
  BlockAddAnswer,
  BlockAddRequest,
  BlockPreviewAnswer,
  BlockRemovalPreviewAnswer,
  BuiltInLayoutKey,
  CardType,
  ChannelsAnswer,
  CheckoutStartAnswer,
  ClientSettingsAnswer,
  ConsentStartAnswer,
  DeleteMeAnswer,
  DisconnectAnswer,
  EntitlementsAnswer,
  ErrorAnswer,
  Layout,
  ListedChannel,
  MeAnswer,
  PaymentActionRequiredAnswer,
  PortalStartAnswer,
  Preferences,
  PreferencesAnswer,
  PreferencesUpdate,
  RefusalAnswer,
  SavedLayout,
  SavedLayoutCreate,
  SavedLayoutsAnswer,
  SavedLayoutUpdate,
  SupportAnswer,
  Theme,
} from '@creator-analytics/api-types'
import {
  appliedCopyOf,
  defaultVideoWindow,
  preferencesAnswerOf,
} from '@creator-analytics/api-types'
import {
  type KeyboardEvent,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { SidebarProvider, useSidebarColumn } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/toast'
import { track } from './analytics.ts'
import type { BlockRefusalTextsOf } from './block-refusals.ts'
import { ChangeSwitch } from './ChangeSwitch.tsx'
import {
  ChannelSummaryFigures,
  type SummaryEdit,
  type SummaryStart,
} from './ChannelSummaryFigures.tsx'
import { ChunkErrorBoundary } from './ChunkErrorBoundary.tsx'
import { ConsentScreen } from './ConsentScreen.tsx'
import { ControlsBar, useChannelBounds } from './ControlsBar.tsx'
import {
  CanUpgradeContext,
  canUpgradeOf,
  channelPaidOf,
  historyReadableOf,
  upgradeOfferedFor,
} from './can-upgrade.ts'
import { channelTitleOf, selectedChannelOf } from './channel-picker.ts'
import { summaryShownFor } from './channel-summary.ts'
import { flagOf } from './client-settings.ts'
import {
  type ConsentLanding,
  type ConsentRequest,
  connectionRequestOf,
  continuedEvent,
  googleConsentPathOf,
  landingOfRoute,
  openedEvent,
  signedOutHeadingOf,
  signInEvent,
  signInPathOf,
} from './consent.ts'
import { EditLayoutBar } from './EditLayoutBar.tsx'
import { sendFeedbackText } from './feedback.ts'
import { Header } from './Header.tsx'
import { LayoutDialog, useEditOffered } from './LayoutDialog.tsx'
import { type LayoutNameAnswer, LayoutNameDialog } from './LayoutNameDialog.tsx'
import { blankLayout, firstRunOf, layoutStartBlankEvent } from './layout-choice.ts'
import {
  appliedSavedCopyOf,
  applyLayoutQuestionOf,
  builtInLayoutNames,
  deleteLayoutQuestionOf,
  type LayoutPick,
  layoutAppliedEvent,
  layoutSavedAsNewEvent,
  layoutSavedEvent,
  savedLayoutBodyOf,
  savedLayoutSourceOf,
} from './layout-dialog.ts'
import {
  addedTo,
  type EditDraft,
  type Edited,
  editDraftOf,
  editKeyOf,
  movedIn,
  movedTo,
  removedFrom,
  resizedIn,
  resizedTo,
  sameLayout,
  saveAsNewLayoutText,
  withScreen,
} from './layout-edit.ts'
import {
  type FailedSave,
  failedSaveAfterFailureOf,
  failedSaveAfterSuccessOf,
  failedSaveNotice,
  failedSaveOn,
  layoutOf,
  metricSetOf,
  PreferencesContext,
  preferencesAfterFailedSave,
  preferencesAfterRead,
  preferencesResetEvent,
  saveTracker,
  screenSwitchesOf,
  settledOf,
  sidebarOpenOf,
  studioLinkViewOf,
  themeOnViewOf,
  toastCloseLabel,
  viewPreferenceOf,
  writeQueue,
} from './preferences.ts'
import { RouteLink } from './RouteLink.tsx'
import { refusalMessageOf } from './refusals.ts'
import {
  addressOf,
  revertAddressAfterFailedSave,
  routeToFeedback,
  routeToList,
  routeToUpgrade,
  routeWithControl,
  routeWithoutPreferences,
  useRoute,
} from './route.ts'
import { Sidebar } from './Sidebar.tsx'
import { SignedOut, SiteFooter, SiteHeader } from './SignedOut.tsx'
import {
  currencySavedNotice,
  noChannelText,
  noFreeSlotText,
  preferencesResetNotice,
  proChannelSelectedEvent,
  resetPreferencesWarning,
  unpickWarning,
} from './settings.ts'
import { yearReportLinkText } from './sidebar.ts'
import {
  blockAddDeclinedEvent,
  blockAddedEvent,
  blockAddedTextOf,
  blockAddNeedsAuthenticationEvent,
  blockKeptText,
  blockRemovedEvent,
  blockRemovedTextOf,
  checkoutStartedEvent,
  portalOpenedEvent,
  proSectionOf,
  totalBlocksOf,
} from './subscribe.ts'
import {
  sidebarSupportLinkOf,
  supportOpenedEvent,
  supportPromptDismissedEvent,
  supportThanksOf,
} from './support.ts'
import { type ToastNotice, ToastShown } from './Toast.tsx'
import { applyTheme, pageStorage, storedTheme } from './theme.ts'
import {
  upgradeItemShownOf,
  upgradeLinkClickedEvent,
  upgradePromptDismissedEvent,
} from './upgrade-prompt.ts'
import { VideoList } from './VideoList.tsx'
import {
  type ListMark,
  markedVideoOf,
  routeAfterLostSwitches,
  type SummaryPlaceList,
} from './video-list.ts'
import { WhatsNewBanner } from './WhatsNewBanner.tsx'
import {
  bannerReleaseOf,
  markerAfterOpen,
  whatsNewBannerClosedEvent,
  whatsNewOpenedEvent,
  whatsNewOpenedFromBannerEvent,
} from './whats-new.ts'

const AdminFeedback = lazy(() =>
  import('./AdminFeedback.tsx').then((m) => ({ default: m.AdminFeedback })),
)
const AdminGrants = lazy(() =>
  import('./AdminGrants.tsx').then((m) => ({ default: m.AdminGrants })),
)
const Audience = lazy(() => import('./Audience.tsx').then((m) => ({ default: m.Audience })))
const Feedback = lazy(() => import('./Feedback.tsx').then((m) => ({ default: m.Feedback })))
const RetentionComparison = lazy(() =>
  import('./RetentionComparison.tsx').then((m) => ({ default: m.RetentionComparison })),
)
const Settings = lazy(() => import('./Settings.tsx').then((m) => ({ default: m.Settings })))
const SponsorReport = lazy(() =>
  import('./SponsorReport.tsx').then((m) => ({ default: m.SponsorReport })),
)
const Upgrade = lazy(() => import('./Upgrade.tsx').then((m) => ({ default: m.Upgrade })))
const VideoDetail = lazy(() =>
  import('./VideoDetail.tsx').then((m) => ({ default: m.VideoDetail })),
)
const WhatsNew = lazy(() => import('./WhatsNew.tsx').then((m) => ({ default: m.WhatsNew })))
const YearReport = lazy(() => import('./YearReport.tsx').then((m) => ({ default: m.YearReport })))

type Session =
  | { state: 'loading' }
  // The session read failed: the alert says why, and nothing waits on it.
  | { state: 'failed' }
  | { state: 'signed-out' }
  | { state: 'signed-in'; user: MeAnswer }

/**
 * The alert's text, and the action whose failure wrote it, such as `reset` or `disconnect:<channel>`,
 * so that action's success clears it. Null for any other writer.
 */
type Alert = { text: string; from: string | null }

const jsonPost = { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }

function assertAnswered(response: Response): void {
  if (!response.ok) throw new Error(`The API answered ${response.status}`)
}

async function readSession(): Promise<Session> {
  const response = await fetch('/api/me')
  if (response.status === 401) return { state: 'signed-out' }
  assertAnswered(response)
  return { state: 'signed-in', user: (await response.json()) as MeAnswer }
}

/** Starts a Google consent through one of the API's routes, which answers with Google's URL. */
async function goToGoogle(path: string): Promise<void> {
  const response = await fetch(path, jsonPost)
  assertAnswered(response)
  const { url } = (await response.json()) as ConsentStartAnswer
  window.location.assign(url)
}

async function readChannels(): Promise<ListedChannel[]> {
  const response = await fetch('/api/channels')
  assertAnswered(response)
  return ((await response.json()) as ChannelsAnswer).channels
}

async function readPreferences(): Promise<Preferences> {
  const response = await fetch('/api/me/preferences')
  assertAnswered(response)
  return (await response.json()) as PreferencesAnswer
}

async function readSupport(): Promise<SupportAnswer> {
  const response = await fetch('/api/me/support')
  assertAnswered(response)
  return (await response.json()) as SupportAnswer
}

async function readEntitlements(): Promise<EntitlementsAnswer> {
  const response = await fetch('/api/me/entitlements')
  assertAnswered(response)
  return (await response.json()) as EntitlementsAnswer
}

/**
 * Opens Stripe's Checkout for the user's Pro subscription, one block, as a Google consent opens.
 * Answers false, and opens nothing, for a user the API refuses because they already have one.
 */
async function startCheckout(plan: BillingPlan): Promise<boolean> {
  track(checkoutStartedEvent(plan))
  const response = await fetch('/api/me/checkout', {
    ...jsonPost,
    body: JSON.stringify({ plan }),
  })
  if (response.status === 409) return false
  assertAnswered(response)
  const { url } = (await response.json()) as CheckoutStartAnswer
  window.location.assign(url)
  return true
}

/**
 * Opens Stripe's Customer Portal for the user's subscription, as Checkout opens. The event goes
 * once the API has answered the Portal's URL, so a refused open is not counted.
 */
async function openPortal(): Promise<void> {
  const response = await fetch('/api/me/portal', jsonPost)
  assertAnswered(response)
  const { url } = (await response.json()) as PortalStartAnswer
  track(portalOpenedEvent)
  window.location.assign(url)
}

/**
 * What one more block costs, read from Stripe by the API, or the refusal of a user with no live
 * paid subscription, or with a change of the blocks pending.
 */
async function readBlockPreview(): Promise<BlockPreviewAnswer | RefusalAnswer> {
  const response = await fetch('/api/me/block-preview')
  if (response.status === 409) return (await response.json()) as RefusalAnswer
  assertAnswered(response)
  return (await response.json()) as BlockPreviewAnswer
}

/**
 * Adds the block the preview priced, by the count and the proration date it answered, so the card
 * is charged what the preview showed, or answers the API's refusal: 409 for a stale preview, 402
 * for a charge that did not go through.
 */
async function postBlock({
  blocks,
  prorationDate,
}: BlockPreviewAnswer): Promise<BlockAddAnswer | RefusalAnswer | PaymentActionRequiredAnswer> {
  const response = await fetch('/api/me/blocks', {
    ...jsonPost,
    body: JSON.stringify({ blocks, prorationDate } satisfies BlockAddRequest),
  })
  if (response.status === 409 || response.status === 402) {
    return (await response.json()) as RefusalAnswer | PaymentActionRequiredAnswer
  }
  assertAnswered(response)
  return (await response.json()) as BlockAddAnswer
}

/**
 * What `Alert.from` names a failed add, removal or keep of a block by. The three share it, since
 * one that goes through ends what the alert of another said: keeping the block, the advice to.
 */
const blockAlert = 'block'

/**
 * What one block less means, read by the API from Stripe and the user's picks, or the refusal of
 * one that takes no removal now (stillstats#23).
 */
async function readBlockRemoval(): Promise<BlockRemovalPreviewAnswer | RefusalAnswer> {
  const response = await fetch('/api/me/block-removal')
  if (response.status === 409) return (await response.json()) as RefusalAnswer
  assertAnswered(response)
  return (await response.json()) as BlockRemovalPreviewAnswer
}

/**
 * Removes a block at the period end, by the count the preview answered, with the channels the user
 * chose to leave then, and answers the changed entitlements or the API's refusal.
 */
async function postBlockRemoval(
  blocks: number,
  leaving: string[],
): Promise<EntitlementsAnswer | RefusalAnswer> {
  const response = await fetch('/api/me/block-removal', {
    ...jsonPost,
    body: JSON.stringify({ blocks, leaving }),
  })
  if (response.status === 409) return (await response.json()) as RefusalAnswer
  assertAnswered(response)
  return (await response.json()) as EntitlementsAnswer
}

/** Undoes the pending block removal, and answers the changed entitlements or the refusal. */
async function deleteBlockRemoval(): Promise<EntitlementsAnswer | RefusalAnswer> {
  const response = await fetch('/api/me/block-removal', { method: 'DELETE' })
  if (response.status === 409) return (await response.json()) as RefusalAnswer
  assertAnswered(response)
  return (await response.json()) as EntitlementsAnswer
}

/**
 * Picks the channel for one of the user's Pro slots, or with DELETE takes it out, and answers the
 * changed entitlements, or the refusal of a pick with no free slot, which the alert explains.
 */
async function changeProPick(
  channelId: string,
  method: 'PUT' | 'DELETE',
): Promise<EntitlementsAnswer | RefusalAnswer> {
  const response = await fetch(`/api/channels/${channelId}/pro-pick`, { method })
  if (response.status === 409) return (await response.json()) as RefusalAnswer
  assertAnswered(response)
  return (await response.json()) as EntitlementsAnswer
}

/** What `Alert.from` names a failed pick or unpick of the channel by. */
const proPickAlertOf = (channelId: string) => `pro-pick:${channelId}`

async function savePreferences(change: PreferencesUpdate): Promise<void> {
  const response = await fetch('/api/me/preferences', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(change),
  })
  assertAnswered(response)
}

/**
 * Resets the saved preferences and answers what the server then holds. The server has saved the
 * reset once the status lands, so a body lost after it is not a failed reset: the preferences are
 * read again, and with that read failed too, `fallback` answers what the server saved, so no
 * warning is needed (stillstats#638). The reset is never sent twice.
 */
async function clearPreferences(fallback: () => PreferencesAnswer): Promise<PreferencesAnswer> {
  const response = await fetch('/api/me/preferences', { method: 'DELETE' })
  assertAnswered(response)
  try {
    return (await response.json()) as PreferencesAnswer
  } catch {
    return readPreferences().catch(fallback)
  }
}

async function readSavedLayouts(): Promise<SavedLayout[]> {
  const response = await fetch('/api/me/layouts')
  assertAnswered(response)
  return ((await response.json()) as SavedLayoutsAnswer).layouts
}

function jsonRequest(method: 'POST' | 'PUT', body: unknown): RequestInit {
  return { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
}

/**
 * A saved layout's answer, or the 409 that refused it: `taken` for a name another of the creator's
 * holds, `full` for a creator who holds the most saved layouts already, which only a create meets.
 */
async function savedLayoutAnswerOf(response: Response): Promise<SavedLayout | 'taken' | 'full'> {
  if (response.status === 409) {
    const { error } = (await response.json()) as ErrorAnswer
    if (error === 'layout_name_taken') return 'taken'
    if (error === 'layout_limit_reached') return 'full'
  }
  assertAnswered(response)
  return (await response.json()) as SavedLayout
}

async function createSavedLayout(
  values: SavedLayoutCreate,
): Promise<SavedLayout | 'taken' | 'full'> {
  return savedLayoutAnswerOf(await fetch('/api/me/layouts', jsonRequest('POST', values)))
}

async function updateSavedLayout(
  id: string,
  values: SavedLayoutUpdate,
): Promise<SavedLayout | 'taken' | 'full'> {
  return savedLayoutAnswerOf(await fetch(`/api/me/layouts/${id}`, jsonRequest('PUT', values)))
}

/** Deletes the saved layout, answering the ones left. */
async function deleteSavedLayout(id: string): Promise<SavedLayout[]> {
  const response = await fetch(`/api/me/layouts/${id}`, { method: 'DELETE' })
  assertAnswered(response)
  return ((await response.json()) as SavedLayoutsAnswer).layouts
}

/** The list with `updated` in the place of the saved layout it replaces. */
function withSavedLayout(list: SavedLayout[] | null, updated: SavedLayout): SavedLayout[] {
  return (list ?? []).map((each) => (each.id === updated.id ? updated : each))
}

async function continueToGoogle(request: ConsentRequest): Promise<void> {
  track(continuedEvent(request))
  await goToGoogle(googleConsentPathOf(request))
}

// This screen carries the connection consent text, so its sign-in asks the API to take a user with
// no channel from Google sign-in straight on to Google's connect consent: on a first visit, this
// click is the last one before Google. On the upgrade screen's address it lands back there
// (creator-analytics#907).
async function signInWithGoogle(landing: ConsentLanding | undefined): Promise<void> {
  track(signInEvent)
  await goToGoogle(signInPathOf(landing))
}

/** What the creator still has to do when Google did not confirm that it removed the access. */
const unconfirmedRevoke =
  "Google did not confirm that it removed Stillstats's access, so remove it in your Google Account settings."

const disconnectWarning =
  "Disconnect this channel? Stillstats revokes its access and deletes its copy of the channel's data within 24 hours. Nothing on YouTube changes."

/**
 * Disconnects the channel, and answers its message: what the creator still has to do, if anything,
 * and whether that asks them to act.
 */
async function disconnectChannel(channelId: string): Promise<{ text: string; asksToAct: boolean }> {
  const response = await fetch(`/api/channels/${channelId}/disconnect`, jsonPost)
  assertAnswered(response)
  const { revokedAtGoogle } = (await response.json()) as DisconnectAnswer
  const disconnected =
    "The channel is disconnected. Stillstats's copy of its data is deleted within 24 hours. The channel on YouTube is unchanged."
  return revokedAtGoogle
    ? { text: disconnected, asksToAct: false }
    : {
        text: `${disconnected} ${unconfirmedRevoke}`,
        asksToAct: true,
      }
}

/** What `Alert.from` names a failed disconnect of the channel by. */
const disconnectAlertOf = (channelId: string) => `disconnect:${channelId}`

/** What `Alert.from` names a failed "Reset preferences" by. */
const resetAlert = 'reset'

const deleteUserWarning =
  'Delete yourself from Stillstats? It signs you out, revokes its access to each of your channels and deletes its copy of their data within 24 hours. Nothing on YouTube changes.'

/** Deletes the user, and answers what the creator still has to do, if anything. */
async function deleteUser(): Promise<string> {
  const response = await fetch('/api/me', { method: 'DELETE' })
  assertAnswered(response)
  const { revokedAtGoogle } = (await response.json()) as DeleteMeAnswer
  const deleted =
    "You are deleted from Stillstats. Its copy of your channels' data is deleted within 24 hours. Your channels on YouTube are unchanged."
  return revokedAtGoogle ? deleted : `${deleted} ${unconfirmedRevoke}`
}

/** How long "Sign out" waits for the save of edit mode's draft, in milliseconds. */
const signOutSaveWait = 3000

/** Resolves once `work` does, or after `wait` milliseconds. */
async function settledWithin(work: Promise<unknown>, wait: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const waited = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, wait)
  })
  await Promise.race([work, waited]).finally(() => clearTimeout(timer))
}

/** An edited layout whose save has started, and whether that save landed. */
interface SavingEdit {
  layout: Layout
  landed: boolean
}

/** One stay in edit mode, from its start to its end. */
interface EditSession {
  /**
   * The layout on view when edit mode started, or the draft last saved since with edit mode kept
   * (`saveDraft`); undefined when the creator held none.
   */
  startedFrom: Layout | undefined
  /**
   * An earlier session's edits this one started from while their save was out, or null. Until it
   * lands they count as this session's own, kept or undone.
   */
  inherited: SavingEdit | null
  /** Whether a save of its draft is on its way, meanwhile it takes no edit and no other save. */
  saving: boolean
}

export function App({
  landingMessage,
  clientSettings,
  initialBootstrap = null,
}: {
  landingMessage: string | null
  /** What the API answered at load, or null when it could not be read. */
  clientSettings: ClientSettingsAnswer | null
  /** Initial session/channel/preferences state embedded in `/app/*` HTML, or null when absent. */
  initialBootstrap?: AppBootstrap | null
}) {
  const signedInBootstrap = initialBootstrap?.signedIn ? initialBootstrap : null
  const [session, setSession] = useState<Session>(() =>
    initialBootstrap === null
      ? { state: 'loading' }
      : initialBootstrap.signedIn
        ? { state: 'signed-in', user: initialBootstrap.user }
        : { state: 'signed-out' },
  )
  // Null until the API answers, so no channel reads as none.
  const [channels, setChannels] = useState<ListedChannel[] | null>(
    () => signedInBootstrap?.channels ?? null,
  )
  // Its own value, not the error, so a landing message does not end the wait.
  const [channelsFailed, setChannelsFailed] = useState(false)
  const [saved, setSaved] = useState<Preferences | null>(
    () => signedInBootstrap?.preferences ?? null,
  )
  // Null until the API answers, and after a failed read, which shows no alert: support is optional,
  // and an alert over it would read as a broken product (ADR 0011).
  const [support, setSupport] = useState<SupportAnswer | null>(
    () => signedInBootstrap?.support ?? null,
  )
  // Null until the API answers, and after a failed read, which shows no alert, as support's: no
  // subscribe action shows until it lands.
  const [entitlements, setEntitlements] = useState<EntitlementsAnswer | null>(
    () => signedInBootstrap?.entitlements ?? null,
  )
  // The preview of a block removal whose chooser is open in Settings; null with it closed.
  const [removalPreview, setRemovalPreview] = useState<BlockRemovalPreviewAnswer | null>(null)
  // A block's add, removal or keep is under way, whose buttons wait for it (stillstats#56, E).
  const [blockChanging, setBlockChanging] = useState(false)
  const [openingCheckout, setOpeningCheckout] = useState(false)
  // Whether the first read of the preferences has landed or failed. Not `saved`, which a change
  // made before the read sets, while the server's switches are still unknown.
  const [preferencesRead, setPreferencesRead] = useState(() => signedInBootstrap !== null)
  // The values the server last confirmed, which a failed save goes back to.
  const confirmed = useRef<Preferences>(signedInBootstrap?.preferences ?? {})
  const [confirmedSaved, setConfirmedSaved] = useState<Preferences>(() => confirmed.current)
  const [confirmedNow] = useState(() => () => confirmed.current)
  // Whether a reset has succeeded since the screen opened, so a first read that lands after it,
  // with the values the server held before it, puts none of them back.
  const resetSinceOpened = useRef(false)
  // Whether the server's preferences are known: their read landed, or a reset cleared them. A
  // failed read leaves them unknown. Until then the page keeps the theme the head script drew from
  // the browser's copy at load, and shows no "Upgrade" item, whose dismissal lives only in them
  // (creator-analytics#907).
  const [themeAtLoad] = useState(() => storedTheme(pageStorage))
  const [serverPreferencesKnown, setServerPreferencesKnown] = useState(
    () => signedInBootstrap !== null,
  )
  const theme = themeOnViewOf(saved, serverPreferencesKnown, themeAtLoad)
  const [writePreferences] = useState(writeQueue)
  // One function for the app's life, so an effect that waits on it does not run again on each save.
  const [settled] = useState(() => settledOf(writePreferences))
  const [saves] = useState(saveTracker)
  // The channels a Disconnect has succeeded for, whose later Disconnect failures are untrue.
  const disconnected = useRef(new Set<string>())
  const [error, setError] = useState<Alert | null>(
    landingMessage === null ? null : { text: landingMessage, from: null },
  )
  /** Clears the alert if `from`'s own failure wrote it, as a success of that action makes it untrue. */
  const clearAlertFrom = (from: string) =>
    setError((current) => (current?.from === from ? null : current))
  // A success's toast: a reset, a disconnect or a saved currency. Its number starts the wait over
  // for a later one, and a message that asks the creator to act stays until its close.
  const [successToast, setSuccessToast] = useState<{
    id: number
    text: string
    asksToAct: boolean
  } | null>(null)
  const toastCount = useRef(0)
  const showSuccess = useCallback((text: string, asksToAct = false) => {
    toastCount.current += 1
    setSuccessToast({ id: toastCount.current, text, asksToAct })
  }, [])
  // The message after "Delete me", which signs the user out and shows on the signed-out screen.
  const [signedOutNotice, setSignedOutNotice] = useState<string | null>(null)
  const [failedSave, setFailedSave] = useState<FailedSave | null>(null)
  const [consentRequest, setConsentRequest] = useState<ConsentRequest | null>(null)
  // The consent screen on view when a wait ends, which a Cancel may have closed meanwhile.
  const consentOnView = useRef(consentRequest)
  consentOnView.current = consentRequest
  // What the video list shows, which the summary's place draws in a window after publish, and the
  // video whose list row is hovered or whose launch chart line is selected: the list is the chart's
  // legend, so the two share it. A mark from either surface replaces the other's, but a clear from
  // one surface ends only a mark that surface made, so a row's pointer leave keeps the chart's
  // selection and the plot's blur keeps a hovered row's mark.
  const [summaryPlaceList, setSummaryPlaceList] = useState<SummaryPlaceList>({ kind: 'reading' })
  const [mark, setMark] = useState<ListMark | null>(null)
  const markedVideoId = markedVideoOf(mark, summaryPlaceList)
  const markedBy = markedVideoId === null ? null : (mark?.by ?? null)
  const markVideoBy = (by: ListMark['by']) => (videoId: string | null) =>
    setMark((last) =>
      videoId !== null ? { videoId, list: summaryPlaceList, by } : last?.by === by ? null : last,
    )
  const opener = useRef<HTMLElement | null>(null)
  // The layout dialog (stillstats#128), and the control focus goes back to once it closes: the
  // "Layout" item that opened it, or the header's Menu button, as the Menu's item hides with its
  // panel.
  const [layoutDialogOpen, setLayoutDialogOpen] = useState(false)
  const layoutReturnFocus = useRef<HTMLElement | null>(null)
  // The creator's saved layouts (stillstats#131), null until their read lands and none when it
  // failed, kept from each write's answer; and whether the name dialog of "Save as new layout" is
  // open. A failed write's notice takes a number of its own, below every save's, for its toast.
  const [savedLayouts, setSavedLayouts] = useState<SavedLayout[] | null>(null)
  const [savingAsNew, setSavingAsNew] = useState(false)
  const layoutWriteFailures = useRef(0)
  // Whether the edit session on view is saving its draft (`EditSession.saving`), which disables the
  // bar's saves. The session's own flag stops a second press before React draws.
  const [layoutSaving, setLayoutSaving] = useState(false)
  // "Save layout" from two edit sessions, the first still on its way, lands in the order pressed.
  const [writeSavedLayout] = useState(writeQueue)
  const saveAsNewButton = useRef<HTMLElement | null>(null)
  // Edit mode (stillstats#129): the draft of the layout the creator edits, null outside it; the
  // sentence its live region says; and the card focus goes to after each edit, its key or null for
  // "Add card", with the number of the request, which the grid or the bar takes once.
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null)
  const [editAnnouncement, setEditAnnouncement] = useState('')
  const [editFocus, setEditFocus] = useState<{ key: string | null; request: number }>({
    key: null,
    request: 0,
  })
  const editFocusTaken = useRef(0)
  // The edit session on view, null outside edit mode (stillstats#171).
  const editSession = useRef<EditSession | null>(null)
  // The last edited layout whose save is still on its way, with no reset asked for since.
  const savingEdit = useRef<SavingEdit | null>(null)
  // The draft an apply in edit mode took off the page, held until the apply's save settles, so a
  // failed one brings it back (stillstats#185). None once the creator leaves the summary or starts
  // edit mode again.
  const replacedDraft = useRef<{ draft: EditDraft; session: EditSession } | null>(null)
  const editInstructionsId = useId()
  // The channel screen's visually hidden heading, where focus goes once a pick from the first-run
  // choice or "Choose default layout" takes the pressed button off the page (stillstats#132).
  const channelHeading = useRef<HTMLHeadingElement>(null)
  // The channel screen's controls bar, which the video list's heading rows sit under.
  const controlsBar = useRef<HTMLDivElement>(null)
  // The session on view, which a successful Sign out or Delete me ends. A failure writes its alert
  // only while the session that started its request lasts, so none reaches the signed-out screen.
  const sessionNumber = useRef(0)
  const alertOnFailure = useCallback((from: string | null = null) => {
    const started = sessionNumber.current
    return (reason: unknown) => {
      if (sessionNumber.current === started) setError({ text: String(reason), from })
    }
  }, [])
  // The turns the reads and changes of the user's Pro state took, and the state on view with the turn
  // it came from, so a read that lands after a later state, or after a change, is dropped.
  const proTurns = useRef<{ taken: number; shown: number; answer: EntitlementsAnswer | null }>({
    taken: 0,
    shown: 0,
    answer: null,
  })
  /** Marks a change to the user's Pro state, which every read already under way is older than. */
  const proChanged = () => {
    proTurns.current.taken += 1
    proTurns.current.shown = proTurns.current.taken
  }
  /** Shows the Pro state a change answered. */
  const showEntitlements = (answer: EntitlementsAnswer) => {
    proChanged()
    proTurns.current.answer = answer
    setEntitlements(answer)
  }
  /**
   * Reads the Pro state and shows it, unless a later one is shown or the session has ended.
   * Answers the later of the two.
   */
  const refreshEntitlements = useCallback(async () => {
    const turns = proTurns.current
    turns.taken += 1
    const turn = turns.taken
    const started = sessionNumber.current
    const answer = await readEntitlements()
    if (turn < turns.shown) return turns.answer ?? answer
    if (sessionNumber.current === started) {
      turns.shown = turn
      turns.answer = answer
      setEntitlements(answer)
    }
    return answer
  }, [])
  // The last add, removal or keep of a block to go through or be refused, whose alert alone shows.
  const blockOutcome = useRef(0)
  /** Clears the alert of an earlier refusal, one still waiting for its read included. */
  const blockChangeAccepted = () => {
    blockOutcome.current += 1
    clearAlertFrom(blockAlert)
  }
  /** Starts an action, whose failure shows in the alert while the session that started it lasts. */
  function start(action: () => Promise<void>, from: string | null = null) {
    const showError = alertOnFailure(from)
    action().catch(showError)
  }
  /**
   * Starts a block's add, removal or keep, with its buttons disabled until it lands. A second
   * request would be refused by the API once the first lands, `removal_pending`, `no_removal` or
   * `blocks_changed`, and its alert would read as a failure of the change that went through.
   */
  function startBlockChange(action: () => Promise<void>, from: string) {
    setBlockChanging(true)
    start(() => action().finally(() => setBlockChanging(false)), from)
  }
  // Whether Retention's phone layout is on (stillstats#576), below 40rem alone.
  const phoneRetention = flagOf(clientSettings, 'release_phone_retention')
  // Whether the phone controls bar layout is on (stillstats#570).
  const phoneControls = flagOf(clientSettings, 'release_phone_controls')
  // Before useRoute, whose read of the address drops the parameter, so a reload thanks no one twice.
  const [supportThanks] = useState(() => supportThanksOf(window.location.search))
  const [route, navigate] = useRoute()
  const selected = channels && selectedChannelOf(channels, route)
  // A channel screen waits for the preferences read too, so its chart never draws the default mode
  // and then jumps to the saved one, and the list never resets an address sort by the default
  // column switches.
  const channelOnView = preferencesRead ? selected : null
  // Meanwhile it holds its place. A failed read of the channels ends the wait; a failed read of
  // the preferences ends it with the defaults.
  const channelWaiting = !channelsFailed && (channels === null || !preferencesRead)
  const screenShown = channelOnView || channelWaiting
  // Beside every screen of a creator with a channel, and while the channels are read, so the
  // layout does not jump once they land.
  const sidebarShown = channels === null ? !channelsFailed : channels.length > 0
  // Where the sidebar is a column, from 48rem on a window tall enough for its rows, it holds the
  // wordmark, the picker and the account menu, so the header goes. While the session is read the
  // column holds its place from the first paint, as nothing says yet who the visitor is, so the
  // wordmark and the avatar hold still when a creator with a channel lands (creator-analytics#507);
  // below the column the header holds it, and its Menu holds the sidebar's items, as the sidebar
  // renders nothing there (creator-analytics#891).
  const sidebarColumn = useSidebarColumn()
  const editOffered = useEditOffered(sidebarColumn && sidebarOpenOf(saved ?? {}))
  const sessionReadBesideColumn = session.state === 'loading' && sidebarColumn
  const headerShown =
    (session.state === 'loading' && !sidebarColumn) ||
    (session.state === 'signed-in' && !(sidebarShown && sidebarColumn))
  const sidebarSupportLink = sidebarSupportLinkOf(support, saved ?? {})
  // The switches that lead Audience and Retention into the sidebar and the Menu, both off in Revenue
  // only (stillstats#101, stillstats#125), the metric set the controls bar reads, and the view the
  // "Get more views" event reports. The last two are Everything's until the preferences read lands.
  // In edit mode the whole app shows the draft at once (stillstats#129): the summary, the list's
  // columns, the nav and the layout dialog's mark read the draft's layout, and nothing is saved
  // until "Done".
  const shownSaved = useMemo(
    () => (editDraft ? { ...(saved ?? {}), layout: editDraft.layout } : (saved ?? {})),
    [saved, editDraft],
  )
  // The layout is a guess while the first preferences read is out, unless a reset or an apply has
  // set one meanwhile, so the nav, the layout dialog and the screens' places name none (stillstats#107).
  const layoutKnown = preferencesRead || serverPreferencesKnown || shownSaved.layout !== undefined
  const screenSwitches = layoutKnown ? screenSwitchesOf(shownSaved) : null
  const metrics = metricSetOf(shownSaved)
  const studioLinkView = studioLinkViewOf(shownSaved)
  const shownChannelId = channelOnView ? channelOnView.id : null
  // Whether the channel on view is offered a purchase: not until the entitlements answer lands.
  const canUpgrade = upgradeOfferedFor(entitlements, shownChannelId)
  // The sidebar's "Upgrade" item, for the channel on view: its owner's while it is free, Pro
  // is offered and no granted slot is free, until the item is hidden (creator-analytics#907). Its dismissal lives
  // only in the preferences, unlike the support prompt's, which the support answer carries too, so
  // it waits for the server's preferences, and a failed read keeps it hidden for the visit.
  const knownPreferences = serverPreferencesKnown ? (saved ?? {}) : null
  const sidebarUpgradeRoute =
    knownPreferences !== null && upgradeItemShownOf(canUpgrade, knownPreferences)
      ? routeToUpgrade(route)
      : null
  // The days a custom range can cover on the channel screen and the Audience screen, from the last
  // answer of the summary, of the video list, which is read in every window, of the Audience
  // screen, or of a video's detail screen (stillstats#398). They are the channel's own, so another
  // channel's are dropped.
  const [channelBounds, takeListBounds] = useChannelBounds(shownChannelId)
  // Whether the channel screen's bounds can still land: not once the list's read was refused.
  const boundsReading = summaryPlaceList.kind !== 'none'
  const address = addressOf(route)
  const failedSaveOnView = failedSaveOn(failedSave, address)
  // Dropped for good once the address changes, so a return to it shows none.
  const [lastAddress, setLastAddress] = useState(address)
  if (lastAddress !== address) {
    setLastAddress(address)
    setFailedSave(failedSaveOnView)
  }
  // The route on view when a save fails, which can come after the screen it was made on.
  const routeOnView = useRef(route)
  routeOnView.current = route

  // The theme on view, on the page's root and in the browser's copy, which the head script reads
  // at the next load: a change shows at once, before its save lands, and a failed save, the read
  // landing and a reset each move it as they move the saved preferences.
  useEffect(() => applyTheme(theme, document.documentElement, pageStorage), [theme])

  useEffect(() => {
    if (initialBootstrap !== null) return
    // Before any session, so its failure always shows.
    readSession().then(setSession, (reason: unknown) => {
      setSession({ state: 'failed' })
      setError({ text: String(reason), from: null })
    })
  }, [initialBootstrap])

  useEffect(() => {
    if (session.state !== 'signed-in') return
    if (signedInBootstrap !== null && sessionNumber.current === 0) {
      // Initial bootstrap already populated channels, preferences, support, and entitlements from
      // local Postgres. If any channel lacked a cached YouTube snippet, refresh titles in the
      // background without blocking the screen's data reads.
      if (signedInBootstrap.channelsNeedNames) {
        const started = sessionNumber.current
        readChannels().then(
          (named) => {
            if (sessionNumber.current === started) setChannels(named)
          },
          () => {},
        )
      }
      // The saved layouts are not in the bootstrap, so they are read here as on any other session:
      // only the layout dialog and edit mode's save wait on them, never the first data.
      const showLayoutsError = alertOnFailure()
      readSavedLayouts().then(setSavedLayouts, (reason: unknown) => {
        showLayoutsError(reason)
        setSavedLayouts([])
      })
      return
    }
    const showError = alertOnFailure()
    readChannels().then(setChannels, (reason: unknown) => {
      setChannelsFailed(true)
      showError(reason)
    })
    readSupport().then(setSupport, () => setSupport(null))
    refreshEntitlements().catch(() => setEntitlements(null))
    readSavedLayouts().then(setSavedLayouts, (reason: unknown) => {
      showError(reason)
      setSavedLayouts([])
    })
    readPreferences().then(
      (read) => {
        const reset = resetSinceOpened.current
        confirmed.current = preferencesAfterRead(read, confirmed.current, reset)
        setConfirmedSaved(confirmed.current)
        setSaved((current) => preferencesAfterRead(read, current, reset))
        setServerPreferencesKnown(true)
        setPreferencesRead(true)
      },
      (reason: unknown) => {
        showError(reason)
        setSaved((current) => current ?? {})
        setPreferencesRead(true)
      },
    )
  }, [session.state, alertOnFailure, refreshEntitlements, signedInBootstrap])

  // The change shows at once; the save goes on behind it. A failed save puts the values it changed
  // back, in the saved preferences and the address, so the screen never shows a choice the server
  // does not hold, and says so.
  const preferences = useMemo(
    () => ({
      saved: saved ?? {},
      confirmed: confirmedSaved,
      confirmedNow,
      save(change: PreferencesUpdate): Promise<boolean> {
        setSaved((current) => ({ ...current, ...change }))
        const id = saves.started(change)
        return writePreferences(() => savePreferences(change)).then(
          () => {
            confirmed.current = { ...confirmed.current, ...change }
            setConfirmedSaved(confirmed.current)
            setFailedSave((failed) => failedSaveAfterSuccessOf(failed, change))
            if (change.currency !== undefined) showSuccess(currencySavedNotice)
            return true
          },
          () => {
            // A later save of the same keys holds the screen's values, so only the rest revert.
            const lost = saves.lostOf(id, change)
            if (Object.keys(lost).length === 0) return false
            setSaved((current) =>
              preferencesAfterFailedSave(current ?? {}, lost, confirmed.current),
            )
            setSuccessToast(null)
            // Outside the updater, which StrictMode runs twice: the revert navigates.
            const shownOn = revertAddressAfterFailedSave(
              routeOnView.current,
              lost,
              navigate,
              (route) => routeAfterLostSwitches(route, lost),
            )
            setFailedSave((failed) =>
              failedSaveAfterFailureOf(failed, { id, address: shownOn, lost }),
            )
            return false
          },
        )
      },
      settled,
    }),
    [saved, confirmedSaved, confirmedNow, writePreferences, settled, navigate, saves, showSuccess],
  )
  // What every screen reads: the preferences, with edit mode's draft as the layout while it lasts.
  const shownPreferences = useMemo(
    () => ({ ...preferences, saved: shownSaved, layoutKnown }),
    [preferences, shownSaved, layoutKnown],
  )

  function openConsentScreen(request: ConsentRequest) {
    track(openedEvent(request))
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setConsentRequest(request)
  }

  function giveRevenueConsent(channelId: string) {
    openConsentScreen({ consent: 'revenue', channelId })
  }

  function giveShownChannelRevenueConsent() {
    if (shownChannelId) giveRevenueConsent(shownChannelId)
  }

  // A tip opens Stripe's page in a new tab, whose return lands on Settings there, so this tab
  // reads the support answer again whenever it is on view again: once the webhook has recorded the
  // tip, the sidebar's item goes. A failed read keeps the answer on view, as the reset's does.
  useEffect(() => {
    if (session.state !== 'signed-in') return
    const readSupportWhenVisible = () => {
      if (document.visibilityState === 'visible') readSupport().then(setSupport, () => {})
    }
    document.addEventListener('visibilitychange', readSupportWhenVisible)
    return () => document.removeEventListener('visibilitychange', readSupportWhenVisible)
  }, [session.state])

  // A Cancel hands focus back to the button that opened the consent screen.
  useEffect(() => {
    if (consentRequest !== null) return
    opener.current?.focus()
    opener.current = null
  }, [consentRequest])

  async function disconnect(channelId: string) {
    track({ name: 'disconnect_channel_clicked' })
    if (!window.confirm(disconnectWarning)) return
    const answer = await disconnectChannel(channelId).catch((reason: unknown) => {
      if (disconnected.current.has(channelId)) return null
      throw reason
    })
    if (answer !== null) {
      disconnected.current.add(channelId)
      clearAlertFrom(disconnectAlertOf(channelId))
      showSuccess(answer.text, answer.asksToAct)
    }
    setChannels(await readChannels())
    setRemovalPreview(null)
    await refreshEntitlements().catch(() => {})
    // Any failure that passed the set check before the add has written its alert by now.
    clearAlertFrom(disconnectAlertOf(channelId))
  }

  /**
   * Picks the channel, and redraws Settings from the answer. An accepted pick sends
   * `pro_channel_selected` with the user's blocks, paid and granted; a refused one shows why in
   * the alert.
   */
  async function pickChannel(channelId: string) {
    const showError = alertOnFailure(proPickAlertOf(channelId))
    const answer = await changeProPick(channelId, 'PUT')
    if ('refusal' in answer) {
      showError(refusalMessageOf(answer, 'Pro', { no_free_slot: noFreeSlotText }))
      return
    }
    clearAlertFrom(proPickAlertOf(channelId))
    showEntitlements(answer)
    track(proChannelSelectedEvent(totalBlocksOf(answer)))
  }

  /**
   * Takes the channel out of Pro once the user confirms, and redraws Settings from the answer. An
   * accepted unpick sends `pro_channel_unselected` with the user's blocks, as a pick does.
   */
  async function unpickChannel(channelId: string) {
    if (!window.confirm(unpickWarning)) return
    const answer = await changeProPick(channelId, 'DELETE')
    if ('refusal' in answer) throw new Error(`The API refused the unpick: ${answer.refusal}`)
    clearAlertFrom(proPickAlertOf(channelId))
    showEntitlements(answer)
    track({ name: 'pro_channel_unselected', blocks: totalBlocksOf(answer) })
  }

  /**
   * Opens Checkout. A user who already has Pro, whose payment landed after this screen was read, is
   * charged no second time: the screen reads what is true now and says no error (stillstats#645).
   * The subscribe buttons stay disabled until the browser leaves for Stripe, since a second press
   * opens another Checkout and closes the one the browser is on its way to.
   */
  async function subscribe(plan: BillingPlan) {
    setOpeningCheckout(true)
    const enable = () => setOpeningCheckout(false)
    let opened = false
    try {
      opened = await startCheckout(plan)
      if (!opened) await refreshEntitlements()
    } finally {
      // As the page is left, since Back can restore it from the back/forward cache as it was then.
      if (opened) window.addEventListener('pagehide', enable, { once: true })
      else enable()
    }
  }

  /**
   * Redraws Settings from a fresh read once a block's add, removal or keep is refused, since what
   * refused it often happened in another tab, and shows why in the alert, in the text that fits what
   * the user holds now. A read that fails leaves the screen as it is. A later add, removal or keep
   * that lands during the read has its own outcome to show, so this one's reason is dropped.
   */
  async function refuseBlockChange(
    answer: RefusalAnswer,
    textsOf: BlockRefusalTextsOf,
    showError: (reason: unknown) => void,
  ) {
    blockOutcome.current += 1
    const outcome = blockOutcome.current
    const held = await refreshEntitlements().catch(() => null)
    if (blockOutcome.current !== outcome) return
    showError(refusalMessageOf(answer, 'Pro', textsOf(held)))
  }

  /**
   * Adds a block once the user confirms the price and the prorated charge Stripe gave, in the
   * question Settings passes, which loads with it, then
   * redraws Settings with the new slots, raises a toast and sends `block_added` with the blocks
   * after it. A payment the bank asks the user to authenticate sends
   * `block_add_needs_authentication` and goes to Stripe's page for it, as Checkout does, and the
   * block arrives once they pay. A declined card sends `block_add_declined`; both carry the blocks
   * the add tried to reach. A cancel, or any other refusal, which the alert explains
   * (`refuseBlockChange`), sends nothing.
   */
  async function addBlock(
    questionOf: (preview: BlockPreviewAnswer) => string,
    textsOf: BlockRefusalTextsOf,
  ) {
    const showError = alertOnFailure(blockAlert)
    const preview = await readBlockPreview()
    if ('refusal' in preview) return refuseBlockChange(preview, textsOf, showError)
    if (!window.confirm(questionOf(preview))) return
    const added = await postBlock(preview)
    if ('url' in added) {
      track(blockAddNeedsAuthenticationEvent(preview.blocks))
      window.location.assign(added.url)
      return
    }
    if ('refusal' in added) {
      if (added.refusal === 'payment_declined') track(blockAddDeclinedEvent(preview.blocks))
      return refuseBlockChange(added, textsOf, showError)
    }
    blockChangeAccepted()
    proChanged()
    track(blockAddedEvent(added.blocks))
    const answer = await refreshEntitlements()
    // The toast says the slots the user now holds, a grant's included; the event, the paid blocks.
    showSuccess(blockAddedTextOf(totalBlocksOf(answer)))
  }

  /** Reads what one block less means and opens its chooser; a refusal shows why in the alert. */
  async function removeBlock(textsOf: BlockRefusalTextsOf) {
    const showError = alertOnFailure(blockAlert)
    const outcome = blockOutcome.current
    const preview = await readBlockRemoval()
    if ('refusal' in preview) return refuseBlockChange(preview, textsOf, showError)
    // An add refused meanwhile, for a declined card say, keeps its alert beside the chooser.
    if (blockOutcome.current === outcome) blockChangeAccepted()
    setRemovalPreview(preview)
  }

  /**
   * Removes the block with the channels the user chose, then closes the chooser, redraws Settings
   * from the answer, raises a toast and sends `block_removed` with the paid blocks once it takes
   * effect. A refusal shows why in the alert, closes the chooser, redraws from a fresh read and
   * sends nothing.
   */
  async function confirmRemoval(leaving: string[], textsOf: BlockRefusalTextsOf) {
    const preview = removalPreview
    if (!preview) return
    const showError = alertOnFailure(blockAlert)
    const answer = await postBlockRemoval(preview.blocks, leaving)
    setRemovalPreview(null)
    if ('refusal' in answer) return refuseBlockChange(answer, textsOf, showError)
    blockChangeAccepted()
    showEntitlements(answer)
    track(blockRemovedEvent(preview.blocks))
    showSuccess(blockRemovedTextOf(preview.periodEnd))
  }

  /**
   * Undoes the pending removal, redraws Settings from the answer, raises a toast and sends
   * `block_removal_kept` with the paid blocks the user keeps. A refusal sends nothing.
   */
  async function keepBlock(textsOf: BlockRefusalTextsOf) {
    const showError = alertOnFailure(blockAlert)
    const answer = await deleteBlockRemoval()
    if ('refusal' in answer) return refuseBlockChange(answer, textsOf, showError)
    blockChangeAccepted()
    showEntitlements(answer)
    track({ name: 'block_removal_kept', blocks: answer.blocks })
    showSuccess(blockKeptText)
  }

  async function deleteYourself() {
    track({ name: 'delete_user_clicked' })
    if (!window.confirm(deleteUserWarning)) return
    const notice = await deleteUser()
    dropDraft()
    clearToasts()
    // The alert of a failed try belongs to the session that has just ended, as the toasts do.
    setError(null)
    sessionNumber.current += 1
    setChannels([])
    setSession({ state: 'signed-out' })
    setSignedOutNotice(notice)
  }

  async function resetPreferences() {
    if (!window.confirm(resetPreferencesWarning)) return
    // The reset replaces the edits whose save is still out, so an edit session started from here on
    // does not hold them as its own to save again (stillstats#171).
    savingEdit.current = null
    const mark = saves.count()
    // The server answers a reset with a copy of the Everything layout (stillstats#126), and the
    // comparison switch and the chart grouping at their defaults (stillstats#245). Once the status
    // lands, the server has saved the reset, and with neither its answer nor a follow-up read to go
    // by, Everything here is what the server saved, so no warning is needed (stillstats#638).
    const afterReset = await writePreferences(() =>
      clearPreferences(() => preferencesAnswerOf({ layout: appliedCopyOf('everything') })),
    )
    clearAlertFrom(resetAlert)
    resetSinceOpened.current = true
    confirmed.current = afterReset
    setConfirmedSaved(afterReset)
    setServerPreferencesKnown(true)
    // A change made while the reset ran stays: its save queued behind the reset's, so the server
    // holds it once that lands, and its own failure puts the default back.
    setSaved((current) => ({ ...afterReset, ...saves.changedSince(mark, current ?? {}) }))
    // The reset cleared the support prompt's dismissal too, so the support answer is read again for
    // the sidebar's item. A failed read keeps the answer on view and shows no alert, as support is
    // optional, and dropping it would hide the Settings screen's support section as well.
    readSupport().then(setSupport, () => {})
    setFailedSave(null)
    // The address's values would otherwise win over the defaults the confirmation promised. The
    // route on view, not the Settings screen's, as the creator may have left it while the reset ran.
    navigate(routeWithoutPreferences(routeOnView.current), { replace: true })
    track(preferencesResetEvent)
    showSuccess(preferencesResetNotice)
  }

  // Once the preferences read lands, so a marker the server holds is known first, and never on the
  // screen it opens. Its release is null for no banner.
  const bannerRelease =
    session.state === 'signed-in' && preferencesRead && !route.whatsNew
      ? bannerReleaseOf(newestHighlight, saved?.whatsNewMarker, session.user.createdAt)
      : null

  // "What's new" on view, by any path (the sidebar, the header's Menu, the banner or the address),
  // moves the marker to the newest highlighted release, so the banner goes. Not before the
  // preferences read lands, whose marker may already be there or past it, and never back.
  const markerToSave =
    session.state === 'signed-in' && preferencesRead && route.whatsNew
      ? markerAfterOpen(newestHighlight, saved?.whatsNewMarker)
      : undefined
  // Once per visit to the screen: a failed save puts the old marker back, and a second try then
  // would follow every failure with another.
  const markerSent = useRef<string | null>(null)
  const whatsNewOnView = route.whatsNew === true
  useEffect(() => {
    if (!whatsNewOnView) markerSent.current = null
  }, [whatsNewOnView])
  const { save: savePreference } = preferences
  useEffect(() => {
    if (markerToSave === undefined || markerSent.current === markerToSave) return
    markerSent.current = markerToSave
    savePreference({ whatsNewMarker: markerToSave })
  }, [markerToSave, savePreference])

  // The banner goes at once, as the saved preferences now hold the marker; a failed save brings it
  // back with the failed save's notice.
  function closeBanner(release: string) {
    preferences.save({ whatsNewMarker: release })
    track(whatsNewBannerClosedEvent)
  }

  // The item goes at once, as the saved preferences now hold the dismissal; a failed save takes it
  // back with the failed save's notice.
  function hideSupport() {
    preferences.save({ supportPromptDismissed: true })
    track(supportPromptDismissedEvent)
  }

  // As the support item's: the item goes at once, and a failed save takes it back with the failed
  // save's notice.
  function hideUpgrade() {
    preferences.save({ upgradePromptDismissed: true })
    track(upgradePromptDismissedEvent)
  }

  function openLayoutDialog(returnTo: HTMLElement | null) {
    layoutReturnFocus.current = returnTo
    setLayoutDialogOpen(true)
  }

  // A confirmed apply in the layout dialog saves a copy of the built-in layout, so a later change
  // to the definition moves no creator's cards (stillstats#126), and sends `layout_applied`. It
  // writes the view beside it, as Settings' switch did, so the previous release's images, which read
  // the view, show the same choice. A failed save puts the layout back and says so, as any save does.
  // A saved layout is applied the same way (stillstats#131): a copy whose source is the saved
  // layout, so an edit changes the copy alone until "Save layout", with Everything's view, and
  // `layout_applied` says `saved`, never its name.
  function applyLayout(pick: LayoutPick) {
    const applied = appliedLayoutOf(pick)
    if (!applied) return
    // An apply in edit mode ends it, and the confirmed layout replaces the draft. A failed save
    // brings both back, as a failed "Done" keeps them.
    const session = editSession.current
    const replaced = editDraft && session ? { draft: editDraft, session } : null
    dropDraft()
    replacedDraft.current = replaced
    void preferences.save({ layout: applied.layout, view: applied.view }).then((landed) => {
      if (!replaced || replacedDraft.current !== replaced) return
      replacedDraft.current = null
      if (landed) return
      editSession.current = replaced.session
      setLayoutSaving(replaced.session.saving)
      setEditDraft(replaced.draft)
    })
    track(layoutAppliedEvent(pick.kind === 'builtIn' ? pick.key : 'saved'))
  }

  function appliedLayoutOf(pick: LayoutPick) {
    if (pick.kind === 'builtIn') {
      const key: BuiltInLayoutKey = pick.key
      return {
        layout: appliedCopyOf(key),
        view: key === 'revenue_only' ? ('revenue' as const) : ('everything' as const),
      }
    }
    const held = savedLayouts?.find((each) => each.id === pick.id)
    return held ? { layout: appliedSavedCopyOf(held), view: 'everything' as const } : undefined
  }

  // A failed write of a saved layout shows the failed save's notice, as a failed preference save
  // does, and changes nothing on view: the list and edit mode stay as they were.
  function showLayoutWriteFailure() {
    layoutWriteFailures.current -= 1
    const id = layoutWriteFailures.current
    setSuccessToast(null)
    setFailedSave((failed) =>
      failedSaveAfterFailureOf(failed, { id, address: addressOf(routeOnView.current), lost: {} }),
    )
  }

  // "Save as new layout" (stillstats#131) saves a copy of the draft, with no source, under the name
  // the name dialog asks, then ends edit mode as "Done" does, the current layout now from the new
  // saved layout, so a later "Save layout" updates it. A name already held answers back to the name
  // dialog. `layout_saved_as_new` goes once the API saved it, with no name.
  async function saveLayoutAsNew(name: string): Promise<LayoutNameAnswer> {
    const session = editSession.current
    if (!editDraft || !session) return 'done'
    const layout = savedLayoutBodyOf(editDraft.layout)
    const release = holdEdits(session)
    let created: SavedLayout | 'taken' | 'full'
    try {
      created = await createSavedLayout({ name, layout })
    } catch {
      showLayoutWriteFailure()
      return 'failed'
    } finally {
      release()
    }
    if (created === 'taken' || created === 'full') return created
    const { id } = created
    setSavedLayouts((list) => [...(list ?? []), created])
    // The latest render's, as edit mode's state may have moved while the save ran.
    if (editSession.current === session) {
      finishEditingNow.current(false, { ...layout, from: { saved: id } })
    }
    track(layoutSavedAsNewEvent)
    return 'done'
  }

  // "Save layout" (stillstats#131) updates the saved layout the current layout came from with the
  // draft's cards and switches, then ends edit mode as "Done" does. `layout_saved` goes once the
  // API saved it, with no name. A press while one is on its way does nothing.
  async function saveLayout(source: SavedLayout, draft: Readonly<Layout>) {
    const session = editSession.current
    if (!session || session.saving) return
    const release = holdEdits(session)
    try {
      let updated: SavedLayout | 'taken' | 'full'
      try {
        const layout = savedLayoutBodyOf(draft)
        updated = await writeSavedLayout(() => updateSavedLayout(source.id, { layout }))
      } catch {
        showLayoutWriteFailure()
        return
      }
      // Only a rename can be refused for its name, and only a create for the ceiling.
      if (updated === 'taken' || updated === 'full') return
      setSavedLayouts((list) => withSavedLayout(list, updated))
      if (editSession.current === session) finishEditingNow.current(true, draft)
      track(layoutSavedEvent)
    } finally {
      release()
    }
  }

  // "Rename" in the layout dialog (stillstats#131). No event.
  async function renameSavedLayout(id: string, name: string): Promise<LayoutNameAnswer> {
    let updated: SavedLayout | 'taken' | 'full'
    try {
      updated = await updateSavedLayout(id, { name })
    } catch {
      showLayoutWriteFailure()
      return 'failed'
    }
    if (updated === 'taken' || updated === 'full') return updated
    setSavedLayouts((list) => withSavedLayout(list, updated))
    return 'done'
  }

  // "Delete" in the layout dialog asks first (stillstats#131), as it cannot be undone. The current
  // layout stays as it is: one from a deleted saved layout shows no mark and no "Save layout". No
  // event.
  async function removeSavedLayout(layout: SavedLayout): Promise<boolean> {
    if (!window.confirm(deleteLayoutQuestionOf(layout.name))) return false
    try {
      setSavedLayouts(await deleteSavedLayout(layout.id))
      return true
    } catch {
      showLayoutWriteFailure()
      return false
    }
  }

  function requestEditFocus(key: string | null) {
    setEditFocus((last) => ({ key, request: last.request + 1 }))
  }

  // "Edit layout" in the layout dialog starts edit mode on the channel summary (stillstats#129),
  // so the creator edits where they look: from another screen it goes to the channel screen, and
  // from a window after publish, which draws no summary, to the last 28 days, as the Audience
  // screen's move does. Focus goes to the first card, or "Add card" with none. No event.
  // "Start blank" (stillstats#132) starts it on a draft of `from`, the blank layout, and the empty
  // grid's "Add card" outside edit mode starts it with a card of `add` added, focus on it.
  function startEditing({ from, add }: { from?: Layout; add?: CardType } = {}) {
    const list = routeToList(route)
    const onSummary = summaryShownFor(list.window)
      ? list
      : routeWithControl(list, { window: defaultVideoWindow })
    if (addressOf(onSummary) !== addressOf(route)) navigate(onSummary)
    const draft = editDraft ?? editDraftOf(from ?? shownSaved.layout ?? appliedCopyOf('everything'))
    if (!editDraft) {
      replacedDraft.current = null
      const edit = savingEdit.current
      editSession.current = {
        startedFrom: shownSaved.layout,
        inherited: edit && edit.layout === shownSaved.layout ? edit : null,
        saving: false,
      }
      setLayoutSaving(false)
    }
    if (add) {
      applyEdit(addedTo(draft, add))
      return
    }
    setEditDraft(draft)
    setEditAnnouncement('')
    requestEditFocus(draft.keys[0] ?? null)
  }

  // A pick from the first-run choice or "Choose default layout" (stillstats#132) applies the
  // built-in layout as the layout dialog's apply does, with no confirmation when there is no layout
  // on view to replace; then focus goes to the channel's heading, as the pressed button leaves the
  // page.
  function chooseLayout(key: BuiltInLayoutKey) {
    if (layoutReplaced && !window.confirm(applyLayoutQuestionOf(builtInLayoutNames[key]))) return
    applyLayout({ kind: 'builtIn', key })
    channelHeading.current?.focus()
  }

  // "Start blank" (stillstats#132) opens edit mode on an empty grid, saved only at "Done".
  function startBlank() {
    track(layoutStartBlankEvent)
    startEditing({ from: blankLayout() })
  }

  // The empty grid's "Add card" (stillstats#132) adds as the bar's does in edit mode, and outside it
  // starts edit mode with the card.
  function addCard(type: CardType) {
    if (editDraft) applyEdit(addedTo(editDraft, type))
    else startEditing({ add: type })
  }

  function applyEdit(edited: Edited) {
    if (editSession.current?.saving) return
    setEditDraft(edited.draft)
    setEditAnnouncement(edited.announcement)
    requestEditFocus(edited.focus)
  }

  // A drag in edit mode (stillstats#130) makes the draft the keys would: a drag on a card's handle
  // moves it on release, announced and focused as a key's move is; a drag on its edge sets its
  // width as the pointer travels, with nothing said and focus where it is, then announces the width
  // and focuses the card once, on release. A drag the browser takes away puts the width back,
  // saying nothing. No event, as for the keys.
  function editMove(index: number, to: number) {
    if (editDraft) applyEdit(movedTo(editDraft, index, to))
  }
  function editResize(index: number, width: number, done: boolean) {
    if (editSession.current?.saving) return
    if (done) {
      if (editDraft) applyEdit(resizedTo(editDraft, index, width))
      return
    }
    setEditDraft((current) => (current ? resizedTo(current, index, width).draft : current))
  }
  function editResizeCancel(index: number, startWidth: number) {
    setEditDraft((current) => (current ? resizedTo(current, index, startWidth).draft : current))
  }

  // A key on a focused card in edit mode: a move or a resize, which the browser does nothing else
  // with. No event.
  function editKey(index: number, event: KeyboardEvent<HTMLElement>) {
    const key = editKeyOf(event)
    if (!editDraft || !key) return
    event.preventDefault()
    applyEdit(
      key.kind === 'move'
        ? movedIn(editDraft, index, key.step)
        : resizedIn(editDraft, index, key.step),
    )
  }

  // Takes the edit session's write lock (stillstats#187): from here to the release it answers, the
  // session takes no edit and the bar no save. It is the session's own, so a save still on its way
  // from an earlier session holds up no later one. A lock already held stays its holder's.
  function holdEdits(session: EditSession): () => void {
    if (session.saving) return () => {}
    session.saving = true
    setLayoutSaving(true)
    return () => {
      session.saving = false
      if (editSession.current === session) setLayoutSaving(false)
    }
  }

  // Ends edit mode with nothing saved, as when the session it could be saved in has just ended.
  function dropDraft() {
    replacedDraft.current = null
    editSession.current = null
    setEditDraft(null)
    setEditAnnouncement('')
    setSavingAsNew(false)
  }

  // Whether edit mode's `layout` is a change to save: it differs from the layout edit mode started
  // from, so a draft nobody edited never saves over a stored layout that moved meanwhile, as a reset
  // or a failed apply moves it (stillstats#171). A first-run user holds no layout, so the Everything
  // they saw in edit mode is a change to keep. A failed read holds none either, but cannot tell that
  // user from one with a layout.
  function editedIn(session: EditSession, layout: Layout): boolean {
    const { startedFrom, inherited } = session
    if (inherited && !inherited.landed) return true
    if (startedFrom === undefined && serverPreferencesKnown && saved?.layout === undefined) {
      return true
    }
    return !sameLayout(layout, startedFrom ?? layoutOf({}))
  }

  // Saves the edited `layout` as the current layout, with the view beside it.
  async function saveEdited(layout: Layout): Promise<boolean> {
    const edit: SavingEdit = { layout, landed: false }
    savingEdit.current = edit
    edit.landed = await preferences.save({ layout, view: viewPreferenceOf({ layout }) })
    if (savingEdit.current === edit) savingEdit.current = null
    return edit.landed
  }

  // "Done" saves the draft as the current layout when it changed anything, or when the creator
  // held no layout, with the view beside it, as an apply does, under the edit-mode write lock, and
  // ends edit mode once the save lands; a failed save says so as any save does and keeps edit mode
  // and the draft, so "Done" can be pressed again. Focus goes back to the control that opened the
  // layout dialog. Leaving the channel summary, or a window narrowed, or the sidebar
  // opened, so that the grid has no 12 columns (stillstats#194), ends it at once with focus where
  // it is, and its failed save puts the layout back, as any save does. "Save layout" and "Save as
  // new layout" end it at once with `finished`, the draft they saved.
  async function finishEditing(returnFocus: boolean, finished?: Layout) {
    const draft = editDraft
    const session = editSession.current
    if (!draft || !session) return
    const layout = finished ?? draft.layout
    const changed =
      editedIn(session, layout) &&
      (saved?.layout === undefined || !sameLayout(layout, saved.layout))
    if (returnFocus && !finished && changed) {
      if (session.saving) return
      const release = holdEdits(session)
      const landed = await saveEdited(layout)
      release()
      if (!landed) return
      // The creator ended this session while its save was out, and may be in a later one, which
      // keeps its draft, its name dialog and its focus (stillstats#187). An apply that ended it has
      // no draft to bring back now, as this save holds it.
      if (editSession.current !== session) {
        if (replacedDraft.current?.session === session) replacedDraft.current = null
        return
      }
    }
    dropDraft()
    if (changed && !(returnFocus && !finished)) {
      void saveEdited(layout)
    }
    if (returnFocus) layoutReturnFocus.current?.focus()
  }
  // Saves the draft, when it is a change to save, before the page or the session goes, and keeps edit
  // mode on, as the way out may still be cancelled or fail. Answers whether nothing is left unsaved.
  // Edit mode takes no edit until the save lands, as for "Done".
  async function saveDraft(): Promise<boolean> {
    const session = editSession.current
    if (!editDraft || !session || !editedIn(session, editDraft.layout)) return true
    const { layout } = editDraft
    const release = holdEdits(session)
    const landed = await saveEdited(layout)
    if (landed) {
      session.startedFrom = layout
      session.inherited = null
    }
    release()
    return landed
  }

  // "Continue to Google" leaves the page, so a card's revenue consent in edit mode saves the draft
  // first (stillstats#172). A failed save closes the consent screen, back to edit mode and the
  // draft, where the toast says so, and a Cancel during the wait keeps the page.
  async function continueFromConsent(request: ConsentRequest) {
    if (editDraft) {
      const landed = await saveDraft()
      if (consentOnView.current !== request) return
      if (!landed) {
        setConsentRequest(null)
        return
      }
    }
    await continueToGoogle(request)
  }

  const finishEditingNow = useRef(finishEditing)
  finishEditingNow.current = finishEditing
  // Whether the channel screen, with its summary, is on view: the last branch of the screens below.
  const summaryOnView =
    session.state === 'signed-in' &&
    !route.settings &&
    !route.whatsNew &&
    !route.feedback &&
    !route.adminFeedback &&
    !route.adminGrants &&
    channels?.length !== 0 &&
    Boolean(screenShown) &&
    !route.upgrade &&
    !route.video &&
    !route.retention &&
    !route.audience &&
    !route.yearReport &&
    summaryShownFor(route.window)
  const editPossible = summaryOnView && editOffered
  const editEnds = editDraft !== null && !editPossible
  useEffect(() => {
    if (editEnds) finishEditingNow.current(false)
  }, [editEnds])
  useEffect(() => {
    if (!editPossible) replacedDraft.current = null
  }, [editPossible])
  // The saved layout "Save layout" updates: the one the draft came from, while the creator holds it.
  const layoutSource = editDraft
    ? savedLayoutSourceOf({ layout: editDraft.layout }, savedLayouts ?? [])
    : undefined
  // The first run (stillstats#132): a user whose known preferences hold no layout, outside edit mode.
  const firstRun = firstRunOf(saved, serverPreferencesKnown, editDraft !== null)
  // Whether applying a layout replaces one of cards: the layout on view, or edit mode's draft.
  const layoutReplaced = !firstRun && layoutOf(shownSaved).cards.length > 0
  const summaryStart: SummaryStart = {
    firstRun,
    editOffered,
    editing: editDraft !== null,
    onChoose: chooseLayout,
    onStartBlank: startBlank,
    onAdd: addCard,
  }
  const summaryEdit: SummaryEdit | undefined = editDraft
    ? {
        keys: editDraft.keys,
        count: editDraft.layout.cards.length,
        instructionsId: editInstructionsId,
        onKey: editKey,
        onRemove: (index) => applyEdit(removedFrom(editDraft, index)),
        onMove: editMove,
        onResize: editResize,
        onResizeCancel: editResizeCancel,
        focus: editFocus,
        focusTaken: editFocusTaken,
      }
    : undefined

  // The account menu's theme (creator-analytics#692) takes Settings' save, so the page changes at
  // once through the theme effect above, and a failed save's revert and notice are Settings' own.
  // No event, as from Settings (Nick, 2026-11-12).
  function changeTheme(chosen: Theme) {
    preferences.save({ theme: chosen })
  }

  // A toast belongs to the session it showed in, so none waits for the next sign-in.
  function clearToasts() {
    setFailedSave(null)
    setSuccessToast(null)
  }

  // "Sign out" in edit mode saves the draft first, while the session still lasts (stillstats#173). A
  // save that fails, or is still out after the wait, does not keep the creator signed in.
  async function signOut() {
    if (editDraft) await settledWithin(saveDraft(), signOutSaveWait)
    // A failed sign-out leaves the session cookie, so the signed-in screen stays with the alert.
    assertAnswered(await fetch('/api/auth/sign-out', jsonPost))
    dropDraft()
    clearToasts()
    setError(null)
    sessionNumber.current += 1
    setSession({ state: 'signed-out' })
  }

  // Not over a consent screen, which hides the view it is on. A failed save's toast comes before a
  // success's, which a failure clears.
  let toastNotice: ToastNotice | null = null
  if (session.state === 'signed-in' && consentRequest === null) {
    if (failedSaveOnView) {
      toastNotice = {
        key: `failed-${failedSaveOnView.id}`,
        text: failedSaveNotice,
        success: false,
        timed: true,
        onClose: () => setFailedSave(null),
      }
    } else if (successToast) {
      toastNotice = {
        key: `success-${successToast.id}`,
        text: successToast.text,
        success: true,
        timed: !successToast.asksToAct,
        onClose: () => setSuccessToast(null),
      }
    }
  }

  const signedOut = session.state === 'signed-out'
  const signedOutHeading = signedOutHeadingOf(landingOfRoute(route))
  const screen = (
    <main className={signedOut ? 'app app-signed-out' : 'app app-signed-in'}>
      {headerShown && (
        // Hidden, not unmounted, behind a consent screen, as the rest of the signed-in view is. It
        // shows while the session is read below the column, with no email yet. It never shows
        // beside the column, so for a creator with a channel its Menu holds the sidebar's items.
        <Header
          email={session.state === 'signed-in' ? session.user.email : null}
          channels={channels}
          selected={selected}
          route={route}
          navigate={navigate}
          onSignOut={() => start(signOut)}
          clientSettings={clientSettings}
          hidden={consentRequest !== null}
          theme={theme}
          onThemeChange={changeTheme}
          menu={
            session.state === 'signed-in' && sidebarShown
              ? {
                  route,
                  navigate,
                  supportLink: sidebarSupportLink,
                  onSupportOpened: () => track(supportOpenedEvent('sidebar')),
                  onHideSupport: hideSupport,
                  upgradeRoute: sidebarUpgradeRoute,
                  onUpgradeOpened: () => track(upgradeLinkClickedEvent('menu')),
                  onHideUpgrade: hideUpgrade,
                  onWhatsNewOpened: () => track(whatsNewOpenedEvent),
                  switches: screenSwitches,
                  studioLinkView,
                  onLayoutOpened: openLayoutDialog,
                }
              : null
          }
        />
      )}
      {signedOut && <h1>{signedOutHeading.heading}</h1>}
      {signedOut && signedOutHeading.lede && (
        <p className="signed-out-lede">{signedOutHeading.lede}</p>
      )}
      {error && <p role="alert">{error.text}</p>}
      {signedOut && (
        <SignedOut
          notice={signedOutNotice}
          onSignIn={() => start(() => signInWithGoogle(landingOfRoute(route)))}
        />
      )}
      {session.state === 'signed-in' && consentRequest && (
        <ConsentScreen
          request={consentRequest}
          onContinue={() => continueFromConsent(consentRequest)}
          onError={alertOnFailure()}
          onCancel={() => setConsentRequest(null)}
        />
      )}
      {(session.state === 'signed-in' || sessionReadBesideColumn) && (
        // Hidden, not unmounted, behind a consent screen: a Cancel keeps the video list's page and
        // sends no second video_list_viewed or settings_opened. While the session is read beside
        // the column it holds the sidebar's place and an empty screen, in the same elements, so
        // the page has its offset and the wordmark stays the same element once the session lands.
        <div className="signed-in-view" hidden={consentRequest !== null}>
          <PreferencesContext value={shownPreferences}>
            <CanUpgradeContext value={canUpgradeOf(entitlements, shownChannelId)}>
              {/* Open until the preferences read lands, and then as saved, while the screen still
                waits for that read, so nothing with numbers moves. */}
              <SidebarProvider
                className="signed-in-shell"
                open={sidebarOpenOf(saved ?? {})}
                onOpenChange={(open) => preferences.save({ sidebarOpen: open })}
              >
                {sidebarShown && (
                  <Sidebar
                    email={session.state === 'signed-in' ? session.user.email : null}
                    channels={channels}
                    selected={selected}
                    route={route}
                    navigate={navigate}
                    onSignOut={() => start(signOut)}
                    clientSettings={clientSettings}
                    supportLink={sidebarSupportLink}
                    onSupportOpened={() => track(supportOpenedEvent('sidebar'))}
                    onHideSupport={hideSupport}
                    upgradeRoute={sidebarUpgradeRoute}
                    onUpgradeOpened={() => track(upgradeLinkClickedEvent('sidebar'))}
                    onHideUpgrade={hideUpgrade}
                    onWhatsNewOpened={() => track(whatsNewOpenedEvent)}
                    theme={theme}
                    onThemeChange={changeTheme}
                    switches={screenSwitches}
                    studioLinkView={studioLinkView}
                    onLayoutOpened={openLayoutDialog}
                  />
                )}
                <div className="signed-in-screen">
                  {bannerRelease !== null && (
                    <WhatsNewBanner
                      route={route}
                      navigate={navigate}
                      onOpened={() => track(whatsNewOpenedFromBannerEvent)}
                      onClose={() => closeBanner(bannerRelease)}
                    />
                  )}
                  <ChunkErrorBoundary resetKey={addressOf(route)}>
                    {session.state !== 'signed-in' ? null : route.settings ? (
                      <Suspense fallback={null}>
                        <Settings
                          channels={channels}
                          channelsFailed={channelsFailed}
                          supportLink={support?.link ?? null}
                          supportThanks={supportThanks}
                          pro={proSectionOf(entitlements)}
                          cancelsAt={
                            flagOf(clientSettings, 'release_subscription_ending') &&
                            entitlements?.cancelsAt
                          }
                          theme={theme}
                          onDisconnect={(channelId) =>
                            start(() => disconnect(channelId), disconnectAlertOf(channelId))
                          }
                          onGiveRevenueConsent={giveRevenueConsent}
                          onSubscribe={(plan) => start(() => subscribe(plan))}
                          openingCheckout={openingCheckout}
                          onManage={() => start(openPortal)}
                          onAddBlock={(questionOf, textsOf) =>
                            startBlockChange(() => addBlock(questionOf, textsOf), blockAlert)
                          }
                          blockChanging={blockChanging}
                          removal={removalPreview}
                          onRemoveBlock={(textsOf) => start(() => removeBlock(textsOf), blockAlert)}
                          onConfirmRemoval={(leaving, textsOf) =>
                            startBlockChange(() => confirmRemoval(leaving, textsOf), blockAlert)
                          }
                          onCancelRemoval={() => setRemovalPreview(null)}
                          onKeepBlock={(textsOf) =>
                            startBlockChange(() => keepBlock(textsOf), blockAlert)
                          }
                          onPick={(channelId) =>
                            start(() => pickChannel(channelId), proPickAlertOf(channelId))
                          }
                          onUnpick={(channelId) =>
                            start(() => unpickChannel(channelId), proPickAlertOf(channelId))
                          }
                          onConnect={() => openConsentScreen({ consent: 'connection' })}
                          onResetPreferences={() => start(resetPreferences, resetAlert)}
                          onSignOut={() => start(signOut)}
                          onDeleteMe={() => start(deleteYourself)}
                        />
                      </Suspense>
                    ) : route.whatsNew ? (
                      // Before the no-channel branch, as Settings is: highlights belong to no
                      // channel.
                      <Suspense fallback={null}>
                        <WhatsNew route={route} navigate={navigate} />
                      </Suspense>
                    ) : route.feedback ? (
                      // Before the no-channel branch too: a message belongs to no channel.
                      <Suspense fallback={null}>
                        <Feedback
                          email={session.user.email}
                          screen={route.feedback}
                          version={clientSettings?.version ?? null}
                        />
                      </Suspense>
                    ) : route.adminFeedback ? (
                      // Before the no-channel branch too: a message belongs to no channel.
                      <Suspense fallback={null}>
                        <AdminFeedback route={route} navigate={navigate} />
                      </Suspense>
                    ) : route.adminGrants ? (
                      // Before the no-channel branch too: a grant belongs to no channel.
                      <Suspense fallback={null}>
                        <AdminGrants route={route} navigate={navigate} />
                      </Suspense>
                    ) : channels?.length === 0 ? (
                      // After a cancelled or refused connect too: the app starts a consent only on a
                      // click. On the upgrade screen's address the connect lands back there, for the
                      // channel it connects (creator-analytics#907).
                      <>
                        <p>{noChannelText}</p>
                        <button
                          className="button"
                          type="button"
                          onClick={() => openConsentScreen(connectionRequestOf(route))}
                        >
                          Connect a channel
                        </button>
                        <p>
                          <RouteLink route={routeToFeedback(route)} navigate={navigate}>
                            {sendFeedbackText}
                          </RouteLink>
                        </p>
                      </>
                    ) : screenShown && route.upgrade ? (
                      <Suspense fallback={null}>
                        <Upgrade
                          channelId={shownChannelId}
                          route={route}
                          canUpgrade={canUpgrade}
                          onSubscribe={(plan) => start(() => subscribe(plan))}
                          openingCheckout={openingCheckout}
                        />
                      </Suspense>
                    ) : screenShown && route.video && route.sponsorReport ? (
                      <Suspense fallback={null}>
                        <SponsorReport
                          channel={channelOnView || null}
                          video={route.video}
                          route={route}
                          navigate={navigate}
                        />
                      </Suspense>
                    ) : screenShown && route.video ? (
                      <Suspense fallback={null}>
                        <VideoDetail
                          channel={channelOnView || null}
                          video={route.video}
                          route={route}
                          navigate={navigate}
                          onGiveRevenueConsent={giveShownChannelRevenueConsent}
                          phoneControls={phoneControls}
                          channelBounds={channelBounds}
                          onBounds={takeListBounds}
                          historyReadable={historyReadableOf(entitlements, shownChannelId)}
                          phoneRetention={phoneRetention}
                        />
                      </Suspense>
                    ) : screenShown && route.retention ? (
                      <Suspense fallback={null}>
                        <RetentionComparison
                          channelId={shownChannelId}
                          route={route}
                          navigate={navigate}
                          phoneRetention={phoneRetention}
                        />
                      </Suspense>
                    ) : screenShown && route.audience ? (
                      <Suspense fallback={null}>
                        <Audience
                          channelId={shownChannelId}
                          route={route}
                          navigate={navigate}
                          bounds={channelBounds}
                          onBounds={takeListBounds}
                          phoneControls={phoneControls}
                        />
                      </Suspense>
                    ) : screenShown && route.yearReport ? (
                      <Suspense fallback={null}>
                        <YearReport
                          name={yearReportLinkText}
                          channel={channelOnView || null}
                          route={route}
                          navigate={navigate}
                          bounds={channelBounds}
                          onBounds={takeListBounds}
                          phoneControls={phoneControls}
                          onGiveRevenueConsent={giveShownChannelRevenueConsent}
                        />
                      </Suspense>
                    ) : (
                      screenShown && (
                        <>
                          {/* The screen's top heading; the wordmark and the channel picker name it on
                          sight. */}
                          {selected && (
                            <h1 className="visually-hidden" ref={channelHeading} tabIndex={-1}>
                              {channelTitleOf(selected)}
                            </h1>
                          )}
                          <ControlsBar
                            route={route}
                            navigate={navigate}
                            bounds={channelBounds}
                            ref={controlsBar}
                            metrics={metrics}
                            processedLine
                            phoneControls={phoneControls}
                            reading={boundsReading}
                          >
                            <ChangeSwitch
                              route={route}
                              bounds={channelBounds}
                              reading={boundsReading}
                            />
                          </ControlsBar>
                          <div className="channel-content">
                            {editDraft && (
                              <EditLayoutBar
                                layout={editDraft.layout}
                                announcement={editAnnouncement}
                                instructionsId={editInstructionsId}
                                focus={editFocus}
                                focusTaken={editFocusTaken}
                                onAdd={(type: CardType) => applyEdit(addedTo(editDraft, type))}
                                onScreen={(screen, on) => {
                                  if (!editSession.current?.saving) {
                                    setEditDraft(withScreen(editDraft, screen, on))
                                  }
                                }}
                                onSaveLayout={
                                  layoutSource
                                    ? () => void saveLayout(layoutSource, editDraft.layout)
                                    : null
                                }
                                saving={layoutSaving}
                                onSaveAsNew={(button) => {
                                  saveAsNewButton.current = button
                                  setSavingAsNew(true)
                                }}
                                onDone={() => void finishEditing(true)}
                              />
                            )}
                            <ChannelSummaryFigures
                              channel={channelOnView}
                              edit={summaryEdit}
                              start={summaryStart}
                              route={route}
                              navigate={navigate}
                              onGiveRevenueConsent={giveShownChannelRevenueConsent}
                              list={summaryPlaceList}
                              markedVideoId={markedVideoId}
                              markedBy={markedBy}
                              onMark={markVideoBy('chart')}
                              bounds={channelBounds}
                              onBounds={takeListBounds}
                              historyReadable={historyReadableOf(entitlements, shownChannelId)}
                              phoneControls={phoneControls}
                            />
                            <VideoList
                              channel={channelOnView}
                              route={route}
                              navigate={navigate}
                              onShown={setSummaryPlaceList}
                              markedVideoId={markedVideoId}
                              onRowHover={markVideoBy('row')}
                              onBounds={takeListBounds}
                              controlsBar={controlsBar}
                              paid={channelPaidOf(entitlements, shownChannelId)}
                              phoneControls={phoneControls}
                            />
                          </div>
                        </>
                      )
                    )}
                  </ChunkErrorBoundary>
                </div>
              </SidebarProvider>
            </CanUpgradeContext>
            {session.state === 'signed-in' && (
              <LayoutDialog
                open={layoutDialogOpen}
                onOpenChange={setLayoutDialogOpen}
                returnFocus={layoutReturnFocus}
                savedLayouts={savedLayouts ?? []}
                onApply={applyLayout}
                onRename={renameSavedLayout}
                onDelete={removeSavedLayout}
                onEdit={editOffered && serverPreferencesKnown ? () => startEditing() : null}
                firstRun={firstRun}
                replaces={layoutReplaced}
              />
            )}
            {session.state === 'signed-in' && (
              <LayoutNameDialog
                open={savingAsNew}
                onOpenChange={setSavingAsNew}
                title={saveAsNewLayoutText}
                initialName=""
                onSubmit={saveLayoutAsNew}
                returnFocus={saveAsNewButton}
                doneFocus={layoutReturnFocus}
              />
            )}
          </PreferencesContext>
        </div>
      )}
      {/* Wherever the creator scrolled. */}
      <Toaster closeLabel={toastCloseLabel}>
        <ToastShown notice={toastNotice} />
      </Toaster>
    </main>
  )

  // Signed out, the screen sits between the site's own header and footer (stillstats#240). The
  // screen keeps its place in the fragment either way, so signing out never remounts it.
  return (
    <>
      {signedOut && <SiteHeader />}
      {screen}
      {signedOut && <SiteFooter />}
    </>
  )
}
