const reloadGuardKey = 'stillstats:chunk-reload'
const guardWindowMs = 30_000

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

const pendingTimers = new Set<ReturnType<typeof setTimeout>>()
const deferredReports: Array<() => void> = []

/**
 * An error callback that says nothing while the page reloads for a missing chunk. Vite answers an
 * import whose error the handler below prevented with no module, so the screen's `lazy` throws a
 * TypeError before the reload lands, which names no fault of the screen. React can also catch an
 * error before the handler's timer has decided on a reload, so the report waits for that timer.
 */
export function unlessReloading<Args extends unknown[]>(
  report: (...args: Args) => void,
): (...args: Args) => void {
  return (...args) => {
    if (reloading) return
    if (pendingTimers.size > 0) {
      deferredReports.push(() => report(...args))
      return
    }
    report(...args)
  }
}

/** The errors Vite met loading a file the handler below left to the screen's boundary. */
const missingChunkErrors = new Set<unknown>()

/** Whether a caught error comes from a missing chunk, which a newer deploy removes, not a render. */
export function isMissingChunk(error: unknown): boolean {
  return reloading || missingChunkErrors.has(error)
}

/** The background loads on their way that nobody has asked for yet. */
const loadsAhead = new Set<object>()

/**
 * How many of those loads failed with each error and reload nothing. A browser fails every import
 * of a file that does not parse with one error, a later click's too, so each failure excuses one
 * event (stillstats#875).
 */
const failedAhead = new Map<unknown, number>()

function takeFailedAhead(error: unknown): boolean {
  const failures = failedAhead.get(error) ?? 0
  if (failures > 1) failedAhead.set(error, failures - 1)
  else failedAhead.delete(error)
  return failures > 0
}

/**
 * Loads a chunk nobody has asked for yet, so its failure reloads nothing and shows nothing: the
 * click that needs the chunk loads it again. Answers how to ask for the chunk while this load is on
 * its way, such as by that click. The load's failure is then the click's, and reloads the page.
 */
export function loadAhead<Loaded>(load: () => Promise<Loaded>): () => Promise<Loaded> {
  const ahead = {}
  loadsAhead.add(ahead)
  const loading = load()
  loading.then(
    () => loadsAhead.delete(ahead),
    (error: unknown) => {
      if (loadsAhead.delete(ahead)) failedAhead.set(error, (failedAhead.get(error) ?? 0) + 1)
    },
  )
  return () => {
    loadsAhead.delete(ahead)
    return loading
  }
}

/**
 * Listens for Vite's `vite:preloadError` event when an open tab requests a chunk hash removed by a
 * newer deploy. Reloads the page at most once inside `guardWindowMs` so the tab fetches the new
 * entry HTML and chunk map without ever looping; a second failure inside the window is left alone
 * so the surrounding `ChunkErrorBoundary` catches and reports it. A page that cannot store the
 * reload's time reloads only when no reload loaded it, since the next page load would know of
 * nothing to stop it. A failed background load (`loadAhead`) reloads nothing.
 */
export function installPreloadErrorHandler({
  target = window,
  storage = pageSessionStorage,
  reload = () => window.location.reload(),
  now = Date.now,
  loadedByReload = pageLoadedByReload,
}: {
  target?: PreloadErrorTarget
  storage?: () => ReloadStorage
  reload?: () => void
  now?: () => number
  loadedByReload?: () => boolean
} = {}): () => void {
  /** Reloads the page unless the guard holds it back, and answers whether it did. */
  const reloadOnce = (): boolean => {
    const currentTime = now()
    if (reloading || currentTime - readTimestamp(storage) < guardWindowMs) return false
    if (!writeTimestamp(storage, currentTime) && loadedByReload()) return false
    reloading = true
    reload()
    return true
  }
  const listener: EventListener = (event: Event & { payload?: unknown }) => {
    // Vite rejects the import with this same error when the event is not prevented.
    missingChunkErrors.add(event.payload)
    if (loadsAhead.size > 0) {
      // The event does not say whose import failed, and a click's can fail beside a background
      // load. Left to Vite, the error reaches its own load before the next timer runs.
      const timer = setTimeout(() => {
        pendingTimers.delete(timer)
        try {
          if (!takeFailedAhead(event.payload)) reloadOnce()
        } finally {
          if (pendingTimers.size === 0) {
            for (const report of deferredReports.splice(0)) {
              if (!reloading) report()
            }
          }
        }
      })
      pendingTimers.add(timer)
      return
    }
    if (reloadOnce()) event.preventDefault()
  }
  target.addEventListener('vite:preloadError', listener)
  return () => {
    target.removeEventListener('vite:preloadError', listener)
    for (const timer of pendingTimers) clearTimeout(timer)
    pendingTimers.clear()
    deferredReports.length = 0
    reloading = false
  }
}
