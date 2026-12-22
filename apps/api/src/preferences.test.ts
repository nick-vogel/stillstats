// Limits: these tests stand in for Google with packages/fake-google, so they cannot observe live
// Google consent or the scopes a real sign-in grants; they check only how preferences are
// validated and saved. The human step is Nick signing in on the deployed product and reading his
// own channel.
import {
  appliedCopyOf,
  builtInLayoutKeys,
  chartCards,
  chartGroupings,
  chartModes,
  type Layout,
  type Preferences,
  pageSizes,
  revenueCurrencies,
  singleChartCards,
  themes,
  viewPreferences,
  visibilities,
} from '@creator-analytics/api-types'
import { preferences } from '@creator-analytics/database'
import { seedUser, test } from '@creator-analytics/database/testing'
import { eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import type { Browser } from '../test/browser.ts'
import { savePreferences, signIn } from '../test/flows.ts'
import { productionWithFlags, startApi } from '../test/start-api.ts'
import { savePreferences as savePreferenceValues } from './preferences.ts'

// The app versions of the test build's release notes, fixtureContentRoot's.
const appVersionsInTheBuild = ['2026.11.9', '2026.11.9.1']

const creator = { sub: '507291', email: 'preferences@example.com', name: 'A Creator' }
const otherCreator = { sub: '607291', email: 'preferences-other@example.com', name: 'Another' }

async function answerOf(response: Response): Promise<{ status: number; body: unknown }> {
  return { status: response.status, body: await response.json() }
}

async function read(browser: Browser) {
  return answerOf(await browser.fetch('/api/me/preferences'))
}

// A raw body, for the ones the web app never sends: malformed JSON, or values outside the types.
async function put(browser: Browser, body: string) {
  return answerOf(
    await browser.fetch('/api/me/preferences', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body,
    }),
  )
}

async function save(browser: Browser, preferences: Preferences) {
  return answerOf(await savePreferences(browser, preferences))
}

// A layout of the creator's own, from no built-in layout: the engaged views card twice and the
// revenue card, with Audience on and Retention off.
const mixedLayout: Layout = {
  version: 1,
  cards: [
    { type: 'engagedViews', width: 6 },
    { type: 'revenue', width: 3 },
    { type: 'engagedViews', width: 12 },
  ],
  audience: true,
  retention: false,
}

// The id of a saved layout, as the current layout records the one it came from (stillstats#131).
// The preferences check only its form, so it needs no saved layout behind it.
const savedLayoutId = '3f2b8c1e-4d5a-4b6c-9e7f-0a1b2c3d4e5f'

// A PUT body of a layout, with `change` laid over Everything's copy, for the refusals.
function layoutBody(change: Record<string, unknown>): string {
  return JSON.stringify({ layout: { ...appliedCopyOf('everything'), ...change } })
}

// Written out rather than read from the API types, so a change to the defaults shows here.
const answerDefaults = { compareToEarlierRange: true, chartGrouping: 'day' } as const

