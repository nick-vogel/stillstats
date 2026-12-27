// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API and drive it by its controls. What
// happy-dom cannot show, and what checks it instead, is at the top of `app-test-kit.ts`.

import {
  appliedCopyOf,
  type Layout,
  type Preferences,
  type SavedLayout,
} from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  accessibleNameOf,
  addCardFrom,
  alertOf,
  applyLayout,
  bannerIn,
  buttonLabelled,
  buttonNamed,
  buttonsNamed,
  choose,
  click,
  defaultNumbersTo,
  earningDetailApi,
  editBarIn,
  editBarOrNullIn,
  editCardOf,
  editCardsIn,
  entitlementsOf,
  layoutButtonNamed,
  layoutChoicesIn,
  layoutDialog,
  linkNamed,
  nameDialog,
  nameDialogOrNull,
  nameFieldIn,
  openLayoutDialogFrom,
  pointer,
  press,
  render,
  rowAfter,
  savePreferences,
  savesOf,
  setAppHooks,
  setViewport,
  sidebarIn,
  sidebarLayoutItemIn,
  sidebarLink,
  sidebarNavIn,
  startEditMode,
  summaryGridIn,
  summaryWidthsIn,
  switchNamed,
  toastText,
  typeInto,
} from './app-test-kit.ts'
import { type FakeApi, fakeChannel, installFakeApi, settle } from './fake-api.ts'
import {
  applyLayoutQuestionOf,
  deleteLayoutLabelOf,
  deleteLayoutQuestionOf,
  layoutLimitMessage,
  layoutNameCancelText,
  layoutNameSaveText,
  layoutNameTakenMessage,
  renameLayoutLabelOf,
  renameLayoutTitle,
  savedLayoutsLabel,
} from './layout-dialog.ts'
import { saveAsNewLayoutText, saveLayoutText } from './layout-edit.ts'
import { everythingSaved, revenueOnlySaved } from './layout-seeds.ts'
import { failedSaveNotice } from './preferences.ts'
import { audienceLinkText, retentionLinkText, videosLinkText } from './sidebar.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
// A video's screen with a retention curve loads the video player as it opens, so the fake player
// stands in for the one module that talks to YouTube, and no test here asks YouTube for anything.
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

setAppHooks()

// The rest of the metric cards (stillstats#133): views, subscribers gained and average view
// duration each have a metric card of their own, which "Add card" offers under "Metric cards", the
// subscribers gained card under "Subscribers" beside the Subscribers card (stillstats#243), and
// Everything holds, and each puts only its own metric in the metric set. On a channel whose summary
// carries no stored history, a free one, the impressions and CTR cards say none is stored.
describe('the rest of the metric cards (stillstats#133)', () => {
  const retentionCurve = [
    { elapsedVideoTimeRatio: 0.01, audienceWatchRatio: 1, relativeRetentionPerformance: 0.5 },
    { elapsedVideoTimeRatio: 1, audienceWatchRatio: 0.4, relativeRetentionPerformance: 0.5 },
  ]
  /** Revenue only on a channel with revenue consent, a video with a retention curve. */
  function revenueOnlyEarningApi(): FakeApi {
    const api = earningDetailApi(revenueOnlySaved)
    api.summaryDays = api.days
    api.retention = retentionCurve
    return api
  }
  const listHeadingsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.video-list thead th')].map(({ textContent }) =>
      (textContent ?? '').replace(/[↑↓]/g, ''),
    )
  /** Each summary card as its label and its number or message. */
  const summaryCardsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.summary-grid .card')].map((card) => [
      card.querySelector('dt')?.textContent,
      card.querySelector('.card-number, .card-message')?.textContent,
    ])
  const summaryReadsOf = (api: FakeApi) =>
    api.requests.filter(({ path }) => path.endsWith('/summary')).length
  /** What the detail screen shows of each new card's metric. */
  const detailOf = (container: HTMLElement) => ({
    figures: [...container.querySelectorAll('.figures-smaller dt')].map(
      ({ textContent }) => textContent,
    ),
    sections: [...container.querySelectorAll('.video-detail-sections h2')].map(
      ({ textContent }) => textContent,
    ),
    table: [...container.querySelectorAll('.numbers-table thead th')].map(({ textContent }) =>
      (textContent ?? '').replace(/[↑↓]/g, ''),
    ),
  })

  test.for([
    {
      type: 'views',
      name: 'Views',
      number: '1,500',
      column: 'Views',
      onDetail: (detail: ReturnType<typeof detailOf>) => detail.table.includes('Views'),
    },
    {
      type: 'subscribersGained',
      name: 'Subscribers gained',
      number: '46',
      column: 'Subscribers gained',
      onDetail: (detail: ReturnType<typeof detailOf>) =>
        detail.figures.includes('Subscribers gained'),
    },
    {
      type: 'averageViewDuration',
      name: 'Average view duration',
      number: '3:32',
      column: 'Average viewed',
      onDetail: (detail: ReturnType<typeof detailOf>) =>
        detail.figures.includes('Average viewed') && detail.sections.includes('Audience retention'),
    },
  ] as const)(
    'the $name card added in edit mode shows its number and puts its metric on the list at once and on the detail screen after "Done", reading the summary no second time; removed in a second edit, its metric goes from both',
    async ({ type, name, number, column, onDetail }) => {
      const api = revenueOnlyEarningApi()
      const { container } = await render()
      expect(listHeadingsIn(container)).not.toContain(column)
      const readsBefore = summaryReadsOf(api)

      await startEditMode(container)
      await addCardFrom(buttonNamed(editBarIn(container), 'Add card'), name)

      expect(editCardOf(container, type).querySelector('dt')?.textContent).toBe(name)
      expect(summaryCardsIn(container)).toContainEqual([name, number])
      expect(listHeadingsIn(container)).toContain(column)
      expect(summaryReadsOf(api)).toBe(readsBefore)

      await click(buttonNamed(editBarIn(container), 'Done'))
      expect(savesOf(api).at(-1)).toMatchObject({
        layout: { cards: [...(revenueOnlySaved.layout?.cards ?? []), { type, width: 4 }] },
      })
      expect(summaryCardsIn(container)).toContainEqual([name, number])
      await click(linkNamed(container, 'A video'))
      expect(onDetail(detailOf(container))).toBe(true)

      await click(linkNamed(container, 'Back to videos'))
      await startEditMode(container)
      await click(buttonLabelled(container, `Remove ${name}`))
      expect(listHeadingsIn(container)).not.toContain(column)
      await click(buttonNamed(editBarIn(container), 'Done'))
      expect(savesOf(api).at(-1)).toMatchObject({ layout: revenueOnlySaved.layout })
      expect(summaryCardsIn(container).map(([label]) => label)).not.toContain(name)
      await click(linkNamed(container, 'A video'))
      expect(onDetail(detailOf(container))).toBe(false)
    },
  )

  test("Everything shows the views, subscribers gained and average view duration cards as a row of thirds after revenue, with the summary's numbers", async () => {
    installFakeApi(everythingSaved).summaryDays = earningDetailApi().days
    const { container } = await render()

    expect(summaryWidthsIn(container).slice(0, 6)).toEqual([
      ['engagedViews', 4],
      ['watchTime', 4],
      ['revenue', 4],
      ['views', 4],
      ['subscribersGained', 4],
      ['averageViewDuration', 4],
    ])
    const grid = summaryGridIn(container)
    const firstRow = grid.slice(0, 3)
    expect(grid.slice(3, 6).map(({ column, row }) => [column, row])).toEqual([
      [1, rowAfter(...firstRow)],
      [5, rowAfter(...firstRow)],
      [9, rowAfter(...firstRow)],
    ])
    expect(summaryCardsIn(container)).toEqual(
      expect.arrayContaining([
        ['Views', '1,500'],
        ['Subscribers gained', '46'],
        ['Average view duration', '3:32'],
      ]),
    )
  })

  test('"Add card" on Everything lists the views and average view duration cards under "Metric cards", each disabled as Everything holds it', async () => {
    installFakeApi(everythingSaved).summaryDays = earningDetailApi().days
    const { container } = await render()
    await startEditMode(container)

    await click(buttonNamed(editBarIn(container), 'Add card'))

    const menu = document.querySelector<HTMLElement>('[role="menu"]')
    const metricCards = menu?.querySelector<HTMLElement>('[role="group"]')
    expect(
      [...(metricCards?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].map((item) => [
        item.textContent,
        item.getAttribute('aria-disabled') === 'true',
      ]),
    ).toEqual([
      ['Engaged views', true],
      ['Watch hours', true],
      ['Estimated revenue', true],
      ['Views', true],
      ['Average view duration', true],
      ['Average viewed', true],
      ['Impressions', true],
      ['Impressions click-through rate', true],
    ])
  })

  test("on Everything, removing the views card takes the list's Views column away, and the engaged views card keeps its views line", async () => {
    const api = installFakeApi({ ...everythingSaved, viewsColumn: true })
    api.summaryDays = earningDetailApi().days
    const { container } = await render()
    expect(listHeadingsIn(container)).toContain('Views')

    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Views'))

    expect(listHeadingsIn(container)).not.toContain('Views')
    const engaged = [...container.querySelectorAll('.summary-grid .card')].find(
      (card) => card.querySelector('dt')?.textContent === 'Engaged views',
    )
    expect(engaged?.querySelector('.card-detail')?.textContent).toBe('1,500 views')
  })

  test('on a free channel, whose summary carries no stored history, the impressions and CTR cards say no history is stored, outside edit mode and in it, with no history note, chart or column; removing one takes it out', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = earningDetailApi().days
    const { container } = await render()
    const unheld = [
      ['Impressions', 'No stored history in this range'],
      ['Impressions click-through rate', 'No stored history in this range'],
    ]

    expect(summaryCardsIn(container).slice(7, 9)).toEqual(unheld)
    expect(summaryWidthsIn(container).slice(7, 9)).toEqual([
      ['impressions', 4],
      ['ctr', 4],
    ])
    const tableHeadings = [...container.querySelectorAll('.numbers-table thead th')].map(
      ({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, ''),
    )
    expect(tableHeadings).not.toContain('Impressions')
    const chartHeadings = [...container.querySelectorAll('.metric-chart h2')].map(
      ({ textContent }) => textContent,
    )
    expect(chartHeadings).not.toContain('Impressions')
    expect(chartHeadings).not.toContain('Impressions click-through rate')
    expect(listHeadingsIn(container)).not.toContain('Impressions')
    expect(container.querySelector('.summary-grid')?.textContent).not.toContain(
      'impressions and click-through rate',
    )

    await startEditMode(container)
    expect(summaryCardsIn(container).slice(7, 9)).toEqual(unheld)
    await click(buttonLabelled(container, 'Remove Impressions'))
    await click(buttonNamed(editBarIn(container), 'Done'))

    expect(summaryCardsIn(container).map(([label]) => label)).not.toContain('Impressions')
    expect(summaryCardsIn(container).at(7)).toEqual(unheld[1])
  })
})

