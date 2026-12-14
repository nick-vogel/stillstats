// Run from the repo root, with a playwright-core package and a WebKit build of Playwright's:
//   PW_CORE=<a playwright-core folder> PW_WEBKIT=<its WebKit's pw_run.sh> \
//     node docs/reviews/stillstats-315/repro/stale-height-webkit.mjs
// Builds the web app into a temp folder and checks in WebKit whether an edit-mode card that grew
// at 3 columns, as its head wrapped, is as tall as it was once it is 4 columns wide again. The
// markup is what MetricCard and SummaryGrid render in edit mode with release_summary_rhythm on,
// and the width changes as React changes it: the card's --card-width alone.
import { execSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { PW_CORE, PW_WEBKIT } = process.env
if (!PW_CORE || !PW_WEBKIT) {
  console.error('Set PW_CORE to a playwright-core folder and PW_WEBKIT to its WebKit pw_run.sh')
  process.exit(2)
}
const { webkit } = createRequire(import.meta.url)(PW_CORE)
const out = mkdtempSync(join(tmpdir(), 'stale-height-'))
let failed = true
try {
  execSync(`pnpm exec vite build --outDir "${out}/build" --emptyOutDir`, {
    cwd: 'apps/web',
    stdio: 'ignore',
  })
  const css = readdirSync(join(out, 'build/assets')).find((file) => /^index-.*\.css$/.test(file))
  const cards = [
    ['revenue', 'Estimated revenue', true],
    ['impressions', 'Impressions', true],
    ['ctr', 'Impressions click-through rate', true],
    ['averageViewDuration', 'Average view duration', false],
  ]
  const cardOf = ([type, label, note], index) =>
    `<div class="summary-grid-editing" data-card-type="${type}" style="--card-width:4;--card-rows:1;--card-column:1;--card-row:${index + 1}">` +
    `<dl><div class="card"><dt>${note ? `<span>${label}</span><button type="button" class="card-info" aria-label="info"><svg viewBox="0 0 24 24"></svg></button>` : label}</dt>` +
    '<dd class="card-number" style="--chars:4">4.2%</dd></div></dl>' +
    '<div class="summary-grid-handle"><svg></svg></div><div class="summary-grid-edge"></div>' +
    '<button type="button" class="summary-grid-remove"><svg></svg></button></div>'
  writeFileSync(
    join(out, 'index.html'),
    `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="file://${out}/build/assets/${css}">` +
      '<style>body{margin:0;padding:0;}</style>' +
      `<div class="signed-in-screen" style="width:720px"><div class="summary-grid" data-rhythm>${cards.map(cardOf).join('')}</div></div>`,
  )
  const browser = await webkit.launch({ executablePath: PW_WEBKIT })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 2000 } })
    await page.goto(`file://${out}/index.html`)
    await page.evaluate(() => document.fonts.ready)
    const heights = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.summary-grid-editing')].map((card) => ({
          type: card.dataset.cardType,
          card: Math.round(card.getBoundingClientRect().height * 10) / 10,
          head: Math.round(card.querySelector('dt').getBoundingClientRect().height * 10) / 10,
        })),
      )
    const widen = (columns) =>
      page.evaluate((width) => {
        for (const card of document.querySelectorAll('.summary-grid-editing')) {
          card.style.setProperty('--card-width', width)
        }
      }, String(columns))
    const fresh = await heights()
    await widen(3)
    const narrow = await heights()
    await widen(4)
    const back = await heights()
    const fails = fresh
      .map((first, index) => ({ first, narrow: narrow[index], last: back[index] }))
      .filter(({ first, last }) => first.card !== last.card)
      .map(
        ({ first, narrow: at3, last }) =>
          `FAIL ${first.type}: ${first.card}px at 4 columns (head ${first.head}px), ${at3.card}px at 3 (head ${at3.head}px), ${last.card}px back at 4 (head ${last.head}px)`,
      )
    console.log(fails.length ? fails.join('\n') : `PASS all ${fresh.length} cards`)
    failed = fails.length > 0
  } finally {
    await browser.close()
  }
} finally {
  rmSync(out, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
