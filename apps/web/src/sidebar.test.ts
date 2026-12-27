// Limits: these tests cover the sidebar's links, its button's name and the collapsed channel icon's
// name as pure values. No test here renders the sidebar, so none shows the icon beside the text,
// the collapsed column or the tooltip; app-*.test.ts renders the links and the button, and the
// browser walk collapses the sidebar in Chrome.

import type { ListedChannel } from '@creator-analytics/api-types'
import {
  ChartBar,
  ChartSpline,
  ImageIcon,
  ListVideo,
  MessageSquare,
  Newspaper,
  Upload,
  Users,
} from 'lucide-react'
import { describe, expect, test } from 'vitest'
import { pickerLabel } from './channel-picker.ts'
import { sendFeedbackText } from './feedback.ts'
import { revenueOnlySaved } from './layout-seeds.ts'
import { bothScreens, type ScreenSwitches } from './metric-set.ts'
import { screenSwitchesOf } from './preferences.ts'
import { addressOf, routeOf } from './route.ts'
import {
  audienceLinkText,
  channelIconLabelOf,
  collapseSidebarLabel,
  expandSidebarLabel,
  feedbackLinkOf,
  getMoreViewsLinkOf,
  retentionLinkText,
  sidebarLinksOf,
  sidebarToggleLabelOf,
  toolLinkOf,
  videosLinkText,
  whatsNewLinkText,
  yearReportLinkText,
} from './sidebar.ts'

/** Each link as its text, icon, address and whether it is the current one, with the switches given. */
function linksOn(
  path: string,
  search = '?window=last90&page=2',
  switches: ScreenSwitches = bothScreens,
) {
  return sidebarLinksOf(routeOf(path, search), switches).map(({ text, icon, route, current }) => ({
    text,
    icon,
    address: addressOf(route),
    current,
  }))
}

describe("the sidebar's links", () => {
  test('on the channel screen: Videos to the channel screen, current, then Audience, Retention, "Year report" and "What\'s new" to their screens, each with its icon and the query kept', () => {
    expect(linksOn('')).toEqual([
      { text: videosLinkText, icon: ListVideo, address: '?window=last90&page=2', current: true },
      {
        text: audienceLinkText,
        icon: Users,
        address: 'audience?window=last90&page=2',
        current: false,
      },
      {
        text: retentionLinkText,
        icon: ChartSpline,
        address: 'retention?window=lifetime&listWindow=last90',
        current: false,
      },
      {
        text: yearReportLinkText,
        icon: ChartBar,
        address: 'year-report?window=last90&page=2',
        current: false,
      },
      {
        text: whatsNewLinkText,
        icon: Newspaper,
        address: 'whats-new?window=last90&page=2',
        current: false,
      },
    ])
  })

  test("on a video's page, Videos is current and goes back to the list", () => {
    expect(linksOn('videos/abc')).toEqual([
      { text: videosLinkText, icon: ListVideo, address: '?window=last90&page=2', current: true },
      {
        text: audienceLinkText,
        icon: Users,
        address: 'audience?window=last90&page=2',
        current: false,
      },
      {
        text: retentionLinkText,
        icon: ChartSpline,
        address: 'retention?window=lifetime&listWindow=last90',
        current: false,
      },
      {
        text: yearReportLinkText,
        icon: ChartBar,
        address: 'year-report?window=last90&page=2',
        current: false,
      },
      {
        text: whatsNewLinkText,
        icon: Newspaper,
        address: 'whats-new?window=last90&page=2',
        current: false,
      },
    ])
  })

  test('on the Audience screen, Audience is current', () => {
    expect(linksOn('audience', '?window=last90')).toEqual([
      { text: videosLinkText, icon: ListVideo, address: '?window=last90', current: false },
      { text: audienceLinkText, icon: Users, address: 'audience?window=last90', current: true },
      {
        text: retentionLinkText,
        icon: ChartSpline,
        address: 'retention?window=lifetime&listWindow=last90',
        current: false,
      },
      {
        text: yearReportLinkText,
        icon: ChartBar,
        address: 'year-report?window=last90',
        current: false,
      },
      {
        text: whatsNewLinkText,
        icon: Newspaper,
        address: 'whats-new?window=last90',
        current: false,
      },
    ])
  })

  test('on the Audience screen with a window chosen there, Audience leads to the screen as it is (creator-analytics#1049)', () => {
    const audience = linksOn('audience', '?window=last7&listWindow=lifetime').find(
      ({ text }) => text === audienceLinkText,
    )

    expect(audience).toMatchObject({
      address: 'audience?window=last7&listWindow=lifetime',
      current: true,
    })
  })

  test('on "What\'s new", it is current, and Videos and Audience lead off it with the query kept (creator-analytics#577)', () => {
    expect(linksOn('whats-new', '?window=last90')).toEqual([
      { text: videosLinkText, icon: ListVideo, address: '?window=last90', current: false },
      { text: audienceLinkText, icon: Users, address: 'audience?window=last90', current: false },
      {
        text: retentionLinkText,
        icon: ChartSpline,
        address: 'retention?window=lifetime&listWindow=last90',
        current: false,
      },
      {
        text: yearReportLinkText,
        icon: ChartBar,
        address: 'year-report?window=last90',
        current: false,
      },
      {
        text: whatsNewLinkText,
        icon: Newspaper,
        address: 'whats-new?window=last90',
        current: true,
      },
    ])
  })

  test("on the retention comparison, Retention is current and Videos is not, and every link leads off it with the list's query and no pick (creator-analytics#951)", () => {
    expect(linksOn('retention', '?window=lifetime&sort=publishedAt&curves=a,b')).toEqual([
      {
        text: videosLinkText,
        icon: ListVideo,
        address: '?window=lifetime&sort=publishedAt',
        current: false,
      },
      {
        text: audienceLinkText,
        icon: Users,
        address: 'audience?sort=publishedAt&listWindow=lifetime',
        current: false,
      },
      {
        text: retentionLinkText,
        icon: ChartSpline,
        address: 'retention?window=lifetime&sort=publishedAt',
        current: true,
      },
      {
        text: yearReportLinkText,
        icon: ChartBar,
        address: 'year-report?window=lifetime&sort=publishedAt',
        current: false,
      },
      {
        text: whatsNewLinkText,
        icon: Newspaper,
        address: 'whats-new?window=lifetime&sort=publishedAt',
        current: false,
      },
    ])
  })

  test('on Settings, none is current', () => {
    expect(linksOn('settings', '').map(({ current }) => current)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ])
  })

  test('on the upgrade screen, none is current (creator-analytics#788)', () => {
    expect(linksOn('upgrade', '').map(({ current }) => current)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ])
  })

  test('on the feedback form, none is current', () => {
    expect(linksOn('feedback', '?screen=audience').map(({ current }) => current)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ])
  })

  test('on the admin feedback screen, none is current, and none leads to it (creator-analytics#583)', () => {
    const links = linksOn('admin/feedback', '?window=last90')

    expect(links.map(({ current }) => current)).toEqual([false, false, false, false, false])
    expect(links.map(({ address }) => address)).not.toContainEqual(expect.stringContaining('admin'))
    expect(feedbackLinkOf(routeOf('admin/feedback', '')).current).toBe(false)
  })

  test('on the Grants tab, none is current, and none leads to it (stillstats#24)', () => {
    const links = linksOn('admin/grants', '?window=last90')

    expect(links.map(({ current }) => current)).toEqual([false, false, false, false, false])
    expect(links.map(({ address }) => address)).not.toContainEqual(expect.stringContaining('admin'))
    expect(feedbackLinkOf(routeOf('admin/grants', '')).current).toBe(false)
  })
})

