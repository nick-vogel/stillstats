/**
 * `selector` with its pseudo-elements and states set aside, so a rule is matched by the elements it
 * can style and not by the state they are in. `extract-studio-styles.ts` runs its source in the
 * page, so it uses nothing from outside itself.
 */
export function testedSelector(selector: string): string {
  const dynamic =
    /:(hover|active|focus|focus-visible|focus-within|visited|target|placeholder-shown)(?![\w-])/g
  const pseudoElement =
    /::?(before|after|first-line|first-letter|placeholder|selection|marker|backdrop|-webkit-[\w-]+|-moz-[\w-]+|part\([^)]*\)|slotted\([^)]*\))(?![\w-])/g
  return selector.replace(pseudoElement, '').replace(dynamic, '')
}