// The Subscribers card (stillstats#152): the channel's subscriber total, YouTube's own figure, on a
// card of its own that declares no metric. "Add card" offers it in the Subscribers group after the
// metric cards, with the subscribers gained card after it (stillstats#243). Everything holds it and
// Revenue only does not.
describe('the Subscribers card (stillstats#152)', () => {
  /** Each summary card as its label and its number or message. */
  const summaryCardsIn = (container: HTMLElement) =>
    [...container.querySelectorAll('.summary-grid .card')].map((card) => [
      card.querySelector('dt')?.textContent,
      card.querySelector('.card-number, .card-message')?.textContent,
    ])
  /** The Subscribers card's figure, and whether it is a sentence rather than a number. */
  const subscribersCardIn = (container: HTMLElement) => {
    const card = [...container.querySelectorAll('.summary-grid .card')].find(
      (each) => each.querySelector('dt')?.textContent === 'Subscribers',
    )
    if (!card) throw new Error('No Subscribers card')
    return {
      text: card.querySelector('.card-number, .card-message')?.textContent,
      message: card.querySelector('.card-message') !== null,
    }
  }
  /** "Add card"'s groups, each its label and its items with whether each is disabled. */
  async function addCardGroupsIn(container: HTMLElement) {
    await startEditMode(container)
    await click(buttonNamed(editBarIn(container), 'Add card'))
    const menu = document.querySelector<HTMLElement>('[role="menu"]')
    if (!menu) throw new Error('No "Add card" menu open')
    return [...menu.querySelectorAll<HTMLElement>('[role="group"]')].map((group) => ({
      label: (group.getAttribute('aria-labelledby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
        .trim(),
      cards: [...group.querySelectorAll<HTMLElement>('[role="menuitem"]')].map((item) => [
        item.textContent,
        item.getAttribute('aria-disabled') === 'true',
      ]),
    }))
  }

  test('"Add card" lists the Subscribers card, then the subscribers gained card, in the Subscribers group right after the metric cards: offered on Revenue only, disabled on Everything, which holds both', async () => {
    installFakeApi(revenueOnlySaved)
    const revenueOnly = await render()
    const onRevenueOnly = await addCardGroupsIn(revenueOnly.container)
    revenueOnly.unmount()
    installFakeApi(everythingSaved)
    const everything = await render()
    const onEverything = await addCardGroupsIn(everything.container)

    expect(onRevenueOnly.map(({ label }) => label)).toEqual([
      'Metric cards',
      'Subscribers',
      'Charts',
      'Numbers table',
      'Get more views',
    ])
    expect(onRevenueOnly[1]?.cards).toEqual([
      ['Subscribers', false],
      ['Subscribers gained', false],
    ])
    expect(onEverything[1]).toEqual({
      label: 'Subscribers',
      cards: [
        ['Subscribers', true],
        ['Subscribers gained', true],
      ],
    })
    expect(onRevenueOnly[0]?.cards.map(([name]) => name)).not.toContain('Subscribers')
  })

  test('Everything draws the Subscribers card after CTR, a third wide on its own row, as high as the subscribers gained card; Revenue only draws none', async () => {
    installFakeApi(everythingSaved).summarySubscriberTotal = 87_600
    const everything = await render()
    const grid = summaryGridIn(everything.container)
    const [averageViewed, impressions, ctr, subscribers] = grid.slice(6, 10)
    const subscribersGained = grid.find(({ type }) => type === 'subscribersGained')
    const everythingCards = summaryCardsIn(everything.container)
    const everythingWidths = summaryWidthsIn(everything.container)
    everything.unmount()
    installFakeApi(revenueOnlySaved).summarySubscriberTotal = 87_600
    const revenueOnly = await render()

    expect(everythingWidths.slice(7, 10)).toEqual([
      ['impressions', 4],
      ['ctr', 4],
      ['subscribers', 4],
    ])
    expect([averageViewed, impressions, ctr].map((item) => [item?.column, item?.row])).toEqual([
      [1, averageViewed?.row],
      [5, averageViewed?.row],
      [9, averageViewed?.row],
    ])
    expect([subscribers?.column, subscribers?.row]).toEqual([1, (averageViewed?.row ?? 0) + 1])
    expect(subscribers?.rows).toBe(subscribersGained?.rows)
    expect(everythingCards).toContainEqual(['Subscribers', '87.6K'])
    expect(summaryGridIn(revenueOnly.container).map(({ type }) => type)).not.toContain(
      'subscribers',
    )
  })

  test.for([
    { total: 87_600, text: '87.6K' },
    { total: 1_230_000, text: '1.23M' },
    { total: 1_000, text: '1K' },
    { total: 588, text: '588' },
    { total: 0, text: '0' },
  ])(
    'a subscriber total of $total shows as $text: compact with up to three significant figures from 1,000, exact under it',
    async ({ total, text }) => {
      installFakeApi(everythingSaved).summarySubscriberTotal = total
      const { container } = await render()

      expect(subscribersCardIn(container)).toEqual({ text, message: false })
    },
  )

  test('with no subscriber total in the answer, the card shows "No data" as a sentence', async () => {
    installFakeApi(everythingSaved)
    const { container } = await render()

    expect(subscribersCardIn(container)).toEqual({ text: 'No data', message: true })
  })

  test('adding the Subscribers card leaves the video list, the video detail screen and the sidebar as they were, sends no event, and a Free channel sees it with no Pro note', async () => {
    const api = earningDetailApi(revenueOnlySaved)
    api.entitlements = entitlementsOf(
      { canSubscribe: true },
      { channelId: fakeChannel.id, tier: 'free', canSubscribe: true },
    )
    api.summaryDays = api.days
    api.summarySubscriberTotal = 588
    const { container } = await render()
    const listHeadings = () =>
      [...container.querySelectorAll('.video-list thead th')].map(({ textContent }) =>
        (textContent ?? '').replace(/[↑↓]/g, ''),
      )
    const sidebarText = () => sidebarIn(container)?.textContent
    const detailText = async () => {
      await click(linkNamed(container, 'A video'))
      const text = container.querySelector('main')?.textContent
      await click(linkNamed(container, 'Back to videos'))
      return text
    }
    const before = { list: listHeadings(), sidebar: sidebarText(), detail: await detailText() }
    vi.mocked(track).mockClear()

    await startEditMode(container)
    await addCardFrom(buttonNamed(editBarIn(container), 'Add card'), 'Subscribers')
    await click(buttonNamed(editBarIn(container), 'Done'))
    const eventsThroughDone = vi.mocked(track).mock.calls.map(([event]) => event)

    expect(eventsThroughDone).toEqual([])
    expect(savesOf(api).at(-1)).toMatchObject({
      layout: {
        cards: [...(revenueOnlySaved.layout?.cards ?? []), { type: 'subscribers', width: 4 }],
      },
    })
    expect(subscribersCardIn(container)).toEqual({ text: '588', message: false })
    const card = container.querySelector('[data-card-type="subscribers"]')
    expect(card?.textContent).not.toMatch(/Pro|Upgrade/)
    expect(listHeadings()).toEqual(before.list)
    expect(sidebarText()).toEqual(before.sidebar)
    expect(await detailText()).toEqual(before.detail)
    expect(JSON.stringify(vi.mocked(track).mock.calls)).not.toContain('"subscribers"')
  })
})

// The line under the subscriber total (stillstats#153): how far the next of YouTube's five fixed
// subscriber thresholds is, a plain distance (ADR 0026). The helper that works it out is tested
// here, through the app, and never on its own.
describe('the Subscribers card says how far the next threshold is (stillstats#153)', () => {
  const subscribersCardIn = (container: HTMLElement) => {
    const card = [...container.querySelectorAll<HTMLElement>('.summary-grid .card')].find(
      (each) => each.querySelector('dt')?.textContent === 'Subscribers',
    )
    if (!card) throw new Error('No Subscribers card')
    return card
  }
  /**
   * The Subscribers card's figure, and its smaller lines: what each shows, and what a screen reader
   * reads for each, the shown text hidden from it.
   */
  const subscribersLineIn = (container: HTMLElement) => {
    const card = subscribersCardIn(container)
    const lines = [...card.querySelectorAll<HTMLElement>('.card-detail')]
    return {
      figure: card.querySelector('.card-number, .card-message')?.textContent,
      shown: lines.map((line) => line.querySelector('[aria-hidden="true"]')?.textContent ?? null),
      spoken: lines.map((line) => {
        const copy = line.cloneNode(true) as HTMLElement
        for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
        return copy.textContent
      }),
    }
  }

  test.for([
    {
      total: 588,
      figure: '588',
      shown: '412 to 1,000 subscribers',
      spoken: '412 to 1,000 subscribers',
    },
    {
      total: 999,
      figure: '999',
      shown: '1 to 1,000 subscribers',
      spoken: '1 to 1,000 subscribers',
    },
    {
      total: 0,
      figure: '0',
      shown: '1,000 to 1,000 subscribers',
      spoken: '1,000 to 1,000 subscribers',
    },
    {
      total: 1_000,
      figure: '1K',
      shown: '~99K to a Silver plaque',
      spoken: 'about 99 thousand to a Silver plaque',
    },
    {
      total: 1_230,
      figure: '1.23K',
      shown: '~98.8K to a Silver plaque',
      spoken: 'about 98.8 thousand to a Silver plaque',
    },
    {
      total: 87_600,
      figure: '87.6K',
      shown: '~12.4K to a Silver plaque',
      spoken: 'about 12.4 thousand to a Silver plaque',
    },
    {
      total: 100_000,
      figure: '100K',
      shown: '~900K to a Gold plaque',
      spoken: 'about 900 thousand to a Gold plaque',
    },
    {
      total: 588_000,
      figure: '588K',
      shown: '~412K to a Gold plaque',
      spoken: 'about 412 thousand to a Gold plaque',
    },
    {
      total: 5_880_000,
      figure: '5.88M',
      shown: '~4.12M to a Diamond plaque',
      spoken: 'about 4.12 million to a Diamond plaque',
    },
    {
      total: 87_600_000,
      figure: '87.6M',
      shown: '~12.4M to a Red Diamond plaque',
      spoken: 'about 12.4 million to a Red Diamond plaque',
    },
  ])(
    'a subscriber total of $total reads "$shown" under the figure, which a screen reader reads as "$spoken"',
    async ({ total, figure, shown, spoken }) => {
      installFakeApi(everythingSaved).summarySubscriberTotal = total
      const { container } = await render()

      expect(subscribersLineIn(container)).toEqual({ figure, shown: [shown], spoken: [spoken] })
      expect(subscribersCardIn(container).textContent).toContain(shown)
    },
  )

  test.for([{ total: 100_000_000 }, { total: 123_000_000 }])(
    'past the last threshold, at $total, the card shows its figure and no line, with nothing in its place',
    async ({ total }) => {
      installFakeApi(everythingSaved).summarySubscriberTotal = total
      const { container } = await render()

      const card = subscribersCardIn(container)
      expect(card.querySelector('.card-number')?.textContent).toMatch(/M$/)
      expect(card.querySelectorAll('.card-detail')).toHaveLength(0)
      expect([...card.querySelectorAll('dd')].map(({ className }) => className)).toEqual([
        'card-number',
      ])
    },
  )

  test('with no subscriber total, the card shows "No data" and no line', async () => {
    installFakeApi(everythingSaved)
    const { container } = await render()

    expect(subscribersLineIn(container)).toEqual({ figure: 'No data', shown: [], spoken: [] })
  })

  test("the line is in the browser language's numbers: compact from 1,000, grouped under it", async () => {
    defaultNumbersTo('fr-FR')
    installFakeApi(everythingSaved).summarySubscriberTotal = 87_600
    const compact = await render()
    const plaque = subscribersLineIn(compact.container)
    compact.unmount()
    installFakeApi(everythingSaved).summarySubscriberTotal = 588
    const exact = await render()

    // fr-FR puts a no-break space before the compact "k".
    expect(plaque).toEqual({
      figure: '87,6\u00a0k',
      shown: ['~12,4\u00a0k to a Silver plaque'],
      spoken: ['about 12,4 mille to a Silver plaque'],
    })
    // fr-FR groups the thousands with a narrow no-break space.
    expect(subscribersLineIn(exact.container).shown).toEqual(['412 to 1 000 subscribers'])
  })

  test('the card holds no progress bar, percentage, link or note about the awards: the line is plain text', async () => {
    installFakeApi(everythingSaved).summarySubscriberTotal = 87_600
    const { container } = await render()
    const card = subscribersCardIn(container)

    expect(
      card.querySelectorAll('progress, meter, a, button, [role="progressbar"], svg'),
    ).toHaveLength(0)
    expect(card.textContent).not.toMatch(/%|eligib|review|award|pace|by \d|day|month/i)
    expect([...card.querySelectorAll('dd')].map(({ className }) => className)).toEqual([
      'card-number',
      'card-detail',
    ])
  })

  test('passing a threshold between two reads names the next one, and shows no banner or toast and sends no event', async () => {
    const api = installFakeApi(everythingSaved)
    api.summarySubscriberTotal = 99_900
    const { container } = await render()
    const before = subscribersLineIn(container).shown
    const bannerBefore = bannerIn(container)
    vi.mocked(track).mockClear()

    api.summarySubscriberTotal = 100_000
    await choose(container, 'Date range', 'last90')

    expect(before).toEqual(['~100 to a Silver plaque'])
    expect(subscribersLineIn(container).shown).toEqual(['~900K to a Gold plaque'])
    expect(toastText()).toBeNull()
    expect(bannerIn(container)).toBe(bannerBefore)
    expect(vi.mocked(track).mock.calls.map(([event]) => event)).toEqual([
      { name: 'video_window_changed', window: 'last90' },
    ])
  })
})

// Drag to move and resize a card (stillstats#130): in edit mode each card holds a drag handle and a
// resize edge beside its remove control, for the pointer alone; the card stays the keyboard's
// control. happy-dom lays nothing out, so no point is under a pointer and a column has no width: the
// drag itself, its order after "Done" and its snap to columns are the browser walk's.
describe('drag to move and resize a card (stillstats#130)', () => {
  const fakeDays = [
    { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]
  const dragPartsIn = (root: ParentNode) => [
    ...root.querySelectorAll<HTMLElement>('[data-edit-drag]'),
  ]
  const focusableIn = (root: ParentNode) => [
    ...root.querySelectorAll('a[href], button, input, select, textarea, [tabindex]'),
  ]
  const dragOn = async (target: Element) => {
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
      await act(async () => {
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerType: 'mouse',
            isPrimary: true,
            button: type === 'pointermove' ? -1 : 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: type === 'pointerdown' ? 10 : 400,
            clientY: 10,
          }),
        )
      })
    }
    await settle()
  }

  test('in edit mode each card holds one drag handle and one resize edge, hidden from assistive technology and not focusable, so the remove control is the next focus stop after the card', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)

    const cards = editCardsIn(container)
    expect(cards).toHaveLength(13)
    for (const card of cards) {
      const parts = [...card.children].filter((child) => child instanceof HTMLElement)
      const handle = parts.filter((part) => part.dataset.editDrag === 'move')
      const edge = parts.filter((part) => part.dataset.editDrag === 'resize')
      expect(handle).toHaveLength(1)
      expect(edge).toHaveLength(1)
      for (const part of [...handle, ...edge]) {
        expect(part.getAttribute('aria-hidden')).toBe('true')
        expect(part.hasAttribute('tabindex')).toBe(false)
        expect(focusableIn(part)).toEqual([])
        expect(['BUTTON', 'A', 'INPUT']).not.toContain(part.tagName)
      }
      expect(dragPartsIn(card)).toHaveLength(2)
      // The handle and the edge come after the card's own content and before its remove control.
      const remove = parts.at(-1)
      expect(remove?.getAttribute('aria-label')).toBe(
        `Remove ${card.getAttribute('aria-label')?.split(',')[0]}`,
      )
      expect(parts.indexOf(handle[0] as HTMLElement)).toBe(parts.length - 3)
      expect(parts.indexOf(edge[0] as HTMLElement)).toBe(parts.length - 2)
    }
  })

  test('after "Done" no card holds a handle or an edge, and outside edit mode a pointer drag on a card moves nothing and saves nothing', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    expect(dragPartsIn(container)).toEqual([])
    await startEditMode(container)
    expect(dragPartsIn(container)).toHaveLength(26)

    await click(buttonNamed(editBarIn(container), 'Done'))

    expect(dragPartsIn(container)).toEqual([])
    const before = summaryWidthsIn(container)
    const engaged = container.querySelector('.summary-grid > [data-card-type="engagedViews"]')
    const revenue = container.querySelector('.summary-grid > [data-card-type="revenue"]')
    if (!engaged || !revenue) throw new Error('No engaged views or revenue card on the grid')
    await dragOn(engaged)
    await dragOn(engaged.querySelector('dt, dd') ?? engaged)
    await dragOn(revenue)
    expect(summaryWidthsIn(container)).toEqual(before)
    expect(editBarOrNullIn(container)).toBeNull()
    expect(savesOf(api)).toEqual([])
  })
})