// Revenue only (stillstats#101) leaves Audience and Retention out of the sidebar and the Menu. Both
// screens still open from their addresses (app-*.test.ts).
describe("the sidebar's links in Revenue only", () => {
  test('on the channel screen: Videos, current, then "Year report" and "What\'s new", with no Audience and no Retention', () => {
    expect(linksOn('', '?window=last90&page=2', screenSwitchesOf(revenueOnlySaved))).toEqual([
      { text: videosLinkText, icon: ListVideo, address: '?window=last90&page=2', current: true },
      {
        text: yearReportLinkText,
        icon: ChartBar,
        address: 'year-report?window=last90&page=2',
        current: false,
      },
      {
        text: whatsNewLinkText,
        icon: Newspaper,
        address: 'whats-new?window=last90&page=2',
        current: false,
      },
    ])
  })

  test.for([
    ['the Audience screen', 'audience', '?window=last90'],
    ['the retention comparison', 'retention', '?window=lifetime'],
  ] as const)(
    'on %s, opened from its address, Videos, "Year report" and "What\'s new" show and none is current',
    ([, path, search]) => {
      expect(
        linksOn(path, search, screenSwitchesOf(revenueOnlySaved)).map(({ text, current }) => ({
          text,
          current,
        })),
      ).toEqual([
        { text: videosLinkText, current: false },
        { text: yearReportLinkText, current: false },
        { text: whatsNewLinkText, current: false },
      ])
    },
  )
})

// Each switch leads its own screen in or out of the nav (stillstats#125), so a layout can keep one
// without the other.
describe("the sidebar's links with one screen switched on", () => {
  test('with Audience on and Retention off: Videos, Audience, "Year report", then "What\'s new"', () => {
    expect(
      linksOn('', '?window=last90&page=2', { audience: true, retention: false }).map(
        ({ text }) => text,
      ),
    ).toEqual([videosLinkText, audienceLinkText, yearReportLinkText, whatsNewLinkText])
  })

  test('with Retention on and Audience off: Videos, Retention, "Year report", then "What\'s new"', () => {
    expect(
      linksOn('', '?window=last90&page=2', { audience: false, retention: true }).map(
        ({ text }) => text,
      ),
    ).toEqual([videosLinkText, retentionLinkText, yearReportLinkText, whatsNewLinkText])
  })
})

