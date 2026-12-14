// stillstats#277, adversarial pass: a change line wider than its card is cut short with an ellipsis.
// Each state loads the summary in headless Chrome with both card flags on and reads every change
// line's scrollWidth against its clientWidth, as the walk's own lineProblems does. Exits 1 when a
// line is cut. Build first: pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-277/repro/cut-change-line.ts sentences
//   node docs/reviews/stillstats-277/repro/cut-change-line.ts percent
import { type CardBox, comparingCardsAt, type Page, type Summary, withPage } from './harness.ts'

const only = process.argv[2]
let cut = 0
const report = (where: string, cards: CardBox[]) => {
  for (const { type, inside, change } of cards) {
    if (!change || change.text === '') continue
    if (change.over > 0) cut += 1
    console.log(
      `${change.over > 0 ? 'CUT ' : 'whole'} ${where} ${type}: "${change.text}", ${change.text.length} characters, ${Math.round(inside)}px inside the card, ${change.over}px too wide`,
    )
  }
}

const states: Record<string, (page: Page) => Promise<void>> = {
  // The sentences in the change's place, in Everything as it ships, every comparing card 4 columns.
  async sentences(page) {
    await page.preferences('DELETE')
    for (const width of [1440, 1280, 696, 375]) {
      await page.size(width)
      // The stub's own answer: a custom range at the channel's start has an earlier range before
      // its creation day, so the stub answers too_new with nothing changed on the way.
      page.mutate(null)
      report(
        `${width}px, the channel's first 28 days,`,
        await page.landed('/app/?window=custom&from=2024-08-20&to=2024-09-16'),
      )
      // An earlier range that was read and holds no totals, as when the earlier read is refused.
      page.mutate((body: Summary) => {
        if (body.earlier) delete body.earlier.totals
      })
      report(
        `${width}px, Last 28 days with no earlier totals,`,
        await page.landed('/app/?window=last28'),
      )
    }
  },
  // 1 view in the earlier range and 125 in this one, on cards 3 columns wide.
  async percent(page) {
    await comparingCardsAt(page, 3)
    page.mutate((body: Summary) => {
      body.views = 125
      if (body.earlier?.totals) body.earlier.totals.views = 1
    })
    for (const width of [696, 704, 1440]) {
      await page.size(width)
      const cards = await page.landed('/app/?window=last28')
      report(
        `${width}px, 3 columns,`,
        cards.filter((card) => card.type === 'views'),
      )
    }
    await page.preferences('DELETE')
  },
}

await withPage(async (page) => {
  for (const [name, state] of Object.entries(states)) {
    if (only && only !== name) continue
    await state(page)
  }
})
console.log(cut === 0 ? 'No change line is cut.' : `${cut} change lines are cut.`)
process.exit(cut === 0 ? 0 : 1)
