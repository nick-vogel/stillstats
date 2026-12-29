import { type ComponentType, lazy, useState } from 'react'
import { loadAhead } from './chunk-error.ts'

/** A screen in a file of its own, which can be loaded before the click that opens it. */
export type LazyScreen<Props extends object> = ComponentType<Props> & {
  /** Loads the screen's file in the background, once, unless the screen was opened already. */
  loadAhead: () => void
}

/**
 * A lazy screen that draws in the click's own render once its file is in. React holds a screen that
 * suspends for up to 300 ms after its fallback appeared, however fast the file came, and the screen
 * asks the API for nothing until then (stillstats#875).
 *
 * Each mount picks the loaded component or the lazy one once, and keeps it: a later render never
 * swaps one for the other, since a new component type would mount a new screen and drop the
 * creator's place on the old one (stillstats#209).
 */
export function lazyScreen<Props extends object>(
  load: () => Promise<ComponentType<Props>>,
): LazyScreen<Props> {
  type Module = { default: ComponentType<Props> }
  let Loaded: ComponentType<Props> | null = null
  let opened = false
  /** The background load's file, asked for by a click, while that load is on its way. */
  let askAhead: (() => Promise<Module>) | null = null

  const read = async (): Promise<Module> => {
    const Screen = await load()
    Loaded = Screen
    return { default: Screen }
  }
  const Lazy = lazy(() => {
    opened = true
    return askAhead ? askAhead() : read()
  })

  // biome-ignore lint/correctness/noComponentHookFactories: called once a screen as the module loads, as React's lazy is, never in a render.
  function Screen(props: Props) {
    const [Shown] = useState<ComponentType<Props>>(() => Loaded ?? Lazy)
    return <Shown {...props} />
  }
  return Object.assign(Screen, {
    loadAhead() {
      if (Loaded || opened || askAhead) return
      askAhead = loadAhead(() =>
        read().finally(() => {
          askAhead = null
        }),
      )
    },
  })
}
