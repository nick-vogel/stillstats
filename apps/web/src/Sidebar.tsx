import type {
  ClientSettingsAnswer,
  ListedChannel,
  Theme,
  ViewPreference,
} from '@creator-analytics/api-types'
import {
  CircleArrowUp,
  ExternalLink,
  HandHeart,
  LayoutDashboard,
  MonitorPlay,
  X,
} from 'lucide-react'
import { type MouseEvent, useRef } from 'react'
import { flushSync } from 'react-dom'
import {
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  Sidebar as SidebarRoot,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { AccountMenu } from './AccountMenu.tsx'
import { track } from './analytics.ts'
import { pickerShownFor, routeToChannel } from './channel-picker.ts'
import { layoutItemText } from './layout-dialog.ts'
import type { ScreenSwitches } from './metric-set.ts'
import { Placeholder } from './Placeholder.tsx'
import { followInPlace, RouteLink } from './RouteLink.tsx'
import { hrefOf, type Navigate, type Route, routeToList } from './route.ts'
import { SidebarChannelPicker } from './SidebarChannelPicker.tsx'
import { StillstatsMark } from './StillstatsMark.tsx'
import {
  channelIconLabelOf,
  feedbackLinkOf,
  getMoreViewsLinkOf,
  sidebarLabel,
  sidebarLinksOf,
  sidebarToggleLabelOf,
  toolLinkOf,
} from './sidebar.ts'
import { getMoreViewsText } from './studio-links.ts'
import { hideSupportLabel, supportHeading } from './support.ts'
import { UploadLinkHelp } from './UploadLinkHelp.tsx'
import { hideUpgradeLabel, upgradeLinkText } from './upgrade-prompt.ts'

/**
 * The sidebar beside every signed-in screen with a channel: a column in place of the header where
 * the window is wide and tall enough for its rows (`sidebarColumnQuery`). Elsewhere it renders
 * nothing, and the header's Menu holds its items (`HeaderMenu`, creator-analytics#891).
 *
 * A followed link keeps focus, as the sidebar stays on screen and the link, now the current one, is
 * still there to hold it. Hiding the support or the "Upgrade" item leaves focus on the nav, as the
 * item goes. No badge, count or animation (ADR 0011). Audience and Retention hold their places with
 * no text while the layout is not known (stillstats#107).
 *
 * With no email yet, while the session is read, the column shows from the first paint
 * (creator-analytics#507), open and busy, with a still place for each item. It holds none for the
 * "Send feedback" item, the support item or the picker, which land above the account row and move
 * neither the wordmark nor the avatar.
 */
export function Sidebar({
  email,
  channels,
  selected,
  route,
  navigate,
  onSignOut,
  clientSettings,
  supportLink,
  onSupportOpened,
  onHideSupport,
  upgradeRoute,
  onUpgradeOpened,
  onHideUpgrade,
  onWhatsNewOpened,
  theme,
  onThemeChange,
  switches,
  studioLinkView,
  onLayoutOpened,
}: {
  email: string | null
  channels: ListedChannel[] | null
  selected: ListedChannel | null
  route: Route
  navigate: Navigate
  onSignOut: () => void
  clientSettings: ClientSettingsAnswer | null
  supportLink: string | null
  onSupportOpened: () => void
  onHideSupport: () => void
  /** The upgrade screen for the channel on view, while the "Upgrade" item shows, else null. */
  upgradeRoute: Route | null
  /** Called on every click of the "Upgrade" item, a modified click included. */
  onUpgradeOpened: () => void
  onHideUpgrade: () => void
  /**
   * Called on a click of the "What's new" link while another screen is on view, folded or open, a
   * modified click included.
   */
  onWhatsNewOpened: () => void
  /** The theme on view, which the account menu checks, and its change. */
  theme: Theme
  onThemeChange: (theme: Theme) => void
  /** Whether the nav offers Audience and Retention, each on its own, or null while not known. */
  switches: ScreenSwitches | null
  /** The view the "Get more views" item's event reports, for that event alone. */
  studioLinkView: ViewPreference
  /** Opens the layout dialog, which gives focus back to `returnTo` when it closes. */
  onLayoutOpened: (returnTo: HTMLElement | null) => void
}) {
  const nav = useRef<HTMLElement>(null)
  const picker = useRef<HTMLButtonElement>(null)
  const { open, column, state, toggleSidebar } = useSidebar()
  const collapsed = state === 'collapsed'
  if (!column) return null

  function hideSupport() {
    nav.current?.focus()
    onHideSupport()
  }

  function hideUpgrade() {
    nav.current?.focus()
    onHideUpgrade()
  }

  const newTabLinks = [toolLinkOf('sidebar'), getMoreViewsLinkOf(studioLinkView)]

  const feedback = feedbackLinkOf(route)
  const FeedbackIcon = feedback.icon
  const feedbackLinkProps = {
    href: hrefOf(feedback.route),
    'aria-current': feedback.current ? ('page' as const) : undefined,
    onClick: (event: MouseEvent<HTMLAnchorElement>) =>
      followInPlace(event, feedback.route, navigate),
  }

  const links = (
    <nav aria-label={sidebarLabel} ref={nav} tabIndex={-1}>
      <SidebarMenu>
        {sidebarLinksOf(route, switches).map(
          ({ text, icon: Icon, route: target, current, held }) =>
            held ? (
              <SidebarMenuItem key={text} aria-hidden="true">
                <Placeholder shape="sidebar-row" />
              </SidebarMenuItem>
            ) : (
              <SidebarMenuItem key={text}>
                <SidebarMenuButton
                  tooltip={text}
                  render={
                    <a
                      href={hrefOf(target)}
                      aria-current={current ? 'page' : undefined}
                      onClick={(event) => {
                        if (target.whatsNew && !current) onWhatsNewOpened()
                        followInPlace(event, target, navigate)
                      }}
                    />
                  }
                >
                  <Icon aria-hidden="true" />
                  <span>{text}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ),
        )}
        <SidebarMenuItem>
          <SidebarMenuButton
            type="button"
            tooltip={layoutItemText}
            className="sidebar-layout"
            onClick={(event) => onLayoutOpened(event.currentTarget)}
          >
            <LayoutDashboard aria-hidden="true" />
            <span>{layoutItemText}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
        {newTabLinks.map(({ text, icon: Icon, href, label, event }) => (
          <SidebarMenuItem key={text} className="relative">
            <SidebarMenuButton
              tooltip={text}
              className="sidebar-tool"
              render={
                <a
                  href={href}
                  target="_blank"
                  rel="noopener"
                  aria-label={label}
                  onClick={() => track(event)}
                />
              }
            >
              <Icon aria-hidden="true" />
              <span>{text}</span>
              <ExternalLink aria-hidden="true" className="sidebar-external-icon" />
            </SidebarMenuButton>
            {text === getMoreViewsText && !collapsed && (
              <UploadLinkHelp layer="top" className="left-46" />
            )}
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </nav>
  )

  const picked = channels !== null && selected !== null && pickerShownFor(channels)
  return (
    <SidebarRoot className="sidebar" aria-busy={email === null ? true : undefined}>
      <SidebarHeader>
        <RouteLink className="wordmark" route={routeToList(route)} navigate={navigate}>
          {collapsed ? (
            <>
              <StillstatsMark />
              <span className="visually-hidden">stillstats</span>
            </>
          ) : (
            'stillstats'
          )}
        </RouteLink>
      </SidebarHeader>
      {email === null ? (
        <>
          <SidebarContent>
            {[...sidebarLinksOf(route, switches), { text: layoutItemText }, ...newTabLinks].map(
              ({ text }) => (
                <Placeholder key={text} shape="sidebar-row" />
              ),
            )}
          </SidebarContent>
          <SidebarFooter>
            <div className="sidebar-account-place">
              <Placeholder shape="avatar" />
              <Placeholder shape="line" />
            </div>
            <Placeholder shape="sidebar-row" />
          </SidebarFooter>
        </>
      ) : (
        <>
          <SidebarContent>{links}</SidebarContent>
          <SidebarFooter>
            <SidebarMenuButton tooltip={feedback.text} render={<a {...feedbackLinkProps} />}>
              <FeedbackIcon aria-hidden="true" />
              <span>{feedback.text}</span>
            </SidebarMenuButton>
            {upgradeRoute !== null && (
              <div className="sidebar-prompt">
                <SidebarMenuButton
                  tooltip={upgradeLinkText}
                  render={
                    <a
                      href={hrefOf(upgradeRoute)}
                      aria-current={route.upgrade ? 'page' : undefined}
                      onClick={(event) => {
                        onUpgradeOpened()
                        followInPlace(event, upgradeRoute, navigate)
                      }}
                    />
                  }
                >
                  <CircleArrowUp aria-hidden="true" />
                  <span>{upgradeLinkText}</span>
                </SidebarMenuButton>
                {!collapsed && (
                  <button type="button" aria-label={hideUpgradeLabel} onClick={hideUpgrade}>
                    <X aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
            {supportLink !== null && (
              <div className="sidebar-prompt">
                <SidebarMenuButton
                  tooltip={supportHeading}
                  render={
                    <a
                      href={supportLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={onSupportOpened}
                    />
                  }
                >
                  <HandHeart aria-hidden="true" />
                  <span>{supportHeading}</span>
                </SidebarMenuButton>
                {!collapsed && (
                  <button type="button" aria-label={hideSupportLabel} onClick={hideSupport}>
                    <X aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
            {picked &&
              (collapsed ? (
                // The press opens the sidebar and renders its picker at once, so the picker is there
                // to take focus.
                <SidebarMenuButton
                  type="button"
                  tooltip={channelIconLabelOf(selected)}
                  className="sidebar-channel"
                  onClick={() => {
                    flushSync(toggleSidebar)
                    picker.current?.focus()
                  }}
                >
                  <MonitorPlay aria-hidden="true" />
                  <span>{channelIconLabelOf(selected)}</span>
                </SidebarMenuButton>
              ) : (
                <SidebarChannelPicker
                  channels={channels}
                  selected={selected}
                  onPick={(channelId) => navigate(routeToChannel(route, channelId))}
                  ref={picker}
                />
              ))}
            <AccountMenu
              email={email}
              route={route}
              navigate={navigate}
              onSignOut={onSignOut}
              clientSettings={clientSettings}
              side="right"
              row={collapsed ? 'collapsed' : 'open'}
              theme={theme}
              onThemeChange={onThemeChange}
            />
            <SidebarTrigger label={sidebarToggleLabelOf(open)} />
          </SidebarFooter>
        </>
      )}
    </SidebarRoot>
  )
}