describe('seam 1: the signed-in user’s preferences', () => {
  // A user created after migration 0051, as every user who signs in here is, holds no layout
  // either: only that user is asked to choose one (stillstats#126). The migration's own test shows
  // that each user before it got one.
  test('GET with no saved preference answers only the comparison switch on and the grouping by day', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)

    expect(await read(browser)).toEqual({ status: 200, body: answerDefaults })
  })

  test('PUT of one value saves it and leaves the other saved values', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)
    await save(browser, { chartMode: 'aggregate', pageSize: 25 })

    const saved = await save(browser, { pageSize: 50 })

    expect(saved).toEqual({
      status: 200,
      body: { ...answerDefaults, chartMode: 'aggregate', pageSize: 50 },
    })
    expect(await read(browser)).toEqual(saved)
  })

  test('DELETE clears every saved preference, so the comparison switch is on and the grouping by day, and sets the layout back to Everything', async ({
    web,
  }) => {
    // Everything as it is without the Average viewed card, whatever flags the suite runs on
    // (stillstats#634); the tests below give it with the flag on.
    const browser = await signIn(
      await startApi(web, {
        clientSettings: productionWithFlags({ release_average_viewed: false }),
      }),
      creator,
    )
    await save(browser, {
      compareToEarlierRange: false,
      chartGrouping: 'quarter',
      chartMode: 'aggregate',
      currency: 'EUR',
      revenueSources: true,
      rpmAdsAndPremiumOnly: true,
      sidebarOpen: false,
      supportPromptDismissed: true,
      upgradePromptDismissed: true,
      theme: 'dark',
      view: 'revenue',
      layout: appliedCopyOf('revenue_only'),
      whatsNewMarker: '2026.11.9',
    })
    // A clear proves nothing unless the values were saved first.
    expect(await read(browser)).toEqual({
      status: 200,
      body: {
        compareToEarlierRange: false,
        chartGrouping: 'quarter',
        chartMode: 'aggregate',
        currency: 'EUR',
        revenueSources: true,
        rpmAdsAndPremiumOnly: true,
        sidebarOpen: false,
        supportPromptDismissed: true,
        upgradePromptDismissed: true,
        theme: 'dark',
        view: 'revenue',
        layout: appliedCopyOf('revenue_only'),
        whatsNewMarker: '2026.11.9',
      },
    })

    const response = await browser.fetch('/api/me/preferences', { method: 'DELETE' })

    const everything = { ...answerDefaults, layout: appliedCopyOf('everything') }
    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: everything,
    })
    expect(await read(browser)).toEqual({ status: 200, body: everything })
  })

  // The Average viewed card (stillstats#634) sits behind `release_average_viewed`: a reset gives
  // Everything with it only while the flag is on.
  test.for([
    ['on', true, ['averageViewDuration', 'averageViewPercentage', 'impressions']],
    ['off', false, ['averageViewDuration', 'impressions']],
  ] as const)(
    'with release_average_viewed %s, DELETE sets the layout to Everything, holding the Average viewed card a third of the row wide right after average view duration only with the flag on',
    async ([_state, on, around], { web }) => {
      const api = await startApi(web, {
        clientSettings: productionWithFlags({ release_average_viewed: on }),
      })
      const browser = await signIn(api, creator)

      const response = await browser.fetch('/api/me/preferences', { method: 'DELETE' })

      const { layout } = (await response.json()) as Preferences
      const types = layout?.cards.map(({ type }) => type) ?? []
      const at = types.indexOf('averageViewDuration')
      expect(types.slice(at, at + around.length)).toEqual(around)
      expect(layout?.cards.find(({ type }) => type === 'averageViewPercentage')).toEqual(
        on ? { type: 'averageViewPercentage', width: 4 } : undefined,
      )
      expect(layout?.from).toEqual({ builtIn: 'everything' })
      expect(await read(browser)).toEqual({ status: 200, body: { ...answerDefaults, layout } })
    },
  )

  // The layout check takes the card with the flag on or off, so production's image, the flag off,
  // reads a layout staging saved with it on (stillstats#634).
  test.for([
    ['on', true],
    ['off', false],
  ] as const)(
    'with release_average_viewed %s, PUT of a layout holding the Average viewed card, at its minimum width, saves it as any card',
    async ([_state, on], { web }) => {
      const api = await startApi(web, {
        clientSettings: productionWithFlags({ release_average_viewed: on }),
      })
      const browser = await signIn(api, creator)
      const layout: Layout = {
        ...mixedLayout,
        cards: [...mixedLayout.cards, { type: 'averageViewPercentage', width: 3 }],
      }

      expect(await save(browser, { layout })).toMatchObject({ status: 200 })
      expect(await read(browser)).toEqual({ status: 200, body: { ...answerDefaults, layout } })
    },
  )

  test('PUT of a layout holding the Subscribers card, at its minimum width, saves it as any card (stillstats#152)', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)
    const layout: Layout = {
      ...mixedLayout,
      cards: [...mixedLayout.cards, { type: 'subscribers', width: 3 }],
    }

    expect(await save(browser, { layout })).toMatchObject({ status: 200 })
    expect(await read(browser)).toEqual({ status: 200, body: { ...answerDefaults, layout } })
  })

  test.for([
    ['a page size outside 10, 25 and 50', '{"pageSize":20}'],
    ['an unknown preference', '{"fontSize":"large"}'],
    ['null', 'null'],
    ['an array', '[]'],
    ['a null value', '{"chartMode":null}'],
    ['a string for a column', '{"viewsColumn":"true"}'],
    ['a string for the revenue sources', '{"revenueSources":"true"}'],
    ['a string for the RPM switch', '{"rpmAdsAndPremiumOnly":"true"}'],
    ['a string for the sidebar', '{"sidebarOpen":"false"}'],
    ['a string for the comparison switch', '{"compareToEarlierRange":"false"}'],
    ['a number for the comparison switch', '{"compareToEarlierRange":0}'],
    ['a null comparison switch', '{"compareToEarlierRange":null}'],
    ['a grouping outside day, week, month and quarter', '{"chartGrouping":"year"}'],
    ['a grouping in another case', '{"chartGrouping":"Week"}'],
    ['a null grouping', '{"chartGrouping":null}'],
    ['a number for the grouping', '{"chartGrouping":7}'],
    ['a lower-case currency', '{"currency":"eur"}'],
    ['a currency ISO 4217 does not name', '{"currency":"ABC"}'],
    // ISO 4217 names ISK, and the runtime knows it, but Google's Analytics API does not take it.
    ['a currency Google does not document', '{"currency":"ISK"}'],
    ['a false support prompt dismissal', '{"supportPromptDismissed":false}'],
    // The server stamps the dismissal's time, so a time the client sends is refused.
    [
      'a time for the support prompt dismissal',
      '{"supportPromptDismissed":"2026-11-04T00:00:00Z"}',
    ],
    ['a false upgrade prompt dismissal', '{"upgradePromptDismissed":false}'],
    [
      'a time for the upgrade prompt dismissal',
      '{"upgradePromptDismissed":"2026-11-18T00:00:00Z"}',
    ],
    // The test build holds the app versions 2026.11.9 and 2026.11.9.1, and the extension's 1.0.0.
    ['an app version the build holds no note for', '{"whatsNewMarker":"2026.11.8"}'],
    ['an extension version for the marker', '{"whatsNewMarker":"1.0.0"}'],
    ['a number for the marker', '{"whatsNewMarker":2026.11}'],
    ['a string that is no version for the marker', '{"whatsNewMarker":"latest"}'],
    ['an unknown theme', '{"theme":"sepia"}'],
    ['a theme in another case', '{"theme":"Dark"}'],
    ['a null theme', '{"theme":null}'],
    ['a boolean for the theme', '{"theme":true}'],
    ['an unknown view', '{"view":"mode"}'],
    ['a view in another case', '{"view":"Revenue"}'],
    ['a null view', '{"view":null}'],
    ['a boolean for the view', '{"view":true}'],
    ['malformed JSON', '{"chartMode":'],
  ] as const)(
    'PUT of %s is refused as invalid_preference and saves nothing',
    async ([, body], { web }) => {
      const browser = await signIn(await startApi(web), creator)
      await save(browser, { chartMode: 'aggregate' })

      expect(await put(browser, body)).toEqual({
        status: 400,
        body: { error: 'invalid_preference' },
      })
      expect(await read(browser)).toEqual({
        status: 200,
        body: { ...answerDefaults, chartMode: 'aggregate' },
      })
    },
  )

  // The layout is checked against the card catalog (stillstats#126). Each refusal leaves the
  // layout saved before it, so the check is on the layout, not on an unknown key.
  test.for([
    ['a layout with an unknown card type', layoutBody({ cards: [{ type: 'notACard', width: 4 }] })],
    [
      'a layout with a card narrower than its minimum',
      layoutBody({ cards: [{ type: 'charts', width: 5 }] }),
    ],
    [
      'a layout with a Subscribers card narrower than its minimum',
      layoutBody({ cards: [{ type: 'subscribers', width: 2 }] }),
    ],
    [
      'a layout with a card wider than the grid',
      layoutBody({ cards: [{ type: 'revenue', width: 13 }] }),
    ],
    ['a layout with a fractional width', layoutBody({ cards: [{ type: 'revenue', width: 4.5 }] })],
    [
      'a layout with an extra key on a card',
      layoutBody({ cards: [{ type: 'revenue', width: 4, height: 2 }] }),
    ],
    ['a layout of an unknown format version', layoutBody({ version: 2 })],
    [
      'a layout with no cards',
      JSON.stringify({ layout: { version: 1, audience: true, retention: true } }),
    ],
    ['a layout with an extra key', layoutBody({ metrics: ['revenue'] })],
    ['a layout with a string switch', layoutBody({ audience: 'true' })],
    ['a layout from an unknown built-in layout', layoutBody({ from: { builtIn: 'compact' } })],
    // A saved layout's id is a lower-case UUID (stillstats#131), and a source names one layout.
    ['a layout from a malformed saved id', layoutBody({ from: { saved: 'not-a-uuid' } })],
    ['a layout from a number for a saved id', layoutBody({ from: { saved: 7 } })],
    [
      'a layout from an upper-case saved id',
      layoutBody({ from: { saved: savedLayoutId.toUpperCase() } }),
    ],
    [
      'a layout from both a built-in and a saved layout',
      layoutBody({ from: { builtIn: 'everything', saved: savedLayoutId } }),
    ],
    ['a layout from an empty source', layoutBody({ from: {} })],
    [
      'a layout of more than 32 cards',
      layoutBody({ cards: Array.from({ length: 33 }, () => ({ type: 'revenue', width: 3 })) }),
    ],
    ['a null layout', '{"layout":null}'],
    ['a string for the layout', '{"layout":"everything"}'],
  ] as const)(
    'PUT of %s is refused as invalid_preference and keeps the saved layout',
    async ([, body], { web }) => {
      const browser = await signIn(await startApi(web), creator)
      const saved = await save(browser, { layout: appliedCopyOf('revenue_only') })
      expect(saved).toEqual({
        status: 200,
        body: { ...answerDefaults, layout: appliedCopyOf('revenue_only') },
      })

      expect(await put(browser, body)).toEqual({
        status: 400,
        body: { error: 'invalid_preference' },
      })
      expect(await read(browser)).toEqual(saved)
    },
  )

  // The chart choice is a set of the charts the app knows (stillstats#289). Each refusal leaves the
  // choice saved before it, so the check is on the set, not on an unknown key.
  test.for([
    ['a chart choice naming a chart the app does not know', '{"chartChoice":["likes"]}'],
    ['a chart choice naming a chart twice', '{"chartChoice":["rpm","rpm"]}'],
    ['a string for the chart choice', '{"chartChoice":"rpm"}'],
    ['a null chart choice', '{"chartChoice":null}'],
    ['a number inside the chart choice', '{"chartChoice":[3]}'],
  ] as const)(
    'PUT of %s is refused as invalid_preference and keeps the saved chart choice',
    async ([, body], { web }) => {
      const browser = await signIn(await startApi(web), creator)
      const saved = await save(browser, { chartChoice: ['watchTime', 'ctr'] })
      expect(saved).toEqual({
        status: 200,
        body: { ...answerDefaults, chartChoice: ['watchTime', 'ctr'] },
      })

      expect(await put(browser, body)).toEqual({
        status: 400,
        body: { error: 'invalid_preference' },
      })
      expect(await read(browser)).toEqual(saved)
    },
  )

  // Every value the shared types allow, so the database's checks stay in step with those types.
  // The PUT answers with the row Postgres returned from the save, so each answer is the value read
  // back; "PUT of one value saves it and leaves the other saved values" shows a GET answers the same.
  // It makes about a hundred requests one after another, and a loaded full run has pushed it past
  // the 5 s default timeout (creator-analytics#299), so it gets more time.
  test('every value the shared types allow is saved and read back', { timeout: 30_000 }, async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)
    const values: Preferences[] = [
      ...pageSizes.map((pageSize) => ({ pageSize })),
      ...[true, false].flatMap((on) => [
        { viewsColumn: on },
        { watchTimeColumn: on },
        { revenueColumn: on },
        { revenueSources: on },
        { rpmAdsAndPremiumOnly: on },
        { sidebarOpen: on },
        { compareToEarlierRange: on },
      ]),
      ...chartModes.map((chartMode) => ({ chartMode })),
      ...singleChartCards.map((chartCard) => ({ chartCard })),
      { chartChoice: [] },
      ...chartCards.map((card) => ({ chartChoice: [card] })),
      { chartChoice: [...chartCards] },
      ...chartGroupings.map((chartGrouping) => ({ chartGrouping })),
      ...revenueCurrencies.map((currency) => ({ currency })),
      ...visibilities.map((visibility) => ({ visibility })),
      ...themes.map((theme) => ({ theme })),
      ...viewPreferences.map((view) => ({ view })),
      ...builtInLayoutKeys.map((key) => ({ layout: appliedCopyOf(key) })),
      { layout: mixedLayout },
      { layout: { ...mixedLayout, from: { saved: savedLayoutId } } },
      { supportPromptDismissed: true },
      { upgradePromptDismissed: true },
      ...appVersionsInTheBuild.map((whatsNewMarker) => ({ whatsNewMarker })),
    ]

    const answers: unknown[] = []
    for (const value of values) {
      answers.push(await save(browser, value))
    }

    expect(answers).toEqual(
      values.map((value) => ({ status: 200, body: expect.objectContaining(value) })),
    )
  })

  // The "What's new" marker (creator-analytics#580): the newest app version whose highlights the
  // creator has seen.
  test('the "What\'s new" marker is saved and read back', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)

    const saved = await put(browser, '{"whatsNewMarker":"2026.11.9"}')

    expect(saved).toEqual({ status: 200, body: { ...answerDefaults, whatsNewMarker: '2026.11.9' } })
    expect(await read(browser)).toEqual(saved)
  })

  test('the API takes the marker from the build it runs', async ({ web }) => {
    const browser = await signIn(
      await startApi(web, { appVersions: new Set(['2026.11.8']) }),
      creator,
    )

    expect(await put(browser, '{"whatsNewMarker":"2026.11.8"}')).toEqual({
      status: 200,
      body: { ...answerDefaults, whatsNewMarker: '2026.11.8' },
    })
    expect(await put(browser, '{"whatsNewMarker":"2026.11.9"}')).toEqual({
      status: 400,
      body: { error: 'invalid_preference' },
    })
  })

  // The RPM switch on Settings (creator-analytics#357): off by default, so a GET of a user who
  // never touched it names no value.
  test('the RPM switch is saved and read back', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)

    const saved = await save(browser, { rpmAdsAndPremiumOnly: true })

    expect(saved).toEqual({ status: 200, body: { ...answerDefaults, rpmAdsAndPremiumOnly: true } })
    expect(await read(browser)).toEqual(saved)
  })

  // The theme (creator-analytics#691): a GET of a user who never chose one names no theme, which
  // the web app reads as System, the default.
  test.for(themes)('the theme %s is saved and read back', async (theme, { web }) => {
    const browser = await signIn(await startApi(web), creator)
    expect(await read(browser)).toEqual({ status: 200, body: answerDefaults })

    const saved = await save(browser, { theme })

    expect(saved).toEqual({ status: 200, body: { ...answerDefaults, theme } })
    expect(await read(browser)).toEqual(saved)
  })

  // The view (stillstats#101): a GET of a user who never chose one names no view, which the web app
  // reads as Everything, the default. Saving it leaves the other saved values.
  test.for(viewPreferences)('the view %s is saved and read back', async (view, { web }) => {
    const browser = await signIn(await startApi(web), creator)
    await save(browser, { chartCard: 'rpm', revenueSources: true })
    expect(await read(browser)).toEqual({
      status: 200,
      body: { ...answerDefaults, chartCard: 'rpm', revenueSources: true },
    })

    const saved = await save(browser, { view })

    expect(saved).toEqual({
      status: 200,
      body: { ...answerDefaults, chartCard: 'rpm', revenueSources: true, view },
    })
    expect(await read(browser)).toEqual(saved)
  })

  // The RPM chart's card (creator-analytics#356): the picker on a small screen can show it alone.
  test('the chart card RPM is saved and read back', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)

    expect(await put(browser, '{"chartCard":"rpm"}')).toEqual({
      status: 200,
      body: { ...answerDefaults, chartCard: 'rpm' },
    })
    expect(await read(browser)).toEqual({
      status: 200,
      body: { ...answerDefaults, chartCard: 'rpm' },
    })
  })

  // The old chart card takes only the six charts the previous release and the database's check
  // know; a chart choice takes the views chart (stillstats#293).
  test('a chart choice of the views chart is saved, and the views chart as the old chart card is refused', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)

    const saved = await put(browser, '{"chartChoice":["views"]}')

    expect(saved).toEqual({ status: 200, body: { ...answerDefaults, chartChoice: ['views'] } })
    expect(await put(browser, '{"chartCard":"views"}')).toEqual({
      status: 400,
      body: { error: 'invalid_preference' },
    })
    expect(await read(browser)).toEqual(saved)
  })

  // The two subscriber charts are a chart choice's alone too (stillstats#294).
  test('a chart choice of the subscribers gained and net subscribers charts is saved, and the net subscribers chart as the old chart card is refused', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)

    const saved = await put(browser, '{"chartChoice":["subscribersGained","subscribers"]}')

    expect(saved).toEqual({
      status: 200,
      body: { ...answerDefaults, chartChoice: ['subscribersGained', 'subscribers'] },
    })
    for (const chartCard of ['subscribersGained', 'subscribers']) {
      expect(await put(browser, JSON.stringify({ chartCard }))).toEqual({
        status: 400,
        body: { error: 'invalid_preference' },
      })
    }
    expect(await read(browser)).toEqual(saved)
  })

  // The average view duration chart is a chart choice's alone too (stillstats#295).
  test('a chart choice of the average view duration chart is saved, and the average view duration chart as the old chart card is refused', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)

    const saved = await put(browser, '{"chartChoice":["subscribersGained","averageViewDuration"]}')

    expect(saved).toEqual({
      status: 200,
      body: { ...answerDefaults, chartChoice: ['subscribersGained', 'averageViewDuration'] },
    })
    expect(await put(browser, '{"chartCard":"averageViewDuration"}')).toEqual({
      status: 400,
      body: { error: 'invalid_preference' },
    })
    expect(await read(browser)).toEqual(saved)
  })

  // A web app of an earlier release, still open in a tab, saves the chart choice (stillstats#289)
  // beside the old chart card; the API keeps taking both (stillstats#298), and they read back together.
  test('a chart choice and the chart card saved together are read back together', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)

    const saved = await put(browser, '{"chartChoice":["watchTime","rpm"],"chartCard":"watchTime"}')

    expect(saved).toEqual({
      status: 200,
      body: { ...answerDefaults, chartChoice: ['watchTime', 'rpm'], chartCard: 'watchTime' },
    })
    expect(await read(browser)).toEqual(saved)
  })

  // Google documents VEF, which the runtime's own list of currencies no longer holds.
  test('a currency Google documents is saved even when the runtime does not know it', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)

    expect(await put(browser, '{"currency":"VEF"}')).toEqual({
      status: 200,
      body: { ...answerDefaults, currency: 'VEF' },
    })
    expect(await read(browser)).toEqual({
      status: 200,
      body: { ...answerDefaults, currency: 'VEF' },
    })
  })

  test("one creator's saved preferences do not show in another creator's", async ({ web }) => {
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    await save(browser, { chartMode: 'aggregate' })
    // An absence proves nothing unless the value was saved first.
    expect(await read(browser)).toEqual({
      status: 200,
      body: { ...answerDefaults, chartMode: 'aggregate' },
    })

    const other = await signIn(api, otherCreator)

    expect(await read(other)).toEqual({ status: 200, body: answerDefaults })
  })
})