/** Types `name` into the open name dialog's field and presses its "Save". */
async function nameLayoutIn(name: string): Promise<void> {
  const dialog = nameDialog()
  await typeInto(nameFieldIn(dialog), name)
  await click(buttonNamed(dialog, layoutNameSaveText))
}

/** The requests the app sent to the saved layouts' routes, each its method, path and body. */
function savedLayoutRequestsOf(api: FakeApi) {
  return api.requests
    .filter(({ path }) => path.startsWith('/api/me/layouts'))
    .map(({ method, path, body }) => ({ method, path, body }))
}

/** The saved layouts' list in the layout dialog, found by its accessible name, or null with none. */
function savedLayoutsListIn(dialog: HTMLElement): HTMLElement | null {
  const lists = [...dialog.querySelectorAll<HTMLElement>('ul')].filter(
    (each) => accessibleNameOf(each, false) === savedLayoutsLabel,
  )
  return lists[0] ?? null
}

// Saved layouts (stillstats#131): in edit mode "Save as new layout" asks a name and saves a copy of
// the draft, and "Save layout" updates the saved layout the current layout came from; the layout
// dialog lists the saved layouts after the built-in ones, applies one by copying it, and renames and
// deletes them. No event carries a layout's name.
describe('saved layouts (stillstats#131)', () => {
  const fakeDays = [
    { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]
  // A layout as a saved layout stores it: Everything's cards and switches, with no source.
  const { from: _from, ...everythingCards } = appliedCopyOf('everything')
  const withoutWatchTime: Layout = {
    ...everythingCards,
    cards: everythingCards.cards.filter(({ type }) => type !== 'watchTime'),
  }
  const weeklyId = '00000000-0000-4000-9000-000000000001'
  const moneyId = '00000000-0000-4000-9000-000000000002'
  const weekly: SavedLayout = {
    id: weeklyId,
    name: 'Weekly check',
    layout: {
      version: 1,
      cards: [
        { type: 'revenue', width: 6 },
        { type: 'engagedViews', width: 6 },
        { type: 'charts', width: 12 },
      ],
      audience: true,
      retention: false,
    },
  }
  const money: SavedLayout = {
    id: moneyId,
    name: 'Money',
    layout: { ...weekly.layout, cards: [{ type: 'revenue', width: 12 }] },
  }
  // The preferences of a creator whose current layout came from the saved layout given.
  const fromSaved = (layout: SavedLayout): Preferences => ({
    layout: { ...layout.layout, from: { saved: layout.id } },
  })
  const choicesOf = (dialog: HTMLElement) =>
    layoutChoicesIn(dialog).map(({ name, current, marked }) => [name, current, marked])
  const trackCalls = () => vi.mocked(track).mock.calls

  test('"Save as new layout" asks a name, saves a copy of the draft under it, makes it the current layout and ends edit mode; the dialog lists it after the built-ins, marked current; it sends layout_saved_as_new alone, with no name', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    // On a built-in layout the bar offers only "Save as new layout".
    expect(buttonsNamed(editBarIn(container), saveLayoutText)).toEqual([])
    await click(buttonLabelled(container, 'Remove Watch hours'))
    vi.mocked(track).mockClear()

    await click(buttonNamed(editBarIn(container), saveAsNewLayoutText))
    expect(accessibleNameOf(nameDialog(), false)).toBe(saveAsNewLayoutText)
    expect(nameFieldIn(nameDialog()).value).toBe('')
    await nameLayoutIn('Weekly check')

    expect(api.savedLayouts).toEqual([
      { id: expect.any(String), name: 'Weekly check', layout: withoutWatchTime },
    ])
    const id = api.savedLayouts[0]?.id
    expect(savedLayoutRequestsOf(api).filter(({ method }) => method !== 'GET')).toEqual([
      {
        method: 'POST',
        path: '/api/me/layouts',
        body: { name: 'Weekly check', layout: withoutWatchTime },
      },
    ])
    expect(savesOf(api)).toEqual([
      { layout: { ...withoutWatchTime, from: { saved: id } }, view: 'everything' },
    ])
    expect(nameDialogOrNull()).toBeNull()
    expect(editBarOrNullIn(container)).toBeNull()
    expect(document.activeElement).toBe(sidebarLayoutItemIn(container))
    expect(trackCalls()).toEqual([[{ name: 'layout_saved_as_new' }]])

    const dialog = await openLayoutDialogFrom(container)
    expect(choicesOf(dialog)).toEqual([
      ['Everything', false, false],
      ['Revenue only', false, false],
      ['Weekly check', true, true],
    ])
    expect(savedLayoutsListIn(dialog)?.textContent).toContain('Weekly check')
  })

  test('with a saved layout current the bar offers "Save layout" and "Save as new layout"; "Save layout" updates the saved layout with the draft and saves it as the current layout, and sends layout_saved alone', async () => {
    const api = installFakeApi(fromSaved(weekly))
    api.savedLayouts = [weekly]
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    const bar = editBarIn(container)
    expect(buttonNamed(bar, saveLayoutText)).toBeTruthy()
    expect(buttonNamed(bar, saveAsNewLayoutText)).toBeTruthy()
    await click(buttonLabelled(container, 'Remove Charts'))
    vi.mocked(track).mockClear()

    await click(buttonNamed(editBarIn(container), saveLayoutText))

    const edited: Layout = { ...weekly.layout, cards: weekly.layout.cards.slice(0, 2) }
    expect(savedLayoutRequestsOf(api).filter(({ method }) => method !== 'GET')).toEqual([
      { method: 'PUT', path: `/api/me/layouts/${weeklyId}`, body: { layout: edited } },
    ])
    expect(api.savedLayouts).toEqual([{ ...weekly, layout: edited }])
    expect(savesOf(api)).toEqual([
      { layout: { ...edited, from: { saved: weeklyId } }, view: 'everything' },
    ])
    expect(editBarOrNullIn(container)).toBeNull()
    expect(trackCalls()).toEqual([[{ name: 'layout_saved' }]])
    expect(choicesOf(await openLayoutDialogFrom(container))).toEqual([
      ['Everything', false, false],
      ['Revenue only', false, false],
      ['Weekly check', true, true],
    ])
  })

  test('a name one of the saved layouts holds, in any case, keeps the name dialog open with its message and saves nothing; "Cancel" then closes it, saves nothing and leaves edit mode on', async () => {
    const api = installFakeApi(everythingSaved)
    api.savedLayouts = [weekly]
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))
    vi.mocked(track).mockClear()
    await click(buttonNamed(editBarIn(container), saveAsNewLayoutText))

    await nameLayoutIn('weekly CHECK')

    const dialog = nameDialog()
    expect(dialog.textContent).toContain(layoutNameTakenMessage)
    expect(nameFieldIn(dialog).value).toBe('weekly CHECK')
    expect(api.savedLayouts).toEqual([weekly])
    expect(savesOf(api)).toEqual([])
    expect(editBarOrNullIn(container)).not.toBeNull()

    await click(buttonNamed(dialog, layoutNameCancelText))

    expect(nameDialogOrNull()).toBeNull()
    expect(editBarOrNullIn(container)).not.toBeNull()
    expect(document.activeElement).toBe(buttonNamed(editBarIn(container), saveAsNewLayoutText))
    expect(api.savedLayouts).toEqual([weekly])
    expect(savesOf(api)).toEqual([])
    expect(trackCalls()).toEqual([])
  })

  test('a creator who holds 100 saved layouts is refused another: the name dialog stays open with its message, and nothing is saved', async () => {
    const api = installFakeApi(everythingSaved)
    const held = Array.from(
      { length: 100 },
      (_, index): SavedLayout => ({
        id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        name: `Layout ${index + 1}`,
        layout: weekly.layout,
      }),
    )
    api.savedLayouts = held
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))
    vi.mocked(track).mockClear()
    await click(buttonNamed(editBarIn(container), saveAsNewLayoutText))

    await nameLayoutIn('One more')

    const dialog = nameDialog()
    expect(dialog.textContent).toContain(layoutLimitMessage)
    expect(dialog.textContent).not.toContain(layoutNameTakenMessage)
    expect(nameFieldIn(dialog).value).toBe('One more')
    expect(api.savedLayouts).toEqual(held)
    expect(savesOf(api)).toEqual([])
    expect(editBarOrNullIn(container)).not.toBeNull()
    expect(trackCalls()).toEqual([])
  })

  test('"Save" in the name dialog waits for a name', async () => {
    installFakeApi(everythingSaved)
    const { container } = await render()
    await startEditMode(container)
    await click(buttonNamed(editBarIn(container), saveAsNewLayoutText))

    expect(buttonNamed(nameDialog(), layoutNameSaveText).disabled).toBe(true)
    await typeInto(nameFieldIn(nameDialog()), '   ')
    expect(buttonNamed(nameDialog(), layoutNameSaveText).disabled).toBe(true)
    await typeInto(nameFieldIn(nameDialog()), 'Weekly check')
    expect(buttonNamed(nameDialog(), layoutNameSaveText).disabled).toBe(false)
  })

  test('a saved layout applied from the dialog asks first, naming it, then saves a copy as the current layout and sends layout_applied with saved; an edit and "Done" change the current layout alone, until "Save layout"', async () => {
    const api = installFakeApi(everythingSaved)
    api.savedLayouts = [weekly]
    api.summaryDays = fakeDays
    const { container } = await render()
    const asked: string[] = []
    vi.stubGlobal('confirm', (message: string) => {
      asked.push(message)
      return true
    })
    vi.mocked(track).mockClear()

    await applyLayout(container, 'Weekly check')

    expect(asked).toEqual([applyLayoutQuestionOf('Weekly check')])
    expect(savesOf(api)).toEqual([{ ...fromSaved(weekly), view: 'everything' }])
    expect(summaryWidthsIn(container)).toEqual([
      ['revenue', 6],
      ['engagedViews', 6],
      ['charts', 12],
    ])
    expect(trackCalls()).toEqual([[{ name: 'layout_applied', layout: 'saved' }]])

    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Engaged views'))
    await click(buttonNamed(editBarIn(container), 'Done'))

    const edited: Layout = {
      ...weekly.layout,
      cards: weekly.layout.cards.filter(({ type }) => type !== 'engagedViews'),
    }
    expect(savesOf(api).at(-1)).toEqual({
      layout: { ...edited, from: { saved: weeklyId } },
      view: 'everything',
    })
    expect(api.savedLayouts).toEqual([weekly])
    expect(savedLayoutRequestsOf(api).filter(({ method }) => method !== 'GET')).toEqual([])
    expect(choicesOf(await openLayoutDialogFrom(container))).toEqual([
      ['Everything', false, false],
      ['Revenue only', false, false],
      ['Weekly check', true, true],
    ])
    await click(buttonNamed(layoutDialog(), 'Edit layout'))

    await click(buttonNamed(editBarIn(container), saveLayoutText))

    expect(api.savedLayouts).toEqual([{ ...weekly, layout: edited }])
    expect(JSON.stringify(trackCalls())).not.toContain('Weekly check')
  })

  test('a click on the current saved layout once it was edited applies the saved cards again (stillstats#196)', async () => {
    const cards = weekly.layout.cards.slice(1)
    const api = installFakeApi({ layout: { ...weekly.layout, cards, from: { saved: weeklyId } } })
    api.savedLayouts = [weekly]
    const { container } = await render()

    await applyLayout(container, 'Weekly check')

    expect(savesOf(api)).toEqual([{ ...fromSaved(weekly), view: 'everything' }])
  })

  test('"Rename" opens the name dialog filled with the name, and a new name renames it in the list, the layout dialog staying open; a name another holds is refused there; nothing is sent', async () => {
    const api = installFakeApi(everythingSaved)
    api.savedLayouts = [weekly, money]
    const { container } = await render()
    vi.mocked(track).mockClear()
    const dialog = await openLayoutDialogFrom(container)

    await click(buttonLabelled(dialog, renameLayoutLabelOf('Weekly check')))
    expect(accessibleNameOf(nameDialog(), false)).toBe(renameLayoutTitle)
    expect(nameFieldIn(nameDialog()).value).toBe('Weekly check')
    await nameLayoutIn('money')

    expect(nameDialog().textContent).toContain(layoutNameTakenMessage)
    expect(api.savedLayouts).toEqual([weekly, money])

    await nameLayoutIn('Monday check')

    expect(nameDialogOrNull()).toBeNull()
    expect(savedLayoutRequestsOf(api).filter(({ method }) => method !== 'GET')).toEqual([
      { method: 'PUT', path: `/api/me/layouts/${weeklyId}`, body: { name: 'money' } },
      { method: 'PUT', path: `/api/me/layouts/${weeklyId}`, body: { name: 'Monday check' } },
    ])
    expect(api.savedLayouts).toEqual([{ ...weekly, name: 'Monday check' }, money])
    expect(choicesOf(layoutDialog())).toEqual([
      ['Everything', true, true],
      ['Revenue only', false, false],
      ['Monday check', false, false],
      ['Money', false, false],
    ])
    expect(document.activeElement).toBe(
      buttonLabelled(layoutDialog(), renameLayoutLabelOf('Monday check')),
    )
    expect(savesOf(api)).toEqual([])
    expect(trackCalls()).toEqual([])
  })

  test('"Delete" asks first: a no keeps the layout, a yes deletes it from the list; nothing is sent', async () => {
    const api = installFakeApi(everythingSaved)
    api.savedLayouts = [weekly, money]
    const { container } = await render()
    const asked: string[] = []
    let answer = false
    vi.stubGlobal('confirm', (message: string) => {
      asked.push(message)
      return answer
    })
    vi.mocked(track).mockClear()
    const dialog = await openLayoutDialogFrom(container)

    await click(buttonLabelled(dialog, deleteLayoutLabelOf('Weekly check')))

    expect(asked).toEqual([deleteLayoutQuestionOf('Weekly check')])
    expect(api.savedLayouts).toEqual([weekly, money])
    expect(savedLayoutRequestsOf(api).filter(({ method }) => method !== 'GET')).toEqual([])

    answer = true
    await click(buttonLabelled(layoutDialog(), deleteLayoutLabelOf('Weekly check')))

    expect(savedLayoutRequestsOf(api).filter(({ method }) => method !== 'GET')).toEqual([
      { method: 'DELETE', path: `/api/me/layouts/${weeklyId}`, body: undefined },
    ])
    expect(api.savedLayouts).toEqual([money])
    expect(choicesOf(layoutDialog()).map(([name]) => name)).toEqual([
      'Everything',
      'Revenue only',
      'Money',
    ])
    expect(savesOf(api)).toEqual([])
    expect(trackCalls()).toEqual([])
  })

  test('deleting the saved layout the current layout came from leaves the summary as it is, with no layout marked and no "Save layout"', async () => {
    const api = installFakeApi(fromSaved(weekly))
    api.savedLayouts = [weekly]
    api.summaryDays = fakeDays
    const { container } = await render()
    const before = summaryWidthsIn(container)
    const dialog = await openLayoutDialogFrom(container)
    expect(choicesOf(dialog).at(-1)).toEqual(['Weekly check', true, true])

    await click(buttonLabelled(dialog, deleteLayoutLabelOf('Weekly check')))

    expect(choicesOf(layoutDialog())).toEqual([
      ['Everything', false, false],
      ['Revenue only', false, false],
    ])
    expect(savedLayoutsListIn(layoutDialog())).toBeNull()
    expect(summaryWidthsIn(container)).toEqual(before)
    expect(savesOf(api)).toEqual([])
    await click(buttonNamed(layoutDialog(), 'Edit layout'))
    expect(buttonsNamed(editBarIn(container), saveLayoutText)).toEqual([])
    expect(buttonNamed(editBarIn(container), saveAsNewLayoutText)).toBeTruthy()
  })

  test('a failed "Save as new layout" shows the failed save notice and leaves edit mode and the list as they were', async () => {
    const api = installFakeApi(everythingSaved)
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Watch hours'))
    vi.mocked(track).mockClear()
    api.failNext('POST /api/me/layouts')

    await click(buttonNamed(editBarIn(container), saveAsNewLayoutText))
    await nameLayoutIn('Weekly check')

    expect(toastText()).toBe(failedSaveNotice)
    expect(api.savedLayouts).toEqual([])
    expect(savesOf(api)).toEqual([])
    expect(editBarOrNullIn(container)).not.toBeNull()
    expect(editCardsIn(container).map((card) => card.dataset.cardType)).not.toContain('watchTime')
    expect(trackCalls()).toEqual([])
  })

  test('a failed "Save layout" shows the failed save notice and leaves edit mode and the saved layout as they were', async () => {
    const api = installFakeApi(fromSaved(weekly))
    api.savedLayouts = [weekly]
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    vi.mocked(track).mockClear()
    api.failNext(`PUT /api/me/layouts/${weeklyId}`)

    await click(buttonNamed(editBarIn(container), saveLayoutText))

    expect(toastText()).toBe(failedSaveNotice)
    expect(api.savedLayouts).toEqual([weekly])
    expect(savesOf(api)).toEqual([])
    expect(editBarOrNullIn(container)).not.toBeNull()
    expect(trackCalls()).toEqual([])
  })

  test('a failed "Save layout" leaves focus on "Save layout", so a keyboard user can press it again (stillstats#122)', async () => {
    const api = installFakeApi(fromSaved(weekly))
    api.savedLayouts = [weekly]
    api.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    const put = api.hold(`PUT /api/me/layouts/${weeklyId}`)
    const save = buttonNamed(editBarIn(container), saveLayoutText)

    save.focus()
    await click(save)
    // Chrome moves focus to the body once the focused button is disabled for the save, by the
    // focus fixup rule; happy-dom keeps it on the button, so the test moves it as Chrome does.
    expect(save.disabled).toBe(true)
    document.body.focus()
    expect(document.activeElement).toBe(document.body)
    await act(async () => put.fail())
    await settle()

    expect(toastText()).toBe(failedSaveNotice)
    expect(document.activeElement).toBe(buttonNamed(editBarIn(container), saveLayoutText))
  })

  test('a double click on "Save layout" sends one PUT and layout_saved once, and the button stays disabled until the API answers', async () => {
    const fake = installFakeApi(fromSaved(weekly))
    fake.savedLayouts = [weekly]
    fake.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    vi.mocked(track).mockClear()
    const put = fake.hold(`PUT /api/me/layouts/${weeklyId}`)

    // Both presses land before React draws again.
    const save = buttonNamed(editBarIn(container), saveLayoutText)
    await act(async () => {
      save.click()
      save.click()
    })
    await settle()
    expect(buttonNamed(editBarIn(container), saveLayoutText).disabled).toBe(true)
    await act(async () => put.release())
    await settle()

    const edited: Layout = { ...weekly.layout, cards: weekly.layout.cards.slice(0, 2) }
    expect(savedLayoutRequestsOf(fake).filter(({ method }) => method !== 'GET')).toEqual([
      { method: 'PUT', path: `/api/me/layouts/${weeklyId}`, body: { layout: edited } },
    ])
    expect(editBarOrNullIn(container)).toBeNull()
    expect(trackCalls()).toEqual([[{ name: 'layout_saved' }]])
  })

  test('edit mode started again while an earlier "Save layout" waits takes edits, and stays on with them and its focus when that save lands (stillstats#187)', async () => {
    const fake = installFakeApi(fromSaved(weekly))
    fake.savedLayouts = [weekly]
    fake.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    const put = fake.hold(`PUT /api/me/layouts/${weeklyId}`)
    await click(buttonNamed(editBarIn(container), saveLayoutText))
    await click(linkNamed(container, 'A video'))
    await click(linkNamed(container, 'Back to videos'))

    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Engaged views'))
    const focused = document.activeElement
    await act(async () => put.release())
    await settle()

    expect(editCardsIn(container).map((card) => card.dataset.cardType)).toEqual(['revenue'])
    expect(document.activeElement).toBe(focused)
  })

  test('a name typed in a later edit session stays when an earlier, cancelled "Save as new layout" lands (stillstats#187)', async () => {
    const fake = installFakeApi(everythingSaved)
    fake.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    const post = fake.hold('POST /api/me/layouts')
    await click(buttonNamed(editBarIn(container), saveAsNewLayoutText))
    await nameLayoutIn('Weekly check')
    await click(buttonNamed(nameDialog(), layoutNameCancelText))
    await click(linkNamed(container, 'A video'))
    await click(linkNamed(container, 'Back to videos'))

    await startEditMode(container)
    await click(buttonNamed(editBarIn(container), saveAsNewLayoutText))
    await typeInto(nameFieldIn(nameDialog()), 'Monday check')
    await act(async () => post.release())
    await settle()

    expect(fake.savedLayouts.map(({ name }) => name)).toEqual(['Weekly check'])
    expect(nameFieldIn(nameDialog()).value).toBe('Monday check')
  })

  test('an edit while "Save layout" waits for the API changes nothing, so the saved layout and the current layout end the same', async () => {
    const fake = installFakeApi(fromSaved(weekly))
    fake.savedLayouts = [weekly]
    fake.summaryDays = fakeDays
    const { container } = await render()
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    const put = fake.hold(`PUT /api/me/layouts/${weeklyId}`)

    await click(buttonNamed(editBarIn(container), saveLayoutText))
    await click(buttonLabelled(container, 'Remove Engaged views'))
    await act(async () => put.release())
    await settle()

    const edited: Layout = { ...weekly.layout, cards: weekly.layout.cards.slice(0, 2) }
    expect(fake.savedLayouts).toEqual([{ ...weekly, layout: edited }])
    expect(savesOf(fake)).toEqual([
      { layout: { ...edited, from: { saved: weeklyId } }, view: 'everything' },
    ])
    expect(editBarOrNullIn(container)).toBeNull()
  })

  test('a failed rename or delete shows the failed save notice and leaves the list as it was', async () => {
    const api = installFakeApi(everythingSaved)
    api.savedLayouts = [weekly]
    const { container } = await render()
    const dialog = await openLayoutDialogFrom(container)
    api.failNext(`PUT /api/me/layouts/${weeklyId}`)

    await click(buttonLabelled(dialog, renameLayoutLabelOf('Weekly check')))
    await nameLayoutIn('Monday check')

    expect(toastText()).toBe(failedSaveNotice)
    expect(choicesOf(layoutDialog()).at(-1)).toEqual(['Weekly check', false, false])

    await click(buttonNamed(nameDialog(), layoutNameCancelText))
    api.failNext(`DELETE /api/me/layouts/${weeklyId}`)
    await click(buttonLabelled(layoutDialog(), deleteLayoutLabelOf('Weekly check')))

    expect(toastText()).toBe(failedSaveNotice)
    expect(api.savedLayouts).toEqual([weekly])
    expect(choicesOf(layoutDialog()).at(-1)).toEqual(['Weekly check', false, false])
  })

  test('a failed read of the saved layouts says so, and the dialog lists the built-in layouts alone', async () => {
    const api = installFakeApi(everythingSaved)
    api.savedLayouts = [weekly]
    // App renders under StrictMode, so it reads twice.
    api.failNext('GET /api/me/layouts')
    api.failNext('GET /api/me/layouts')
    const { container } = await render()

    expect(alertOf(container)).not.toBeNull()
    expect(choicesOf(await openLayoutDialogFrom(container)).map(([name]) => name)).toEqual([
      'Everything',
      'Revenue only',
    ])
  })
})

