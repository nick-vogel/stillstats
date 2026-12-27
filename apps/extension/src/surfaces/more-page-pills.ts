import { signedInReadKeptMs } from '../kept.ts'
import type { SurfaceOptions } from './page-watcher.ts'

/**
 * Whether the engaged views pill's new places on www.youtube.com are released
 * (`release_more_page_pills`, stillstats#760), for a tab: the last answer the background gave, off
 * until it gives one and off when it cannot. A surface asks only where the page has such a place.
 * It never waits: a pass that finds the answer still out goes on without the new places, and
 * `changed` runs once an answer turns them on or off. The background keeps the flag for every tab
 * (`keptFlag`), so an ask is seldom a request, and a tab asks it again once an answer is
 * `signedInReadKeptMs` old.
 */
export function morePagePills({ ask }: Pick<SurfaceOptions, 'ask'>) {
  let on = false
  let answeredAt: number | undefined
  let asking = false
  let notify: () => void = () => {}

  return (changed: () => void): boolean => {
    // The latest asker's: an earlier navigation's pass has nothing left to place.
    notify = changed
    const stands = answeredAt !== undefined && Date.now() - answeredAt < signedInReadKeptMs
    if (!asking && !stands) {
      asking = true
      void Promise.resolve()
        .then(() => ask({ type: 'more-page-pills' }))
        .catch(() => false)
        .then((answer) => {
          asking = false
          answeredAt = Date.now()
          if (answer === on) return
          on = answer
          notify()
        })
    }
    return on
  }
}

/** A tab's holder of the release. */
export type MorePagePills = ReturnType<typeof morePagePills>
