// Moved from nick-vogel/nlvogel-site at `6d5d921`. The AC and issue numbers, the gate, the check
// scripts and any path outside `docs/research/` and this package that these comments cite are
// nlvogel-site's.

/**
 * One reducer owns the three slots, their titles, their object URLs and the render mode, because
 * their lifetimes interlock: whatever drops an image also revokes its URL and discards its decode.
 *
 * Replacing an image keeps the title, since a creator tries thumbnails against one title. Removing
 * it clears the title too.
 */

import { MASTER_LANDSCAPE, MASTER_SHORTS } from './thumbnail-sizes.ts'

export const SLOT_IDS = ['A', 'B', 'C'] as const
export type SlotId = (typeof SLOT_IDS)[number]

export type SlotImage = {
  /** The object URL. The reducer revokes it; nothing else may. */
  url: string
  name: string
  width: number
  height: number
}

export type Slot = {
  image: SlotImage | null
  title: string
  /**
   * The generation of the decode in flight, or `null`. A decode can resolve after its slot moved
   * on, through a replace, a clear or a second drop, and only a matching one lands.
   *
   * The caller supplies it from a ref, which increments at once. Taken from rendered state, two
   * handlers firing in one render would mint the same number.
   */
  pendingGeneration: number | null
}

export type Mode = 'landscape' | 'shorts'

/** `default` is also "detection has not run and nothing has ended it". */
export type ModeSource = 'default' | 'detected' | 'selected'

export type Preview = 'color' | 'grayscale'

/** Which conversion a gray render uses. Subordinate to `Preview`: choosing one never flips it. */
export type Conversion = 'luminance' | 'red' | 'blue'

/**
 * Whether the rails draw YouTube's New badge. One value for every slot, since candidates shown
 * under different chrome cannot be compared. The duration badge follows the same rule through
 * `ToolState`'s `videoLength`.
 */
export type NewBadgeVisibility = 'show' | 'hide'

/**
 * Which YouTube surface focus mode simulates. `ThumbnailTool` holds the value, not `ToolState`,
 * since entering focus mode changes DOM outside the tool.
 */
export type Surface = 'light' | 'dark'

/** How a file reached a slot, carried only so `thumbnail_load` can report it. */
export type LoadSource = 'drop' | 'picker' | 'paste'

/**
 * One landed image, and the only source of `thumbnail_load`. The reducer records it because the
 * component's ref lags the tree: two decodes resolving together would both read the state from
 * before the first, and both report detection.
 *
 * Append-only, since the component reports from a cursor. A stale decode appends nothing: the
 * creator never sees its image.
 */
export type LoadReport = {
  slot: SlotId
  /** True when THIS load ran auto-detection, which happens at most once per page load. */
  detected: boolean
  /** The mode in force once this load had landed. */
  mode: Mode
  source: LoadSource
}

export type ToolState = {
  slots: Record<SlotId, Slot>
  mode: Mode
  /**
   * Where the mode came from, and the latch: anything but `default` ends detection for this page
   * load. Not a slot count, which would detect again on a drained and refilled tool. The toolbar's
   * hint needs `detected` apart from `selected`.
   */
  modeSource: ModeSource
  /** Not persisted, like the three below: each answers one question about one design. */
  preview: Preview
  conversion: Conversion
  newBadge: NewBadgeVisibility
  /**
   * The video length as the field shows it while typed in, for every slot. Its seconds can pass 59:
   * `durationBadgeText` decides what the badge reads.
   */
  videoLength: string
  /** Every image that has LANDED in a slot this page load, in the order it landed. */
  loads: LoadReport[]
}

export type ToolAction =
  /** A file was accepted and its decode has started. Also the REPLACE path. */
  | { type: 'decode-started'; slot: SlotId; generation: number }
  /** `source` is the one thing about a load the reducer cannot work out. */
  | {
      type: 'decode-succeeded'
      slot: SlotId
      generation: number
      image: SlotImage
      source: LoadSource
    }
  | { type: 'decode-failed'; slot: SlotId; generation: number }
  | { type: 'title-changed'; slot: SlotId; title: string }
  /** Remove and clear are ONE path: the slot is being emptied, so the title goes too. */
  | { type: 'removed'; slot: SlotId }
  /** The segmented Format control. Sets the mode AND ends detection. */
  | { type: 'mode-selected'; mode: Mode }
  /** The segmented Preview control. Colour is the default on every load. */
  | { type: 'preview-selected'; preview: Preview }
  /** The segmented Conversion control. Luminance is the default on every load. */
  | { type: 'conversion-selected'; conversion: Conversion }
  /** The segmented New badge control. Show is the default on every load. */
  | { type: 'new-badge-selected'; newBadge: NewBadgeVisibility }
  /** The Video length field, as typed. Empty is the default on every load. */
  | { type: 'video-length-changed'; videoLength: string }

const emptySlot = (): Slot => ({ image: null, title: '', pendingGeneration: null })

/** Landscape until an image says otherwise, since the rails draw before any file arrives. */
export const initialToolState = (): ToolState => ({
  slots: { A: emptySlot(), B: emptySlot(), C: emptySlot() },
  mode: 'landscape',
  modeSource: 'default',
  preview: 'color',
  conversion: 'luminance',
  newBadge: 'show',
  videoLength: '',
  loads: [],
})

/** Detection is over for this page load. Read it; never re-derive it. */
export const isModeLatched = (state: ToolState): boolean => state.modeSource !== 'default'

/** The one detection rule. A square image is landscape. */
export const modeForImage = (image: Pick<SlotImage, 'width' | 'height'>): Mode =>
  image.width / image.height < 1 ? 'shorts' : 'landscape'

