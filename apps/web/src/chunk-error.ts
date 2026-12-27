const reloadGuardKey = 'stillstats:chunk-reload'
const defaultGuardWindowMs = 30_000

interface PreloadErrorTarget {
  addEventListener: (type: string, listener: EventListener) => void
  removeEventListener: (type: string, listener: EventListener) => void
}

interface ReloadStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

/**
 * The page's `sessionStorage`, reached on each call so a browser that throws on the reach itself
 * (when site data is blocked) throws where `readTimestamp` and `writeTimestamp` catch it rather
 * than aborting startup. Precedent: `pageStorage` in `theme.ts`.
 */
const pageSessionStorage: ReloadStorage = {
  getItem: (key) => (typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(key)),
  setItem: (key, value) => {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(key, value)
  },
}

function readTimestamp(storage: ReloadStorage | undefined): number | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(reloadGuardKey)
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : null
  } catch {
    return null
  }
}

/**
 * Stores the time of the reload, and answers whether the next page load will read it. Storage can
 * be full, or blocked by the browser.
 */
function writeTimestamp(storage: ReloadStorage | undefined, timestamp: number): boolean {
  if (!storage) return false
  try {
    storage.setItem(reloadGuardKey, String(timestamp))
  } catch {
    return false
  }
  return readTimestamp(storage) === timestamp
}

/** Whether a reload, the page's own or the creator's, loaded this page. */
function pageLoadedByReload(): boolean {
  const [navigation] = performance.getEntriesByType('navigation')
  return navigation !== undefined && (navigation as PerformanceNavigationTiming).type === 'reload'
}

/** Whether the page is on its way out, reloading for a missing chunk. */
let reloading = false

/**
 * An error callback that says nothing while the page reloads for a missing chunk. Vite answers an
 * import whose error the handler below prevented with no module, so the screen's `lazy` throws a
 * TypeError before the reload lands, which names no fault of the screen.
 */
export function unlessReloading<Args extends unknown[]>(
  report: (...args: Args) => void,
): (...args: Args) => void {
  return (...args) => {
    if (!reloading) report(...args)
  }
}

/**
 * Listens for Vite's `vite:preloadError` event when an open tab requests a chunk hash removed by a
 * newer deploy. Reloads the page at most once inside `guardWindowMs` so the tab fetches the new
 * entry HTML and chunk map without ever looping; a second failure inside the window is left alone
 * so the surrounding `ChunkErrorBoundary` catches and reports it. A page that cannot store the
 * reload's time reloads only when no reload loaded it, since the next page load would know of
 * nothing to stop it.
 */
export function installPreloadErrorHandler({
  target = typeof window === 'undefined' ? undefined : window,
  storage = pageSessionStorage,
  reload = () => window.location.reload(),
  now = () => Date.now(),
  guardWindowMs = defaultGuardWindowMs,
  loadedByReload = pageLoadedByReload,
}: {
  target?: PreloadErrorTarget | undefined
  storage?: ReloadStorage | undefined
  reload?: () => void
  now?: () => number
  guardWindowMs?: number
  loadedByReload?: () => boolean
} = {}): () => void {
  if (!target) return () => {}
  let reloadedInMemory = false
  const listener: EventListener = (event) => {
    const currentTime = now()
    const lastReload = readTimestamp(storage)
    if (reloadedInMemory || (lastReload !== null && currentTime - lastReload < guardWindowMs)) {
      return
    }
    if (!writeTimestamp(storage, currentTime) && loadedByReload()) return
    reloadedInMemory = true
    event.preventDefault()
    reloading = true
    reload()
  }
  target.addEventListener('vite:preloadError', listener)
  return () => {
    target.removeEventListener('vite:preloadError', listener)
    reloading = false
  }
}
