// Moved from nick-vogel/nlvogel-site at `6d5d921`. The AC and issue numbers, the gate, the check
// scripts and any path outside `docs/research/` and this package that these comments cite are
// nlvogel-site's.

/**
 * What the tool says about a candidate whose shape does not match the mode.
 *
 * Four cases: each mode, against whether the image belongs to it. Both modes have a mismatch of the
 * right orientation, a 4:3 photo in landscape and a 2:3 cover in Shorts, and neither may be called
 * an image for the other mode. No sentence calls the file broken: each says what the preview does.
 */
import { type Mode, modeForImage, type SlotId, type SlotImage } from './slot-state.ts'

export type MismatchNotice = {
  /** The bold opening sentence. */
  headline: string
  /** The explanation. One sentence. */
  body: string
  /** The one-click action's label. */
  actionLabel: string
  /** The mode the action switches to. */
  targetMode: Mode
  /** The word on the candidate chip: what the image is. The tile's says what the tile does. */
  chipMarker: string
}

/** The tile marker never varies: it names what the tile does, not what it holds. */
export const TILE_MARKER = 'Cropped'

export const mismatchNotice = (
  slot: SlotId,
  image: Pick<SlotImage, 'width' | 'height'>,
  mode: Mode,
): MismatchNotice => {
  const belongsElsewhere = modeForImage(image) !== mode

  if (mode === 'landscape') {
    return belongsElsewhere
      ? {
          headline: `${slot} is a vertical image.`,
          body: `Landscape mode crops it to 16:9, so the edges you designed are gone. Switch to Shorts to judge it fairly.`,
          actionLabel: 'Switch to Shorts',
          targetMode: 'shorts',
          chipMarker: 'Vertical',
        }
      : {
          headline: `${slot} is not 16:9.`,
          body: `Landscape mode crops ${slot} to 16:9, so the edges you designed are gone.`,
          actionLabel: 'Switch to Shorts',
          targetMode: 'shorts',
          chipMarker: 'Cropped',
        }
  }

  return belongsElsewhere
    ? {
        headline: `${slot} is a landscape image.`,
        body: `Shorts mode shows a 9:16 frame, so most of ${slot} is cropped away.`,
        actionLabel: 'Switch to Landscape',
        targetMode: 'landscape',
        chipMarker: 'Landscape',
      }
    : {
        headline: `${slot} is already cropped.`,
        body: `Shorts mode shows the full 9:16 frame, so ${slot} is judged against more height than it was exported with.`,
        actionLabel: 'Switch to Landscape',
        targetMode: 'landscape',
        chipMarker: 'Cropped',
      }
}
