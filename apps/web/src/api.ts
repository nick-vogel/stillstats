import type { ErrorAnswer, RefusalAnswer } from '@creator-analytics/api-types'
import { useCallback, useState } from 'react'

/** Reads one of the API's answers. A refusal or an error arrives as the answer, not as a throw. */
export async function readAnswer<T>(path: string): Promise<T | RefusalAnswer | ErrorAnswer> {
  try {
    // credentials: 'include' is equivalent to 'same-origin' for same-origin paths and matches
    // `<link rel="preload" as="fetch" crossorigin="use-credentials">` emitted by the API.
    const response = await fetch(path, { credentials: 'include' })
    return (await response.json()) as T | RefusalAnswer | ErrorAnswer
  } catch {
    return { error: 'internal' }
  }
}

/**
 * Hands the read's result to `onRead`, or its failure's text to `onFail`, unless the cancel it
 * answers runs first. An effect returns the cancel, so a slow read for an earlier channel or route
 * never lands over the current one.
 */
export function latestOnly<T>(
  read: Promise<T>,
  onRead: (result: T) => void,
  onFail: (message: string) => void,
): () => void {
  let current = true
  read.then(
    (result) => current && onRead(result),
    (reason: unknown) => current && onFail(String(reason)),
  )
  return () => {
    current = false
  }
}

/**
 * State that belongs to the request `key` names, such as its answer: null from the first render
 * that names another request, so nothing of the last one is drawn under a new selection. A key left
 * and returned to is a new request too, whose screen waits for its own answer. The setter keeps a
 * value for the request of the render that gave it, and is another one for each request, so an
 * effect that reads with it runs again for each.
 */
export function useRequestState<T>(key: string): [T | null, (value: T) => void] {
  const [request, setRequest] = useState({ key })
  if (request.key !== key) setRequest({ key })
  const [held, setHeld] = useState<{ request: { key: string }; value: T } | null>(null)
  const hold = useCallback((value: T) => setHeld({ request, value }), [request])
  return [held?.request === request ? held.value : null, hold]
}