/**
 * The first-run choice (stillstats#132): the region named by its "Choose a layout" heading, or null
 * with none on view.
 */
function layoutStartOrNullIn(container: HTMLElement): HTMLElement | null {
  const heading = [...container.querySelectorAll('h2')].find(
    (each) => each.textContent === 'Choose a layout',
  )
  return heading?.closest('section') ?? null
}

function layoutStartIn(container: HTMLElement): HTMLElement {
  const start = layoutStartOrNullIn(container)
  if (!start) throw new Error('No "Choose a layout" on view')
  return start
}

/** The choice's buttons in order, each its name and the text that describes it. */
function layoutStartChoicesIn(start: HTMLElement) {
  return [...start.querySelectorAll<HTMLButtonElement>('button')].map((button) => ({
    name: button.textContent,
    description: (button.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim(),
  }))
}

/** The empty grid's place (stillstats#132), holding "Add card" and "Choose default layout", or null. */
function emptyGridOrNullIn(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('.empty-grid')
}

function emptyGridIn(container: HTMLElement): HTMLElement {
  const grid = emptyGridOrNullIn(container)
  if (!grid) throw new Error('No empty grid on view')
  return grid
}

/** The names of the buttons the empty grid holds, in order. */
function emptyGridButtonsIn(container: HTMLElement): (string | null)[] {
  return [...emptyGridIn(container).querySelectorAll('button')].map((each) => each.textContent)
}

// The first run and the empty grid (stillstats#132): a user whose preferences hold no layout, one
// created since layouts, sees "Choose a layout" in the channel summary's place, whose Everything and
// Revenue only apply at once and whose "Start blank" opens edit mode on an empty grid. A layout of no
// cards, in edit mode or not, shows "Add card" and "Choose default layout", which opens the same
// choice. No step here asks the creator to confirm, so `confirm` is a spy each test expects unused.
describe('the first run and the empty grid (stillstats#132)', () => {
  const fakeDays = [
    { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]
  const blank: Layout = { version: 1, cards: [], audience: true, retention: true }
  const revenueOnlyHint = 'Revenue only shows your estimated revenue and hides the other numbers.'
  const firstRunChoices = [
    { name: 'Everything', description: '' },
    { name: 'Revenue only', description: revenueOnlyHint },
    { name: 'Start blank', description: '' },
  ]
  const summaryCardsIn = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLElement>('.summary-grid > [data-card-type]')].map(
      (each) => each.dataset.cardType,
    )
  // Everything's cards, each drawn, the impressions and CTR cards on a free channel too
  // (stillstats#133).
  const everythingTypes = [
    'engagedViews',
    'watchTime',
    'revenue',
    'views',
    'subscribersGained',
    'averageViewDuration',
    'averageViewPercentage',
    'impressions',
    'ctr',
    'subscribers',
    'getMoreViews',
    'charts',
    'numbersTable',
  ]
  const navLinksIn = (container: HTMLElement) =>
    [...(sidebarNavIn(container)?.querySelectorAll('a') ?? [])].map((each) => each.textContent)
  const channelHeadingIn = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('h1.visually-hidden')
  let confirm: ReturnType<typeof vi.fn>

  /** A user created since layouts, whose preferences the server holds hold no layout. */
  function firstRunApi(preferences: Preferences = {}): FakeApi {
    const api = installFakeApi()
    api.preferences = preferences
    api.summaryDays = fakeDays
    return api
  }

  beforeEach(() => {
    confirm = vi.fn(() => true)
    vi.stubGlobal('confirm', confirm)
  })

  describe('the first run', () => {
    test('a user with no layout sees "Choose a layout" in the summary\'s place: Everything, Revenue only described by its line, then "Start blank", and no card', async () => {
      firstRunApi()
      vi.mocked(track).mockClear()
      const { container } = await render()

      expect(layoutStartChoicesIn(layoutStartIn(container))).toEqual(firstRunChoices)
      expect(container.querySelectorAll('[data-card-type]')).toHaveLength(0)
      expect(emptyGridOrNullIn(container)).toBeNull()
      // The list under it is read as before, and loading the app sends no layout event.
      expect(linkNamed(container, 'A video')).toBeTruthy()
      expect(
        vi.mocked(track).mock.calls.filter(([event]) => event.name.startsWith('layout_')),
      ).toEqual([])
    })

    // The page carries no bootstrap here, as when the server's read of it failed (`web-entry.ts`),
    // so the app reads the preferences itself.
    test("before the preferences read lands, the summary's place holds no card the choice then replaces (stillstats#183)", async () => {
      const api = firstRunApi()
      const read = api.hold('GET /api/me/preferences')
      const { container } = await render()
      const before = summaryCardsIn(container)

      await act(async () => read.release())
      await settle()

      expect(layoutStartOrNullIn(container)).not.toBeNull()
      expect(summaryCardsIn(container)).toEqual([])
      expect(before).toEqual([])
    })

    test.for([
      ['the default', undefined],
      ['Everything', everythingSaved],
      ['Revenue only', revenueOnlySaved],
    ] as const)('a user with a layout, %s, never sees it', async ([, saved]) => {
      installFakeApi(saved).summaryDays = fakeDays
      const { container } = await render()

      expect(layoutStartOrNullIn(container)).toBeNull()
      expect(summaryCardsIn(container).length).toBeGreaterThan(0)
    })

    test('"Reset preferences" gives a first-run user Everything, and the choice goes', async () => {
      const api = firstRunApi()
      const { container } = await render('settings')

      await click(buttonNamed(container, 'Reset preferences'))
      await click(sidebarLink(container, videosLinkText))

      expect(api.preferences).toEqual(everythingSaved)
      expect(layoutStartOrNullIn(container)).toBeNull()
      expect(summaryCardsIn(container)).toEqual(everythingTypes)
    })

    test("a failed preferences read shows Everything's summary, not the choice, as it cannot tell a new user from one with a layout", async () => {
      const api = firstRunApi()
      api.failNext('GET /api/me/preferences')
      const { container } = await render()

      expect(layoutStartOrNullIn(container)).toBeNull()
      expect(summaryCardsIn(container)).toEqual(everythingTypes)
    })

    test('in a window after publish, which draws no summary, the choice does not show', async () => {
      firstRunApi()
      const { container } = await render('?window=first7')

      expect(layoutStartOrNullIn(container)).toBeNull()
    })

    test('the layout dialog of a first-run user marks no layout current, and a pick there applies with no confirmation', async () => {
      const api = firstRunApi()
      const { container } = await render()

      const dialog = await openLayoutDialogFrom(container)
      expect(
        layoutChoicesIn(dialog).map(({ name, current, marked }) => [name, current, marked]),
      ).toEqual([
        ['Everything', false, false],
        ['Revenue only', false, false],
      ])

      await click(layoutButtonNamed(dialog, 'Everything'))

      expect(confirm).not.toHaveBeenCalled()
      expect(savesOf(api)).toEqual([{ ...everythingSaved, view: 'everything' }])
      expect(layoutStartOrNullIn(container)).toBeNull()
    })

    test('"Edit layout" then "Done" keeps the Everything the first-run user saw in edit mode: it saves it, and the choice does not come back', async () => {
      const api = firstRunApi()
      const { container } = await render()

      await startEditMode(container)
      expect(summaryCardsIn(container)).toEqual(everythingTypes)
      await click(buttonNamed(editBarIn(container), 'Done'))

      expect(savesOf(api)).toEqual([{ ...everythingSaved, view: 'everything' }])
      expect(editBarOrNullIn(container)).toBeNull()
      expect(layoutStartOrNullIn(container)).toBeNull()
      expect(summaryCardsIn(container)).toEqual(everythingTypes)
    })

    test('a press on Everything draws its grid at once, saves its copy with the view once, asks nothing, sends layout_applied with everything, and moves focus to the channel heading', async () => {
      const api = firstRunApi()
      const { container } = await render()
      vi.mocked(track).mockClear()

      await click(buttonNamed(layoutStartIn(container), 'Everything'))

      expect(layoutStartOrNullIn(container)).toBeNull()
      expect(summaryCardsIn(container)).toEqual(everythingTypes)
      expect(savesOf(api)).toEqual([{ ...everythingSaved, view: 'everything' }])
      expect(confirm).not.toHaveBeenCalled()
      expect(vi.mocked(track).mock.calls).toEqual([
        [{ name: 'layout_applied', layout: 'everything' }],
      ])
      expect(document.activeElement).toBe(channelHeadingIn(container))
      expect(channelHeadingIn(container)?.getAttribute('tabindex')).toBe('-1')
    })

    test('a press on Revenue only applies it at once, saves its copy with the view, and takes Audience and Retention out of the nav', async () => {
      const api = firstRunApi()
      const { container } = await render()
      expect(navLinksIn(container)).toContain(audienceLinkText)
      vi.mocked(track).mockClear()

      await click(buttonNamed(layoutStartIn(container), 'Revenue only'))

      // Without revenue consent, the charts and the numbers table draw nothing (stillstats#163).
      expect(summaryCardsIn(container)).toEqual(['revenue', 'getMoreViews'])
      expect(savesOf(api)).toEqual([{ ...revenueOnlySaved, view: 'revenue' }])
      expect(confirm).not.toHaveBeenCalled()
      expect(vi.mocked(track).mock.calls).toEqual([
        [{ name: 'layout_applied', layout: 'revenue_only' }],
      ])
      expect(navLinksIn(container)).not.toContain(audienceLinkText)
      expect(navLinksIn(container)).not.toContain(retentionLinkText)
    })

    test.for(['Everything', 'Revenue only'])(
      'a failed save of %s shows the failed save notice and the choice again',
      async (name) => {
        const api = firstRunApi()
        const { container } = await render()

        api.failNext(savePreferences)
        await click(buttonNamed(layoutStartIn(container), name))

        expect(toastText()).toBe(failedSaveNotice)
        expect(layoutStartChoicesIn(layoutStartIn(container))).toEqual(firstRunChoices)
      },
    )

    test('"Start blank" opens edit mode on an empty grid with Audience and Retention on and focus on the bar\'s "Add card", sends layout_start_blank alone, and "Done" saves the blank layout, whose empty grid then shows outside edit mode', async () => {
      const api = firstRunApi()
      const { container } = await render()
      vi.mocked(track).mockClear()

      await click(buttonNamed(layoutStartIn(container), 'Start blank'))

      const bar = editBarIn(container)
      expect(layoutStartOrNullIn(container)).toBeNull()
      expect(editCardsIn(container)).toEqual([])
      expect(emptyGridButtonsIn(container)).toEqual(['Add card', 'Choose default layout'])
      expect(switchNamed(bar, 'Audience').checked).toBe(true)
      expect(switchNamed(bar, 'Retention').checked).toBe(true)
      expect(document.activeElement).toBe(buttonNamed(bar, 'Add card'))
      expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'layout_start_blank' }]])
      expect(savesOf(api)).toEqual([])

      await click(buttonNamed(bar, 'Done'))

      expect(savesOf(api)).toEqual([{ layout: blank, view: 'everything' }])
      expect(editBarOrNullIn(container)).toBeNull()
      expect(layoutStartOrNullIn(container)).toBeNull()
      expect(emptyGridButtonsIn(container)).toEqual(['Add card', 'Choose default layout'])
      expect(vi.mocked(track).mock.calls).toEqual([[{ name: 'layout_start_blank' }]])
      expect(confirm).not.toHaveBeenCalled()
    })
  })

  describe('the empty grid', () => {
    test('a saved layout of no cards shows "Add card" and "Choose default layout", and no "Choose a layout"; "Choose default layout" shows the choice with focus on Everything, and Revenue only applies with no confirmation', async () => {
      const api = installFakeApi({ layout: blank })
      api.summaryDays = fakeDays
      const { container } = await render()
      vi.mocked(track).mockClear()

      expect(emptyGridButtonsIn(container)).toEqual(['Add card', 'Choose default layout'])
      expect(layoutStartOrNullIn(container)).toBeNull()
      expect(container.querySelectorAll('[data-card-type]')).toHaveLength(0)

      await click(buttonNamed(emptyGridIn(container), 'Choose default layout'))

      const start = layoutStartIn(container)
      expect(layoutStartChoicesIn(start)).toEqual(firstRunChoices)
      expect(document.activeElement).toBe(buttonNamed(start, 'Everything'))

      await click(buttonNamed(start, 'Revenue only'))

      expect(confirm).not.toHaveBeenCalled()
      expect(savesOf(api)).toEqual([{ ...revenueOnlySaved, view: 'revenue' }])
      expect(vi.mocked(track).mock.calls).toEqual([
        [{ name: 'layout_applied', layout: 'revenue_only' }],
      ])
      expect(emptyGridOrNullIn(container)).toBeNull()
      // Without revenue consent, the charts and the numbers table draw nothing (stillstats#163).
      expect(summaryCardsIn(container)).toEqual(['revenue', 'getMoreViews'])
    })

    test('outside edit mode, "Start blank" over a saved layout of no cards drafts the blank layout: Audience and Retention on and no "Save layout", and "Done" saves it with no source (stillstats#182)', async () => {
      const id = '00000000-0000-4000-9000-000000000001'
      const emptied: Layout = { ...blank, audience: false, retention: false }
      const api = installFakeApi({ layout: { ...emptied, from: { saved: id } } })
      api.savedLayouts = [{ id, name: 'Weekly check', layout: emptied }]
      api.summaryDays = fakeDays
      const { container } = await render()

      await click(buttonNamed(emptyGridIn(container), 'Choose default layout'))
      await click(buttonNamed(layoutStartIn(container), 'Start blank'))

      const bar = editBarIn(container)
      expect(switchNamed(bar, 'Audience').checked).toBe(true)
      expect(switchNamed(bar, 'Retention').checked).toBe(true)
      expect(buttonsNamed(bar, saveLayoutText)).toEqual([])

      await click(buttonNamed(bar, 'Done'))

      expect(savesOf(api)).toEqual([{ layout: blank, view: 'everything' }])
      expect(api.savedLayouts[0]?.layout).toEqual(emptied)
    })

    test('in edit mode, removing every card shows the two buttons in the grid; "Choose default layout" there offers Everything and Revenue only alone, and a press applies at once, ends edit mode and saves the built-in copy', async () => {
      const api = installFakeApi(revenueOnlySaved)
      api.summaryDays = fakeDays
      const { container } = await render()
      await startEditMode(container)
      expect(emptyGridOrNullIn(container)).toBeNull()
      for (const name of ['Estimated revenue', 'Get more views', 'Charts', 'Numbers table']) {
        await click(buttonLabelled(container, `Remove ${name}`))
      }
      vi.mocked(track).mockClear()

      expect(emptyGridButtonsIn(container)).toEqual(['Add card', 'Choose default layout'])
      expect(editBarOrNullIn(container)).not.toBeNull()

      await click(buttonNamed(emptyGridIn(container), 'Choose default layout'))

      const start = layoutStartIn(container)
      expect(layoutStartChoicesIn(start)).toEqual(firstRunChoices.slice(0, 2))
      expect(document.activeElement).toBe(buttonNamed(start, 'Everything'))

      await click(buttonNamed(start, 'Everything'))

      expect(confirm).not.toHaveBeenCalled()
      expect(editBarOrNullIn(container)).toBeNull()
      expect(savesOf(api)).toEqual([{ ...everythingSaved, view: 'everything' }])
      expect(vi.mocked(track).mock.calls).toEqual([
        [{ name: 'layout_applied', layout: 'everything' }],
      ])
      expect(summaryCardsIn(container)).toEqual(everythingTypes)
    })

    test('in edit mode, a failed save of a pick from "Choose default layout" says so and keeps edit mode and the draft (stillstats#185)', async () => {
      const api = installFakeApi(revenueOnlySaved)
      api.summaryDays = fakeDays
      const { container } = await render()
      await startEditMode(container)
      for (const name of ['Estimated revenue', 'Get more views', 'Charts', 'Numbers table']) {
        await click(buttonLabelled(container, `Remove ${name}`))
      }
      await click(buttonNamed(emptyGridIn(container), 'Choose default layout'))
      api.failNext(savePreferences)

      await click(buttonNamed(layoutStartIn(container), 'Everything'))

      expect(toastText()).toBe(failedSaveNotice)
      expect(summaryCardsIn(container)).toEqual([])
      expect(editBarOrNullIn(container)).not.toBeNull()
    })

    test('in edit mode, the empty grid\'s "Add card" adds the card as the bar\'s does', async () => {
      const api = installFakeApi({ layout: blank })
      api.summaryDays = fakeDays
      const { container } = await render()
      await startEditMode(container)

      await addCardFrom(buttonNamed(emptyGridIn(container), 'Add card'), 'Watch hours')

      expect(editCardsIn(container).map((each) => each.dataset.cardType)).toEqual(['watchTime'])
      expect(document.activeElement).toBe(editCardOf(container, 'watchTime'))
      expect(emptyGridOrNullIn(container)).toBeNull()
    })

    test('outside edit mode, the empty grid\'s "Add card" starts edit mode with the card picked, focused, and the bar on view, and sends no event', async () => {
      const api = installFakeApi({ layout: blank })
      api.summaryDays = fakeDays
      const { container } = await render()
      vi.mocked(track).mockClear()

      await addCardFrom(buttonNamed(emptyGridIn(container), 'Add card'), 'Estimated revenue')

      expect(editBarOrNullIn(container)).not.toBeNull()
      expect(editCardsIn(container).map((each) => each.dataset.cardType)).toEqual(['revenue'])
      expect(document.activeElement).toBe(editCardOf(container, 'revenue'))
      expect(emptyGridOrNullIn(container)).toBeNull()
      expect(vi.mocked(track)).not.toHaveBeenCalled()

      await click(buttonNamed(editBarIn(container), 'Done'))

      expect(savesOf(api)).toEqual([
        { layout: { ...blank, cards: [{ type: 'revenue', width: 4 }] }, view: 'everything' },
      ])
    })

    test('the layout dialog on an empty layout applies a pick with no confirmation', async () => {
      const api = installFakeApi({ layout: blank })
      api.summaryDays = fakeDays
      const { container } = await render()

      await applyLayout(container, 'Everything')

      expect(confirm).not.toHaveBeenCalled()
      expect(savesOf(api)).toEqual([{ ...everythingSaved, view: 'everything' }])
      expect(emptyGridOrNullIn(container)).toBeNull()
    })
  })

  describe('below 48rem, where edit mode is not offered', () => {
    beforeEach(() => setViewport({ width: 375, height: 812 }))
    afterEach(() => setViewport({ width: 1024, height: 768 }))

    test('the first-run choice holds Everything and Revenue only, and no "Start blank"', async () => {
      firstRunApi()
      const { container } = await render()

      expect(layoutStartChoicesIn(layoutStartIn(container))).toEqual(firstRunChoices.slice(0, 2))
    })

    test('the empty grid holds "Choose default layout" and no "Add card", and its choice no "Start blank"', async () => {
      installFakeApi({ layout: blank }).summaryDays = fakeDays
      const { container } = await render()

      expect(emptyGridButtonsIn(container)).toEqual(['Choose default layout'])

      await click(buttonNamed(emptyGridIn(container), 'Choose default layout'))

      expect(layoutStartChoicesIn(layoutStartIn(container))).toEqual(firstRunChoices.slice(0, 2))
    })
  })
})