describe('the sidebar\'s "Year report" item (stillstats#677)', () => {
  /** Each link's text and whether it is current. */
  const textsOn = (path: string, switches: ScreenSwitches | null) =>
    sidebarLinksOf(routeOf(path, ''), switches).map(({ text, current }) => [text, current])

  test('follows Retention, with its icon and the query kept, and is current on its page alone', () => {
    expect(textsOn('', bothScreens)).toEqual([
      [videosLinkText, true],
      [audienceLinkText, false],
      [retentionLinkText, false],
      [yearReportLinkText, false],
      [whatsNewLinkText, false],
    ])
    expect(textsOn('year-report', bothScreens)).toEqual([
      [videosLinkText, false],
      [audienceLinkText, false],
      [retentionLinkText, false],
      [yearReportLinkText, true],
      [whatsNewLinkText, false],
    ])
    const item = sidebarLinksOf(routeOf('', '?window=last90'), bothScreens)[3]
    expect(item && [item.icon, addressOf(item.route)]).toEqual([
      ChartBar,
      'year-report?window=last90',
    ])
  })

  test('shows in a layout with neither Audience nor Retention, and before the layout is known', () => {
    expect(textsOn('', screenSwitchesOf(revenueOnlySaved)).map(([text]) => text)).toEqual([
      videosLinkText,
      yearReportLinkText,
      whatsNewLinkText,
    ])
    expect(sidebarLinksOf(routeOf('', ''), null).map(({ text, held }) => [text, held])).toEqual([
      [videosLinkText, undefined],
      [audienceLinkText, true],
      [retentionLinkText, true],
      [yearReportLinkText, undefined],
      [whatsNewLinkText, undefined],
    ])
  })
})

describe('the sidebar\'s "Send feedback" item', () => {
  test('leads to the form, naming the screen on view and keeping the query, with its icon', () => {
    const { text, icon, route, current } = feedbackLinkOf(routeOf('audience', '?window=last90'))

    expect({ text, icon, address: addressOf(route), current }).toEqual({
      text: sendFeedbackText,
      icon: MessageSquare,
      address: 'feedback?window=last90&screen=audience',
      current: false,
    })
  })

  test('on the form, is current and leads to the form on view', () => {
    const form = routeOf('feedback', '?window=last90&screen=settings')
    const link = feedbackLinkOf(form)

    expect(link.current).toBe(true)
    expect(addressOf(link.route)).toBe(addressOf(form))
  })
})

describe('the sidebar\'s "Thumbnail preview" item (creator-analytics#799)', () => {
  test('opens the tool page in a new tab, with its icon, a name that starts with its text and says so, and a click event from the sidebar', () => {
    expect(toolLinkOf('sidebar')).toStrictEqual({
      text: 'Thumbnail preview',
      icon: ImageIcon,
      href: '/tools/thumbnail-preview',
      label: 'Thumbnail preview (opens in a new tab)',
      event: { name: 'tool_link_clicked', tool: 'thumbnail-preview', source: 'sidebar' },
    })
  })

  test("in the header's Menu panel, is the same item with a click event from the menu (creator-analytics#891)", () => {
    const { event, ...item } = toolLinkOf('menu')
    const { event: _sidebarEvent, ...sidebarItem } = toolLinkOf('sidebar')

    expect(item).toStrictEqual(sidebarItem)
    expect(event).toStrictEqual({
      name: 'tool_link_clicked',
      tool: 'thumbnail-preview',
      source: 'menu',
    })
  })
})

describe('the sidebar\'s "Get more views" item (stillstats#100)', () => {
  test.for(['everything', 'revenue'] as const)(
    "opens YouTube's upload screen in a new tab, with its icon, its approved name and a click event from the sidebar in the view %s",
    (view) => {
      expect(getMoreViewsLinkOf(view)).toStrictEqual({
        text: 'Get more views',
        icon: Upload,
        href: 'https://www.youtube.com/upload',
        label: 'Get more views. Upload a video in YouTube Studio. Opens in a new tab.',
        event: { name: 'studio_link_opened', target: 'upload', place: 'sidebar', view },
      })
    },
  )
})

describe("the sidebar's toggle", () => {
  test('is named for the change a press makes: collapsing when open, expanding when collapsed', () => {
    expect(sidebarToggleLabelOf(true)).toBe(collapseSidebarLabel)
    expect(sidebarToggleLabelOf(false)).toBe(expandSidebarLabel)
  })
})

describe("the collapsed sidebar's channel icon", () => {
  test("is named for the picker it opens and the channel on view, as the picker's option names it", () => {
    const channel: ListedChannel = {
      id: 'c-1',
      youtubeChannelId: 'UC1234567890',
      title: 'Example Creator',
      handle: '@example_creator',
      revenueConsentedAt: null,
    }

    expect(channelIconLabelOf(channel)).toBe(`${pickerLabel}: Example Creator (@example_creator)`)
    expect(channelIconLabelOf({ ...channel, title: null })).toBe(`${pickerLabel}: UC1234567890`)
  })
})
