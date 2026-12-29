import { signedInReadKeptMs } from '../kept.ts'
import type { SurfaceOptions } from './page-watcher.ts'

/**
 * Whether a tab draws the engaged views pill in its new places: `refreshing` while the last answer
 * was on and the one that replaces it is still out.
 */
type Release = 'off' | 'on' | 'refreshing'

/**
 * Whether the engaged views pill's new places on www.youtube.com are released
 * (`release_more_page_pills`, stillstats#760), for a tab: the last answer the background gave, off
 * until it gives one and off when it cannot. A surface asks only where the page has such a place.
 * It never waits: a pass that finds an answer still out goes on without the new places, and
 * `changed` runs once an answer turns them on, on again or off. The background keeps the flag for
 * every tab (`keptFlag`), so an ask is seldom a request, and a tab asks it again once an answer is
 * `signedInReadKeptMs` old. No timer asks: a tab nothing changes in keeps what it shows.
 */
export function morePagePills({ ask }: Pick<SurfaceOptions, 'ask'>) {
  return releaseOf(() => ask({ type: 'more-page-pills' }))
}

/** `morePagePills`' holder for any flag the background answers, which `askFlag` asks. */
export function releaseOf(askFlag: () => Promise<boolean>) {
  let on = false
  let answeredAt: number | undefined
  let asking = false
  let notify: () => void = () => {}

  /** What the last answer allows now, asking for none. */
  const state = (): Release => {
    if (!on) return 'off'
    return asking ? 'refreshing' : 'on'
  }

  return {
    state,

    /** What the last answer allows now, asking for a new one when there is none or it is too old. */
    ask(changed: () => void): Release {
      // The latest asker's: an earlier navigation's pass has nothing left to place.
      notify = changed
      const stands = answeredAt !== undefined && Date.now() - answeredAt < signedInReadKeptMs
      if (!asking && !stands) {
        asking = true
        void Promise.resolve()
          .then(askFlag)
          .catch(() => false)
          .then((answer) => {
            const wasOn = on
            asking = false
            answeredAt = Date.now()
            on = answer
            if (answer || wasOn) notify()
          })
      }
      return state()
    },
  }
}

/** A tab's holder of the release. */
export type MorePagePills = ReturnType<typeof morePagePills>
