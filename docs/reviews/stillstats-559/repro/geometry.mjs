import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const { build } = await import(
  pathToFileURL(resolve('apps/site/node_modules/vite/dist/node/index.js'))
)
const temp = mkdtempSync(join(tmpdir(), 'rails-'))
const chrome =
  process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const src = resolve('packages/thumbnail-preview/src')
try {
  const entry = join(temp, 'entry.js')
  writeFileSync(
    entry,
    `
    import { createElement } from '${resolve('apps/site/node_modules/react/index.js')}'
    import { createRoot } from '${resolve('apps/site/node_modules/react-dom/client.js')}'
    import { flushSync } from '${resolve('apps/site/node_modules/react-dom/index.js')}'
    import { Rails } from '${src}/rails.tsx'
    import { initialToolState } from '${src}/slot-state.ts'
    const root = createRoot(document.querySelector('main'))
    const state = initialToolState()
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 720
    const image = { url: canvas.toDataURL(), name: 'sample.png', width: 1280, height: 720 }
    const results = []
    for (const [id, title] of [['A', 'Example title with a second line '.repeat(3)], ['B',''], ['C','雪 '.repeat(50)]]) {
      state.slots[id] = { image, title, pendingGeneration: null }
    }
    for (const mode of ['landscape','shorts','landscape']) {
      flushSync(() => root.render(createElement(Rails, { state: { ...state, mode } })))
      for (const card of document.querySelectorAll('figure')) {
        const img = card.querySelector('img').getBoundingClientRect()
        const title = card.querySelector('figcaption')?.getBoundingClientRect()
        const badge = card.querySelector('.t-badge')?.getBoundingClientRect()
        const rail = card.closest('section')
        results.push({mode, label: rail.querySelector('.t-rail__ctx').textContent,
          width: img.width, height: img.height, column: title?.width, linesHeight: title?.height,
          inset: title && title.left - img.left, gap: title && title.top - img.bottom,
          duration: badge && [img.right-badge.right,img.bottom-badge.bottom], chip: !!card.querySelector('.t-newbadge')})
      }
    }
    document.querySelector('pre').textContent = JSON.stringify(results)
  `,
  )
  await build({
    configFile: false,
    logLevel: 'error',
    cacheDir: join(temp, 'cache'),
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      outDir: temp,
      emptyOutDir: false,
      lib: { entry, formats: ['iife'], name: 'Review', fileName: () => 'run.js' },
    },
  })
  const html = join(temp, 'index.html')
  writeFileSync(
    html,
    `<!doctype html><link rel="stylesheet" href="${pathToFileURL(join(src, 'styles.css'))}"><style>*{box-sizing:border-box}</style><main class="t-toolroot"></main><pre></pre><script src="run.js"></script>`,
  )
  const dom = execFileSync(
    chrome,
    [
      '--headless',
      '--disable-background-networking',
      `--user-data-dir=${temp}`,
      '--window-size=1280,900',
      '--dump-dom',
      pathToFileURL(html).href,
    ],
    { encoding: 'utf8', maxBuffer: 4e6 },
  )
  const rows = JSON.parse(dom.match(/<pre>(.+?)<\/pre>/)[1])
  console.table(rows.filter((row) => row.column && [376, 347, 208].includes(row.width)))
  const homes = rows.filter((row) => row.width === 376 && row.column)
  assert.equal(homes.length, 4)
  for (const home of homes) {
    assert.equal(home.linesHeight, 44)
    assert.equal(home.column, 332)
    assert.equal(home.gap, 12)
    assert.equal(home.inset, 44, 'Home feed title start, relative to the image at 1280px')
  }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