/** The mode's authored ratio, from its master size. Shorts is 9:16: the 2:3 tiles are a crop. */
export const modeRatio = (mode: Mode): number =>
  mode === 'shorts'
    ? MASTER_SHORTS.width / MASTER_SHORTS.height
    : MASTER_LANDSCAPE.width / MASTER_LANDSCAPE.height

/**
 * A share of the mode's ratio, not of the image's own. A 16:10 image in landscape is 10% off by the
 * first and 11.11% by the second, and 0.12 lets it pass under both.
 */
export const MISMATCH_MARGIN = 0.12

/**
 * Whether an image is far enough from the mode's shape for the tool to say so. A 2:3 cover in
 * Shorts is flagged on purpose, at 18.5% off: it can no longer be judged against the 9:16 tile.
 */
export const isMismatched = (image: Pick<SlotImage, 'width' | 'height'>, mode: Mode): boolean => {
  const target = modeRatio(mode)
  return Math.abs(image.width / image.height - target) / target > MISMATCH_MARGIN
}

/**
 * What a resolved decode does to the tool, read from the state before the action. The reducer both
 * acts on it and records it in `loads`, so the tool and `thumbnail_load` cannot disagree.
 */
export type DecodeOutcome = {
  /** The decode was superseded, so nothing lands and nothing is reported. */
  stale: boolean
  /** This load ran auto-detection, which can be true at most once per page load. */
  detected: boolean
  /** The mode in force once this decode has landed. */
  mode: Mode
}

export const decodeOutcome = (
  state: ToolState,
  slot: SlotId,
  generation: number,
  image: Pick<SlotImage, 'width' | 'height'>,
): DecodeOutcome => {
  if (state.slots[slot].pendingGeneration !== generation) {
    return { stale: true, detected: false, mode: state.mode }
  }
  if (isModeLatched(state)) return { stale: false, detected: false, mode: state.mode }
  return { stale: false, detected: true, mode: modeForImage(image) }
}

/**
 * The reducer revokes, which is impure on purpose: only it sees every image leave its slot. Safe
 * under StrictMode's double call: revoking twice does nothing, and the caller creates the URLs.
 */
const revoke = (image: SlotImage | null): void => {
  if (image) URL.revokeObjectURL(image.url)
}

/**
 * Revokes every live URL, on unmount. A plain function and not an action, because React may never
 * process an update dispatched while the component is torn down.
 */
export const revokeAll = (state: ToolState): void => {
  for (const id of SLOT_IDS) revoke(state.slots[id].image)
}

const withSlot = (state: ToolState, id: SlotId, next: Slot): ToolState => ({
  ...state,
  slots: { ...state.slots, [id]: next },
})

export const toolReducer = (state: ToolState, action: ToolAction): ToolState => {
  switch (action.type) {
    case 'decode-started': {
      // The image stays, since the new decode can fail. The generation supersedes any earlier one.
      const slot = state.slots[action.slot]
      return withSlot(state, action.slot, { ...slot, pendingGeneration: action.generation })
    }

    case 'decode-succeeded': {
      const slot = state.slots[action.slot]
      const outcome = decodeOutcome(state, action.slot, action.generation, action.image)
      // Superseded: no slot took this image, so nothing else would revoke its URL.
      if (outcome.stale) {
        revoke(action.image)
        return state
      }
      // The outgoing image goes now. This is the replace path, and the title
      // is deliberately untouched.
      revoke(slot.image)
      const next = withSlot(state, action.slot, {
        ...slot,
        image: action.image,
        pendingGeneration: null,
      })

      // After the stale guard, so only an image that lands can set the mode.
      const landed: ToolState = {
        ...next,
        loads: [
          ...next.loads,
          {
            slot: action.slot,
            detected: outcome.detected,
            mode: outcome.mode,
            source: action.source,
          },
        ],
      }

      if (!outcome.detected) return landed
      return { ...landed, mode: outcome.mode, modeSource: 'detected' }
    }

    case 'decode-failed': {
      const slot = state.slots[action.slot]
      if (slot.pendingGeneration !== action.generation) return state
      // A failed replace leaves the image the creator is still looking at.
      return withSlot(state, action.slot, { ...slot, pendingGeneration: null })
    }

    case 'title-changed': {
      const slot = state.slots[action.slot]
      return withSlot(state, action.slot, { ...slot, title: action.title })
    }

    case 'removed': {
      const slot = state.slots[action.slot]
      revoke(slot.image)
      // Clearing the generation is what discards a decode still in flight for
      // this slot. Without it, that decode arrives into an emptied slot and
      // refills it.
      return withSlot(state, action.slot, emptySlot())
    }

    case 'mode-selected': {
      // Latches even on the mode already active: any use of the control ends detection.
      return { ...state, mode: action.mode, modeSource: 'selected' }
    }

    case 'preview-selected': {
      return { ...state, preview: action.preview }
    }

    case 'conversion-selected': {
      return { ...state, conversion: action.conversion }
    }

    case 'new-badge-selected': {
      return { ...state, newBadge: action.newBadge }
    }

    case 'video-length-changed': {
      return { ...state, videoLength: action.videoLength }
    }
  }
}

/** The slots holding an image, in A, B, C order. */
export const filledSlots = (state: ToolState): SlotId[] =>
  SLOT_IDS.filter((id) => state.slots[id].image !== null)

/**
 * The slots with no image and no decode in flight, in A, B, C order. A pending slot is not empty: a
 * second file into it would supersede the first image before the creator saw it.
 */
export const emptySlots = (state: ToolState): SlotId[] =>
  SLOT_IDS.filter(
    (id) => state.slots[id].image === null && state.slots[id].pendingGeneration === null,
  )

/** The first of `emptySlots`, or `null`. */
export const firstEmptySlot = (state: ToolState): SlotId | null => emptySlots(state)[0] ?? null
