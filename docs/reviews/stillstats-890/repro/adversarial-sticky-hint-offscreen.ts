import { readdir, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { connect } from '../../../../apps/site/test/screenshot/devtools.ts'
import {
  browserSocketUrl,
  launchChrome,
} from '../../../../apps/site/test/screenshot/headless-chrome.ts'

const distDir = fileURLToPath(new URL('../../../../apps/site/dist', import.meta.url))
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

const built = new Map(
  (await readdir(distDir, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((file) => [relative(distDir, file), file]),
)

const server = createServer(async (req, res) => {
  const urlPath = (req.url ?? '/').split('?')[0] ?? '/'
  if (urlPath.startsWith('/api/')) {
    res.writeHead(401, { 'content-type': 'application/json' })
    res.end('{}')
    return
  }
  const rel =
    urlPath === '/tools/thumbnail-preview'
      ? 'tools/thumbnail-preview.html'
      : urlPath.replace(/^\//, '')
  const file = built.get(rel)
  if (!file) {
    res.writeHead(404)
    res.end('not found')
    return
  }
  const data = await readFile(file)
  res.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream' })
  res.end(data)
})

await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const address = server.address()
if (!address || typeof address === 'string') throw new Error('Failed to bind local server')
const origin = `http://127.0.0.1:${address.port}`
const chrome = await launchChrome('repro-sticky-')

try {
  const wsUrl = await browserSocketUrl(chrome.profile)
  const browser = await connect(wsUrl)
  const { targetId } = (await browser.send('Target.createTarget', { url: 'about:blank' })) as {
    targetId: string
  }
  const { sessionId } = (await browser.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  })) as {
    sessionId: string
  }
  const send = (method: string, params: Record<string, unknown> = {}) =>
    browser.send(method, params, sessionId)
  const evaluate = async (expression: string) => {
    const { result, exceptionDetails } = (await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result: { value: unknown }; exceptionDetails?: unknown }
    if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails))
    return result.value
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await send('Page.navigate', { url: `${origin}/tools/thumbnail-preview` })
  await evaluate(
    `new Promise(r => { const tick = () => document.querySelector('#thumbnail-tool [data-tool-ready="true"]') ? r() : setTimeout(tick, 20); tick() })`,
  )

  const check = (await evaluate(`(async () => {
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#336699'; ctx.fillRect(0, 0, 1280, 720);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const file = new File([blob], 'thumb.png', { type: 'image/png' });
    const dt = new DataTransfer(); dt.items.add(file);
    const fileInput = document.querySelector('input[type="file"]');
    fileInput.files = dt.files;
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => { const tick = () => document.querySelector('.t-badge') ? r() : setTimeout(tick, 20); tick() });

    const measure = async (selector) => {
      window.scrollTo(0, 700);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const input = document.querySelector('input.t-seg__input');
      input.focus();
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'soon');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      input.blur();
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const bar = document.querySelector(selector).getBoundingClientRect();
      const hintId = input.getAttribute('aria-describedby');
      const hint = hintId ? document.getElementById(hintId) : null;
      const hr = hint ? hint.getBoundingClientRect() : null;
      return {
        scrollY: window.scrollY,
        barTop: Math.round(bar.top),
        barBottom: Math.round(bar.bottom),
        hintTop: hr ? Math.round(hr.top) : null,
        hintBottom: hr ? Math.round(hr.bottom) : null,
        hintVisible: hr ? (hr.bottom > 0 && hr.top < window.innerHeight) : false,
      };
    };

    const toolbar = await measure('.t-toolbar');
    document.querySelector('.t-toolbar__focus').click();
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const focusbar = await measure('.t-focusbar');
    return { toolbar, focusbar };
  })()`)) as {
    toolbar: {
      scrollY: number
      barTop: number
      barBottom: number
      hintTop: number | null
      hintBottom: number | null
      hintVisible: boolean
    }
    focusbar: {
      scrollY: number
      barTop: number
      barBottom: number
      hintTop: number | null
      hintBottom: number | null
      hintVisible: boolean
    }
  }

  console.log(JSON.stringify(check, null, 2))
  if (!check.toolbar.hintVisible || !check.focusbar.hintVisible) {
    console.error('FAIL: refusal hint is scrolled off-screen above the sticky bar')
    process.exitCode = 1
  }
  await browser.close()
} finally {
  chrome.close()
  server.close()
}
