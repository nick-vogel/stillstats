// Scans window widths for a card that lands taller than its placeholder holds. Run from the repo
// root:
//
//   node docs/reviews/stillstats-317/repro/scan.ts --cards 3 --from 700 --to 1700 --step 1
//
// With `release_summary_rhythm` on, it loads the channel summary with its read held, reads the
// placeholder's cards at every window width of the scan, lets the read go, reads the landed cards
// at the same widths, and prints each width at which a card is not where its placeholder held it,
// by the browser walk's 0.5px rule. Exits 1 when any moved.
//   --cards N       metric cards and the Subscribers card N columns wide (0: the stub's Everything)
//   --order a,b,c   those cards, in this order
//   --dsf N         device scale factor
//   --flags a,b     more flags on beside release_summary_rhythm
//   --tier free     the free sample channel
//   --locale ru-RU  the browser's locale, which writes the figures
//   --data name     a change to the summary's answer (see `data` below)
import { boxesOf, type CardBox, holdAt, land, movesOf, start } from './app.ts'

const args = new Map<string, string>()
for (let index = 2; index < process.argv.length; index += 2) {
  args.set(String(process.argv[index]).replace(/^--/, ''), String(process.argv[index + 1]))
}
const number = (name: string, otherwise: number) => Number(args.get(name) ?? otherwise)
const cards = number('cards', 3)
const from = number('from', 700)
const to = number('to', 1700)
const step = number('step', 1)
const dsf = number('dsf', 1)

type Answer = Record<string, unknown>
const data: Record<string, (body: Answer) => Answer> = {
  none: (body) => body,
  // A channel with 1,234,567 views and as many engaged views as the sample's ratio gives.
  millionViews: (body) => ({ ...body, views: 1_234_567, engagedViews: 881_834 }),
  // A channel with 123,456,789 views in the range, as a large channel's lifetime holds.
  hundredMillionViews: (body) => ({ ...body, views: 123_456_789, engagedViews: 88_183_421 }),
  // A channel with 1,234,567,890 views in the range.
  billionViews: (body) => ({ ...body, views: 1_234_567_890, engagedViews: 881_834_210 }),
  // A channel 48.3M short of the Red Diamond plaque.
  redDiamond: (body) => ({ ...body, subscriberTotal: 51_700_000 }),
  // A channel 412 short of 1,000 subscribers.
  underThousand: (body) => ({ ...body, subscriberTotal: 588 }),
  // A channel 8 short of 1,000 subscribers.
  nearThousand: (body) => ({ ...body, subscriberTotal: 992 }),
}
const change = data[args.get('data') ?? 'none']
if (!change) throw new Error(`no such data: ${args.get('data')}`)

const flags: Record<string, boolean> = { release_summary_rhythm: true }
for (const flag of (args.get('flags') ?? '').split(',').filter(Boolean)) flags[flag] = true

const app = await start(flags)
let moved = 0
try {
  if (args.get('tier') === 'free') app.stub.setTier('free')
  app.state.transform = change
  await app.setLayout(cards === 0 ? null : cards, args.get('order')?.split(','))
  const widths: number[] = []
  for (let width = from; width <= to; width += step) widths.push(width)
  if (args.has('locale'))
    await app.send('Emulation.setLocaleOverride', { locale: args.get('locale') })
  await holdAt(app, from, dsf)
  const held = new Map<number, CardBox[]>()
  for (const width of widths) {
    await app.size(width, 900, dsf)
    const boxes = await app.evaluate<CardBox[] | null>(boxesOf(true))
    if (!boxes) throw new Error(`no placeholder at ${width}px`)
    held.set(width, boxes)
  }
  await app.size(from, 900, dsf)
  await land(app)
  let run: { first: number; last: number; text: string } | null = null
  const flush = () => {
    if (run) console.log(`window ${run.first}px to ${run.last}px: ${run.text}`)
    run = null
  }
  for (const width of widths) {
    await app.size(width, 900, dsf)
    const landed = await app.evaluate<CardBox[] | null>(boxesOf(false))
    if (!landed) throw new Error(`no landed grid at ${width}px`)
    const place = held.get(width) as CardBox[]
    const moves = movesOf(place, landed)
    // A card whose own content is taller than its own place, whatever its row holds.
    const over = landed
      .filter(
        ({ type, height, place: least }) => least > 0 && height - least > 0.5 && type !== 'charts',
      )
      .filter(({ type, height }) => {
        const before = place.find((each) => each.type === type)
        return before !== undefined && height - before.height > 0.5
      })
    if (moves.length === 0) {
      flush()
      continue
    }
    moved += 1
    const text = `${moves
      .filter((move) => move.includes('height'))
      .map((move) => move.replace(/px held and /, ' -> ').replace(/px landed/, ''))
      .join('; ')} | over its own place: ${
      over
        .map(
          ({ type, width: cardWidth, height, place: least, lines }) =>
            `${type} (card ${cardWidth}px, place ${least}, landed ${height}: ${lines.join(' / ')})`,
        )
        .join('; ') || 'none'
    }`
    const key = text
      .replace(/[\d.]+px/g, '')
      .replace(/[\d.]+ -> [\d.]+/g, '')
      .replace(/landed [\d.]+/g, '')
    if (
      run &&
      run.text
        .replace(/[\d.]+px/g, '')
        .replace(/[\d.]+ -> [\d.]+/g, '')
        .replace(/landed [\d.]+/g, '') === key
    ) {
      run.last = width
    } else {
      flush()
      run = { first: width, last: width, text }
    }
  }
  flush()
  const first = held.get(from)?.[0]
  const last = held.get(to)?.[0]
  console.log(
    `scanned ${widths.length} widths, ${from}px to ${to}px, card ${first?.width}px to ${last?.width}px`,
  )
} finally {
  await app.close()
}
console.log(
  moved === 0 ? 'Every card landed where its placeholder held it.' : `${moved} widths move.`,
)
process.exitCode = moved === 0 ? 0 : 1
