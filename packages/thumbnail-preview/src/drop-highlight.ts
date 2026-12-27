// Moved from nick-vogel/nlvogel-site at `6d5d921`. The AC and issue numbers, the gate, the check
// scripts and any path outside `docs/research/` and this package that these comments cite are
// nlvogel-site's.

/**
 * The drop-zone highlight, as a depth counter per zone. A counter and not a flag, because
 * `dragenter` and `dragleave` bubble: a pointer moving onto a button inside a zone fires both on
 * the zone, and a flag would go out with the pointer still inside.
 *
 * `reset` is here because a drag can end with no `drop`, such as one released outside the window,
 * and would leave its zone lit.
 */

/** Zone ids are the caller's own union, so a typo cannot address a zone. */
export type DropHighlight<Zone extends string> = {
  /** A `dragenter` for `zone`: deepens it by one and lights it. */
  enter: (zone: Zone) => Zone | null
  /** A `dragleave` for `zone`: shallows it by one, clearing only at zero. */
  leave: (zone: Zone) => Zone | null
  /** A `drop`: the drag ended where it meant to, so everything clears. */
  drop: () => null
  /** The recovery path: the drag ended anywhere else, so everything clears. */
  reset: () => null
}

/** Each method returns the lit zone, so an event handler can pass it straight to `setOver`. */
export const createDropHighlight = <Zone extends string>(): DropHighlight<Zone> => {
  const depth = new Map<Zone, number>()
  let over: Zone | null = null

  // Two names for one function: `drop` is a drag's expected end, `reset` recovers one without it.
  const clear = (): null => {
    depth.clear()
    over = null
    return null
  }

  return {
    enter: (zone) => {
      depth.set(zone, (depth.get(zone) ?? 0) + 1)
      over = zone
      return over
    },

    leave: (zone) => {
      // Floored at zero: a drag can begin inside the zone, so its first event can be a leave.
      const next = Math.max(0, (depth.get(zone) ?? 0) - 1)
      if (next === 0) depth.delete(zone)
      else depth.set(zone, next)

      // A leave from a neighbour must not put out the zone the pointer already moved to.
      if (next === 0 && over === zone) over = null
      return over
    },

    drop: clear,
    reset: clear,
  }
}