// The dismissals' times are read off the scope's clock, as every other time the product writes, so
// a test that moves its clock sees them move (stillstats#540). The years lie far from the machine's
// clock, so a time read off Postgres's own clock can never fall on them.
describe("a prompt dismissal's time", () => {
  test("is the scope's clock reading when it was dismissed", async ({ web, clock }) => {
    const userId = 'preferences-dismissal-times'
    await seedUser(web, userId)

    clock.set(new Date('2001-02-03T04:05:06.000Z'))
    await web.asUser(userId, (tx) => savePreferenceValues(tx, { supportPromptDismissed: true }))
    clock.set(new Date('2099-08-07T06:05:04.000Z'))
    await web.asUser(userId, (tx) => savePreferenceValues(tx, { upgradePromptDismissed: true }))

    const rows = await web.asUser(userId, (tx) =>
      tx.sql
        .select({
          support: preferences.supportPromptDismissedAt,
          upgrade: preferences.upgradePromptDismissedAt,
        })
        .from(preferences)
        .where(eq(preferences.userId, userId)),
    )
    expect(
      rows.map(({ support, upgrade }) => [support?.toISOString(), upgrade?.toISOString()]),
    ).toEqual([['2001-02-03T04:05:06.000Z', '2099-08-07T06:05:04.000Z']])
  })
})

test.for([true, false])(
  'Average viewed saves in chartChoice alone with release_average_viewed %s',
  async (on, { web }) => {
    const browser = await signIn(
      await startApi(web, { clientSettings: productionWithFlags({ release_average_viewed: on }) }),
      creator,
    )
    const saved = await save(browser, { chartChoice: ['views', 'averageViewPercentage'] })
    expect(saved).toEqual({
      status: 200,
      body: { ...answerDefaults, chartChoice: ['views', 'averageViewPercentage'] },
    })
    expect(await put(browser, '{"chartCard":"averageViewPercentage"}')).toEqual({
      status: 400,
      body: { error: 'invalid_preference' },
    })
    expect(await read(browser)).toEqual(saved)
  },
)
