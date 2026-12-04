/**
 * Whether the screen in `document` has landed: the signed-in header, or from 48rem the sidebar's
 * nav in its place, and the screen's heading are in, and no region is busy. It goes by elements and `aria-busy`, never by class: shadcn's Input
 * and Native Select carry `placeholder:text-muted-foreground`, and every placeholder already sits
 * in a busy region. The signed-out screen has a heading but no header and no nav. The walk runs this in the
 * page from its source text, so it reads nothing but its argument.
 *
 * The heading counts only while it renders (`checkVisibility`): while the next screen's lazy chunk
 * loads, React keeps the screen it left in the document under `display: none`, and its heading
 * is no sign the next screen landed (stillstats#209). A visually hidden heading still renders.
 */
export function screenLanded(document: {
  querySelector(selector: string): unknown
  querySelectorAll(selector: string): Iterable<{ checkVisibility(): boolean }>
}): boolean {
  const heading = [...document.querySelectorAll('main h1')].some((h1) => h1.checkVisibility())
  const signedIn = document.querySelector('main header, main nav') && heading
  return !!signedIn && !document.querySelector('[aria-busy="true"]')
}
