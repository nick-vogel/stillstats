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
 * Reaches the page's `sessionStorage` on each call, so a browser that throws on the reach itself
 * (when site data is blocked) throws where `readTimestamp` and `writeTimestamp` catch it rather
 * than aborting startup. Precedent: `pageStorage` in `theme.ts`.
 */
const pageSessionStorage = (): ReloadStorage => sessionStorage

/** The time of the last reload, or 0 when the storage holds none or cannot be read. */
function readTimestamp(storage: () => ReloadStorage): number {
  try {
    return Number(storage().getItem(reloadGuardKey))
  } catch {
    return 0
  }
}

/**
 * Stores the time of the reload, and answers whether the next page load will read it. Storage can
 * be full, or blocked by the browser.
 */
function writeTimestamp(storage: () => ReloadStorage, timestamp: number): boolean {
  try {
    storage().setItem(reloadGuardKey, String(timestamp))
  } catch {}
  return readTimestamp(storage) === timestamp
}

/** Whether a reload, the page's own or the creator's, loaded this page. */
function pageLoadedByReload(): boolean {
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  return navigation?.type === 'reload'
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

/** The errors Vite met loading a file the handler below left to the screen's boundary. */
const missingChunkErrors = new Set<unknown>()

/** Whether a caught error comes from a missing chunk, which a newer deploy removes, not a render. */
export function isMissingChunk(error: unknown): boolean {
  return reloading || missingChunkErrors.has(error)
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
  target = window,
  storage = pageSessionStorage,
  reload = () => window.location.reload(),
  now = Date.now,
  guardWindowMs = defaultGuardWindowMs,
  loadedByReload = pageLoadedByReload,
}: {
  target?: PreloadErrorTarget
  storage?: () => ReloadStorage
  reload?: () => void
  now?: () => number
  guardWindowMs?: number
  loadedByReload?: () => boolean
} = {}): () => void {
  const listener: EventListener = (event: Event & { payload?: unknown }) => {
    // Vite rejects the import with this same error when the event is not prevented.
    missingChunkErrors.add(event.payload)
    const currentTime = now()
    if (reloading || currentTime - readTimestamp(storage) < guardWindowMs) return
    if (!writeTimestamp(storage, currentTime) && loadedByReload()) return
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
