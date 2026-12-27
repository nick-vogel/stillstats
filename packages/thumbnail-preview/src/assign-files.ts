// Moved from nick-vogel/nlvogel-site at `6d5d921`. The AC and issue numbers, the gate, the check
// scripts and any path outside `docs/research/` and this package that these comments cite are
// nlvogel-site's.

/**
 * Where a dropped set of files goes, and what the tool says about it.
 *
 * Refused files leave the set first, then the accepted ones fill the slots in order: an SVG and a
 * PNG dropped together put the PNG in slot A.
 */

import { acceptImage, type CandidateFile } from './accept-image.ts'
import { SLOT_IDS, type SlotId, type ToolState } from './slot-state.ts'

export type Rejection = {
  name: string
  message: string
}

/** Generic over the file type, so a caller that passes `File` objects gets them back uncast. */
export type AssignmentPlan<T extends CandidateFile = CandidateFile> = {
  /** Accepted files paired with the slot each one takes, in order. */
  assignments: { slot: SlotId; file: T }[]
  /** Refused by `acceptImage`. These never consume a slot. */
  rejected: Rejection[]
  /** ACCEPTED files with no slot left to take. */
  overflow: number
  /** Every file dropped, the refused ones included: "You dropped N files" opens with this. */
  dropped: number
}

/**
 * A drop aimed at a slot starts there, full or not: on a full slot that is a replace. The other
 * files take the empty slots in order, less the target, so it is never repeated.
 */
const slotOrder = (state: ToolState, target: SlotId | null): SlotId[] => {
  const empty = SLOT_IDS.filter((id) => state.slots[id].image === null && id !== target)
  return target ? [target, ...empty] : empty
}

export const planAssignment = <T extends CandidateFile>(
  files: T[],
  state: ToolState,
  target: SlotId | null = null,
): AssignmentPlan<T> => {
  const accepted: T[] = []
  const rejected: Rejection[] = []

  for (const file of files) {
    const verdict = acceptImage(file)
    if (verdict.outcome === 'reject') {
      rejected.push({ name: file.name, message: verdict.message })
      continue
    }
    accepted.push(file)
  }

  const order = slotOrder(state, target)
  const assignments = accepted
    .slice(0, order.length)
    .map((file, index) => ({ slot: order[index] as SlotId, file }))

  return {
    assignments,
    rejected,
    overflow: accepted.length - assignments.length,
    dropped: files.length,
  }
}

/**
 * Spelled, up to five, because a numeral in a sentence reads as a measurement
 * on a page whose numerals are all pixel counts. Above five it falls back to
 * digits rather than growing a word list nobody will maintain.
 */
const COUNT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five']
const spell = (n: number): string => COUNT_WORDS[n] ?? String(n)

/**
 * The rejection message, or `null` when nothing was rejected. It names every file, since the
 * creator is looking at a folder of similar names. When the reasons differ, it gives the shared
 * constraint instead of stacking them.
 */
export const rejectionMessage = (rejected: Rejection[]): string | null => {
  if (rejected.length === 0) return null

  const names = rejected.map((r) => r.name)
  if (rejected.length === 1)
    return `${names[0]} was not added. ${(rejected[0] as Rejection).message}`

  const reasons = new Set(rejected.map((r) => r.message))
  if (reasons.size === 1) return `${names.join(', ')} were not added. ${[...reasons][0]}`

  return `${names.join(', ')} were not added. Use a JPG, PNG, WebP, AVIF or GIF of 25 MB or less.`
}

/**
 * The remainder message, or `null` when every accepted file found a slot. Apart from the rejection
 * message, since nothing is wrong with these files: the tool holds three.
 */
export const overflowMessage = (plan: AssignmentPlan<CandidateFile>): string | null => {
  if (plan.overflow <= 0) return null

  const took = plan.assignments.map((a) => a.slot)
  // A full tool took nothing, so there are no slots to name.
  if (took.length === 0) {
    return `The tool holds three thumbnails at a time and all three slots are full. Remove one, then add ${plan.overflow === 1 ? 'this image' : 'these images'}.`
  }

  const taken =
    took.length > 1 ? `${took.slice(0, -1).join(', ')} and ${took[took.length - 1]}` : took[0]

  return `You dropped ${spell(plan.dropped)} files. ${taken} took the first ${spell(took.length)}. The tool holds three at a time, so the other ${spell(plan.overflow)} ${plan.overflow === 1 ? 'was' : 'were'} not added.`
}
