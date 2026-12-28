// Test only: what card-change.test.ts and the card-change-runs-*.test.ts files share. No production
// file imports it.
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose summary
// answers engaged views 1,200, views 1,500, 738 minutes watched (12.3 watch hours), 46 subscribers
// gained and, as set here, $5.48 of revenue, and the earlier range each test sets. happy-dom lays
// nothing out and evaluates no stylesheet, so no test here sees that the change line is plain text
// with no colour or emphasis, where it sits, or that it holds one line: the browser walk and Nick's
// check of the summary at 1440x900 and 375px cover those.

import type { ChannelSummaryEarlier, EarlierTotals } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import {
  choosePickerWindow,
  type FakeApi,
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'
import { everythingSaved } from './layout-seeds.ts'
import { failedSaveNotice } from './preferences.ts'

/** The app on view, or null with none. */
export let rendered: RenderedApp | null = null

/** Renders the app at this address and keeps it as the app on view. */
export async function render(address: string): Promise<RenderedApp> {
  rendered = await renderApp(address)
  return rendered
}

/** The hook every file here sets, called once at its top. */
export function setChangeHooks(): void {
  afterEach(() => {
    rendered?.unmount()
    rendered = null
    localStorage.clear()
  })
}

/** The Last 28 days' earlier range. */
export const previous28 = { from: '2026-08-10', to: '2026-09-06' }

/**
 * A creator with revenue consent whose channel earned $5.48 over the range, with no flag
 * in the client settings and this earlier range in the summary's answer.
 */
export function comparingApi(earlier: ChannelSummaryEarlier | undefined): FakeApi {
  const api = installFakeApi(everythingSaved)
  api.clientSettings = { ...api.clientSettings, flags: {} }
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  api.summaryDays = [
    {
      day: '2026-10-04',
      engagedViews: 1200,
      views: 1500,
      estimatedMinutesWatched: 738,
      estimatedRevenue: 5.48,
      estimatedAdRevenue: 4,
      estimatedRedPartnerRevenue: 0,
    },
  ]
  api.summaryRevenue = {
    estimatedRevenue: 5.48,
    estimatedAdRevenue: 4,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: 5.48,
  }
  if (earlier) api.summaryEarlier = earlier
  return api
}

/** Earlier totals in USD: engaged views, views, minutes watched, subscribers gained, revenue. */
export function totalsOf(
  engagedViews: number,
  views: number,
  estimatedMinutesWatched: number,
  subscribersGained: number,
  estimatedRevenue: number,
): EarlierTotals {
  return {
    engagedViews,
    views,
    estimatedMinutesWatched,
    subscribersGained,
    averageViewDuration: 200,
    revenue: { estimatedRevenue, currency: 'USD' },
  }
}

export type Line = { shown: string; spoken: string }

/** Each card's change line on the app already rendered, as `changeLinesIn` reads it. */
export function linesOnView(): Record<string, Line | null> {
  if (!rendered) throw new Error('No app rendered')
  const children = rendered.container.querySelectorAll<HTMLElement>(
    '.summary-grid > [data-card-type]',
  )
  return Object.fromEntries(
    [...children].map((child) => {
      const line = child.querySelector<HTMLElement>('.card-change')
      if (!line) return [child.dataset.cardType, null]
      const spoken = line.cloneNode(true) as HTMLElement
      for (const hidden of spoken.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
      return [
        child.dataset.cardType,
        {
          shown: line.querySelector('[aria-hidden="true"]')?.textContent ?? '',
          spoken: line.getAttribute('aria-hidden') === 'true' ? '' : (spoken.textContent ?? ''),
        },
      ]
    }),
  )
}

export function describeRuns(first: 'window' | 'switch', compareSaved: boolean): void {
  describe('the summary read over every short run of window, switch, save and read events (stillstats#279)', () => {
    // Each run renders the summary at Last 28 days with every later summary read and preference
    // save held, plays its events in order, then lands whatever is still held, oldest first. The
    // invariants are checked after every event: the races CodeRabbit found on PR #339 were each a
    // sequence of two to four of these.
    type Step =
      | 'window'
      | 'back'
      | 'switch'
      | 'save lands'
      | 'save fails'
      | 'read lands'
      | 'read fails'
    const cycle = ['last28', 'last7', 'last90']
    const summaryRead = `GET /api/channels/${fakeChannel.id}/summary`

    /** Every run of 1 to `length` steps from `alphabet` that starts with `first`. */
    function runsOf(alphabet: Step[], first: Step, length: number): Step[][] {
      let runs: Step[][] = [[first]]
      const all = [...runs]
      for (let size = 2; size <= length; size += 1) {
        runs = runs.flatMap((run) => alphabet.map((step) => [...run, step]))
        all.push(...runs)
      }
      return all
    }

    /**
     * The run without the steps that do nothing, so that two runs the app cannot tell apart are
     * played once. "back" before any window step has nowhere to go, and a save can only settle
     * after a switch press sent it. Each run ends by landing what is still held, saves first, so a
     * last "save lands" is that end already, as is a last "read lands" with no save held.
     */
    function withoutIdleSteps(run: Step[]): Step[] {
      const kept: Step[] = []
      let moved = false
      let held = 0
      for (const step of run) {
        if (step === 'back' && !moved) continue
        if (step === 'save lands' || step === 'save fails') {
          if (held === 0) continue
          held -= 1
        }
        if (step === 'switch') held += 1
        if (step === 'window') moved = true
        kept.push(step)
      }
      while (kept.length > 1) {
        const last = kept.at(-1)
        if (last !== 'save lands' && !(last === 'read lands' && held === 0)) break
        if (last === 'save lands') held += 1
        kept.pop()
      }
      return kept
    }

    async function play(steps: Step[], compareSaved: boolean): Promise<void> {
      const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
      api.preferences = { ...api.preferences, compareToEarlierRange: compareSaved }
      // For the charts' earlier line (stillstats#281), two days, so a key step on the engaged views
      // chart reads its card again, and the earlier range's two days under them.
      api.summaryDays = [
        { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
        { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
      ]
      if (api.summaryEarlier) {
        api.summaryEarlier = {
          ...api.summaryEarlier,
          daily: [
            { day: '2026-09-05', engagedViews: 500, views: 600, estimatedMinutesWatched: 200 },
            { day: '2026-09-06', engagedViews: 400, views: 500, estimatedMinutesWatched: 100 },
          ],
        }
      }
      const { container } = await render('?window=last28')
      const isRead = ({ method, path }: { method: string; path: string }) =>
        `${method} ${path}` === summaryRead
      const isSave = ({ method, path }: { method: string; path: string }) =>
        method === 'PUT' && path === '/api/me/preferences'
      const readsBefore = api.requests.filter(isRead).length
      const savesBefore = api.requests.filter(isSave).length
      const readHolds = Array.from({ length: 24 }, () => api.hold(summaryRead))
      const saveHolds = Array.from({ length: 24 }, () => api.hold('PUT /api/me/preferences'))
      let readsSettled = 0
      let savesSettled = 0
      let windowMoves = 0
      let current = 'last28'
      let previous: string | null = null
      // Each read sent, with its query and the window moves made before it was sent.
      const sent: { query: string; moves: number; answered: boolean }[] = []
      // The reads sent before an off save last landed, whose answers cannot show a change.
      let offLandedAt: number | null = null
      let answeredSinceOff = false

      const reads = () => api.requests.filter(isRead).slice(readsBefore)
      const saves = () => api.requests.filter(isSave).slice(savesBefore)
      const placeholders = () => container.querySelector('.summary-grid .placeholder-card') !== null
      const figures = () =>
        container.querySelector('.summary-grid [data-card-type]') !== null && !placeholders()
      const where = (step: string) => `${steps.join(', ')} (at ${step})`

      function noteSent(step: string): void {
        for (const read of reads().slice(sent.length)) {
          const query = read.query.toString()
          const twin = sent.find(
            (each) => !each.answered && each.query === query && each.moves === windowMoves,
          )
          // A read for the window on screen is never sent again while one is out, unless the
          // window moved away and back in between.
          expect(twin, `${where(step)}: a second read of ${query} while one is out`).toBeUndefined()
          sent.push({ query, moves: windowMoves, answered: false })
        }
      }

      /**
       * Whether the engaged views chart draws the earlier line, read off its hover card at its first
       * point after a step from its last, or null with no chart drawn.
       */
      async function earlierLineShown(): Promise<boolean | null> {
        const plot = container.querySelector<HTMLElement>('.metric-chart .chart-plot')
        if (!plot) return null
        const key = (name: string) =>
          act(async () => {
            plot.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
          })
        await act(async () => plot.focus())
        await key('End')
        await key('Home')
        const reading = container.querySelector(
          '.metric-chart p.visually-hidden[aria-live="polite"] > span',
        )?.textContent
        await key('Escape')
        return reading?.includes('Previous 28 days') ?? false
      }

      async function checkEarlierLine(step: string): Promise<void> {
        if (!figures()) return
        // The charts' earlier line shows exactly when the cards' change does: one switch, one read.
        const changeShown = linesOnView().engagedViews != null
        expect(
          await earlierLineShown(),
          `${where(step)}: the earlier line against the change`,
        ).toBe(changeShown)
      }

      function checkLines(step: string): void {
        const shown = Object.values(linesOnView()).filter((line) => line !== null)
        if (placeholders()) {
          // The place of the revenue card's sentence holds an empty line while the switch shows on,
          // and none while it shows off, whichever way it was when the card landed (stillstats#817).
          const switchOn = container.querySelector<HTMLInputElement>(
            '.controls-bar input[role="switch"]',
          )?.checked
          expect(
            shown.filter((line) => !switchOn || line.shown !== ''),
            `${where(step)}: a change line in the placeholder`,
          ).toEqual([])
          return
        }
        if (offLandedAt === null || answeredSinceOff) return
        // After an off lands, no change shows until a read sent after it has landed.
        expect(shown, `${where(step)}: a change line from before the off`).toEqual([])
      }

      async function settleRead(fails: boolean): Promise<boolean> {
        if (readsSettled >= reads().length) return false
        const index = readsSettled
        readsSettled += 1
        const hold = readHolds[index]
        if (!hold) throw new Error('Too few held reads')
        await act(async () => (fails ? hold.fail() : hold.release()))
        await settle()
        const read = sent[index]
        if (read) read.answered = true
        if (!fails && offLandedAt !== null && index >= offLandedAt) answeredSinceOff = true
        return true
      }

      async function settleSave(fails: boolean): Promise<boolean> {
        if (savesSettled >= saves().length) return false
        const index = savesSettled
        savesSettled += 1
        const hold = saveHolds[index]
        if (!hold) throw new Error('Too few held saves')
        const body = saves()[index]?.body as { compareToEarlierRange?: boolean } | undefined
        const readsOut = reads().length
        await act(async () => (fails ? hold.fail() : hold.release()))
        if (!fails && body?.compareToEarlierRange === false) {
          offLandedAt = readsOut
          answeredSinceOff = false
        }
        await settle()
        return true
      }

      for (const step of steps) {
        const before = { placeholders: placeholders(), figures: figures(), reads: reads().length }
        if (step === 'window' || step === 'back') {
          const next =
            step === 'window'
              ? (cycle[(cycle.indexOf(current) + 1) % cycle.length] ?? 'last28')
              : previous
          if (next !== null) {
            previous = current
            current = next
            windowMoves += 1
            await choosePickerWindow(container, next)
          }
        } else if (step === 'switch') {
          const shown = container.querySelector<HTMLInputElement>(
            '.controls-bar input[role="switch"]',
          )
          if (shown) {
            await act(async () => shown.click())
            await settle()
          }
        } else if (step === 'save lands' || step === 'save fails') {
          await settleSave(step === 'save fails')
        } else {
          await settleRead(step === 'read fails')
        }
        noteSent(step)
        checkLines(step)
        await checkEarlierLine(step)
        if (step === 'read fails' && before.figures) {
          // Once a window's figures have landed, only a refresh of the change is read over them, and
          // its failure never takes them away, nor the charts' own line.
          expect(figures(), `${where(step)}: a failed refresh took the figures away`).toBe(true)
          expect(
            container.querySelector('.metric-chart .chart-plot'),
            `${where(step)}: a failed refresh took the chart away`,
          ).not.toBeNull()
        }
        if (step === 'switch' && before.placeholders) {
          // A press while the window is read sends nothing: the read out is the one that fills it.
          expect(reads().length, `${where(step)}: a read sent for the switch alone`).toBe(
            before.reads,
          )
        }
      }

      async function landEverything(step: string): Promise<void> {
        for (let round = 0; round < 40; round += 1) {
          const landed = (await settleSave(false)) || (await settleRead(false))
          noteSent(step)
          checkLines(step)
          await checkEarlierLine(step)
          if (!landed) break
        }
      }

      await landEverything('the end')

      // A window with no view landed has a read out or an alert: once everything lands, the cards
      // hold figures, or the summary's alert stands in their place, never placeholders or nothing.
      const summaryAlert = [...container.querySelectorAll('p[role="alert"]')].some(
        (alert) => alert.textContent !== '' && alert.textContent !== failedSaveNotice,
      )
      expect(placeholders(), `${where('the end')}: the cards stay placeholders`).toBe(false)
      expect(
        figures() || summaryAlert,
        `${where('the end')}: neither figures nor the summary's alert`,
      ).toBe(true)
      // Every run ends with the change on and its read landed, so the earlier line's check can
      // fail on each: a window whose read failed is read again, and a switch left off goes on.
      if (!figures()) {
        await choosePickerWindow(
          container,
          cycle[(cycle.indexOf(current) + 1) % cycle.length] ?? 'last28',
        )
        noteSent('the recovery')
        await landEverything('the recovery')
      }
      const shown = container.querySelector<HTMLInputElement>('.controls-bar input[role="switch"]')
      if (shown && !shown.checked) {
        await act(async () => shown.click())
        await settle()
        noteSent('the recovery')
        await landEverything('the recovery')
      }
      if (linesOnView().engagedViews == null) {
        // A failed read of the change after the switch went on keeps the figures with no change, so
        // another window is read with the switch on.
        await choosePickerWindow(
          container,
          cycle[(cycle.indexOf(current) + 1) % cycle.length] ?? 'last28',
        )
        noteSent('the recovery')
        await landEverything('the recovery')
      }
      expect(
        [linesOnView().engagedViews != null, await earlierLineShown()],
        `${where('the recovery')}: the change and the earlier line, on`,
      ).toEqual([true, true])
    }

    const everyStep: Step[] = [
      'window',
      'back',
      'switch',
      'save lands',
      'save fails',
      'read lands',
      'read fails',
    ]

    const runs = new Set(
      runsOf(everyStep, first, 3).map((steps) => withoutIdleSteps(steps).join(', ')),
    )

    test.for([...runs].map((run) => [run] as const))(
      `with the switch saved ${compareSaved ? 'on' : 'off'}: %s`,
      async ([run]) => {
        await play(run.split(', ') as Step[], compareSaved)
      },
    )
  })
}
