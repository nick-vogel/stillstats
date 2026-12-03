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

function writeTimestamp(storage: ReloadStorage | undefined, timestamp: number): void {
  if (!storage) return
  try {
    storage.setItem(reloadGuardKey, String(timestamp))
  } catch {
    // Storage can be blocked in private browsing; the guard simply skips persistence.
  }
}

/**
 * Listens for Vite's `vite:preloadError` event when an open tab requests a chunk hash removed by a
 * newer deploy. Reloads the page at most once inside `guardWindowMs` so the tab fetches the new
 * entry HTML and chunk map without ever looping; a second failure inside the window is left alone
 * so the surrounding `ChunkErrorBoundary` catches and reports it.
 */
export function installPreloadErrorHandler({
  target = typeof window === 'undefined' ? undefined : window,
  storage = pageSessionStorage,
  reload = () => window.location.reload(),
  now = () => Date.now(),
  guardWindowMs = defaultGuardWindowMs,
}: {
  target?: PreloadErrorTarget | undefined
  storage?: ReloadStorage | undefined
  reload?: () => void
  now?: () => number
  guardWindowMs?: number
} = {}): () => void {
  if (!target) return () => {}
  let reloadedInMemory = false
  const listener: EventListener = (event) => {
    const currentTime = now()
    const lastReload = readTimestamp(storage)
    if (reloadedInMemory || (lastReload !== null && currentTime - lastReload < guardWindowMs)) {
      return
    }
    reloadedInMemory = true
    writeTimestamp(storage, currentTime)
    event.preventDefault()
    reload()
  }
  target.addEventListener('vite:preloadError', listener)
  return () => target.removeEventListener('vite:preloadError', listener)
}
