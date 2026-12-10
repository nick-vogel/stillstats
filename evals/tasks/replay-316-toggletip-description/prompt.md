# `Toggletip`'s dialog sets `aria-label` only and no `aria-describedby`, so its accessible description is empty and screen readers do not announce the note's text when it opens

Found by the epic range review of #244, pre-pr-review-1.md finding 2, MEDIUM, at 5deb183513a50ef561d52d686eb653bf17058816.

The doc: [pre-pr-review-1.md](https://github.com/nick-vogel/stillstats/issues/244#issuecomment-7492111530)

## The finding: `Toggletip`'s dialog sets `aria-label` only and no `aria-describedby`, so its accessible description is empty and screen readers do not announce the note's text when it opens

- **Location:** `apps/web/src/Toggletip.tsx:12-23`
- **Attribution:** introduced. `apps/web/src/Toggletip.tsx` does not exist on `$BASE` (`37b15ae2ec3e0f49d6994dda7efca5008c1d7e4f`), and `git log --oneline --reverse -S'card-info-popup' 37b15ae2ec3e0f49d6994dda7efca5008c1d7e4f..HEAD` names `b78fe4ce` (`stillstats#255 The summary's notes move onto their cards as toggletips, and the purge note to the end`, merged in `76550890`).
- **Real-world trigger:** every screen-reader user who opens any card's info button (`"About this revenue"` or `"About the stored history"`) on any layout or viewport. With `release_summary_rhythm` off, all three notes were visible paragraphs in the document flow; with it on, opening the toggletip moves focus to a dialog whose accessible description is empty, announcing only `"About this revenue, dialog"` instead of reading the note text, directly missing `#244` User Story 19 (_"As a creator using a screen reader, I want the note's text read when it opens, so that I get the same information as a sighted creator"_).

**Evidence** — `apps/web/src/Toggletip.tsx:12-23`:

```tsx
export function Toggletip({ note: { name, texts } }: { note: CardNote }) {
  return (
    <Popover>
      <PopoverTrigger className="card-info" aria-label={name}>
        <InfoIcon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent className="card-info-popup" aria-label={name}>
        {texts.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </PopoverContent>
    </Popover>
  )
}
```
Base UI's `PopoverPopup` sets `'aria-describedby': descriptionId` only when a `Popover.Description` is mounted or an explicit `aria-describedby` prop is passed.

**Failure mode** — Opening `"About this revenue"` on the real built app in headless Chrome renders `<div role="dialog" aria-label="About this revenue" tabindex="-1">` with `aria-describedby="null"`. Chrome's `Accessibility.getFullAXTree` reports `{ role: "dialog", name: "About this revenue" }` with no `description` property. The doc comment at `apps/web/src/Toggletip.tsx:9-10` claims _"it holds nothing to tab to, so it takes focus itself as it opens and a screen reader reads the note"_, which does not hold without `aria-describedby`. Executed Vitest repro fails with `expected [] to deeply equal [...]`.

**Recommended fix** — wire `aria-describedby` on `PopoverContent` to the IDs of its note paragraphs using `useId()` (mirroring `aria-describedby` in `AdminFeedback.tsx`, `LayoutDialog.tsx`, and `ListSelect.tsx` without altering `popover.tsx` or wrapping the `<p>` grid children):

```diff
--- a/apps/web/src/Toggletip.tsx
+++ b/apps/web/src/Toggletip.tsx
@@ -1,4 +1,5 @@
 import { InfoIcon } from 'lucide-react'
+import { useId } from 'react'
 import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
 import type { CardNote } from './card-notes.ts'
 
@@ -10,14 +11,18 @@
  * nothing to tab to, so it takes focus itself as it opens and a screen reader reads the note.
  */
 export function Toggletip({ note: { name, texts } }: { note: CardNote }) {
+  const id = useId()
+  const describedBy = texts.map((_, index) => `${id}-${index}`).join(' ')
   return (
     <Popover>
       <PopoverTrigger className="card-info" aria-label={name}>
         <InfoIcon aria-hidden="true" />
       </PopoverTrigger>
-      <PopoverContent className="card-info-popup" aria-label={name}>
-        {texts.map((text) => (
-          <p key={text}>{text}</p>
+      <PopoverContent className="card-info-popup" aria-label={name} aria-describedby={describedBy}>
+        {texts.map((text, index) => (
+          <p key={text} id={`${id}-${index}`}>
+            {text}
+          </p>
         ))}
       </PopoverContent>
     </Popover>
```

**Remediation brief**

- **Design intent:** When focus moves onto a toggletip's `role="dialog"` popup on open, the dialog must expose both its accessible name (`aria-label={name}`) and its accessible description (`aria-describedby` referencing every `<p>` in order) so screen readers read the note's full text automatically on open. Keeping the `<p>` elements as direct children of `.card-info-popup` preserves its `display: grid; gap: 0.5rem` layout. Verified in Chrome CDP `Accessibility.getFullAXTree`: `description` computes to `"YouTube converts revenue at its daily exchange rate. Your final amount is in AdSense. YouTube ties $23.09 of this channel's revenue to no video or format."`.
- **Full surface:** `apps/web/src/Toggletip.tsx:1-24`, plus an assertion in `apps/web/src/summary-notes.test.ts` that each open `[role="dialog"]`'s `aria-describedby` resolves to its note paragraphs in order. No other caller uses `Toggletip` (`git grep -n Toggletip apps/web/src` finds only `Cards.tsx:9`, `Cards.tsx:63`, and `Toggletip.tsx:12`).
- **Must preserve:** `role="dialog"`, `aria-label={name}`, focus moving into the popup on open and returning to the trigger on Escape, outside click, and second press, and `.card-info-popup`'s grid spacing between paragraphs. Suite: `pnpm exec vitest run apps/web/src/summary-notes.test.ts`.
- **Do not touch:** `apps/web/src/components/ui/popover.tsx` (`PopoverContent` already forwards `...props` onto `PopoverPrimitive.Popup` after Base UI's default props, so `aria-describedby` overrides `undefined`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-244/repro/vitest.config.ts --root .` fails today (`expected [] to deeply equal [...]`) and must pass after the fix.

## Repro

Save each file at its path in the repo, then run from the repo root:

```sh
pnpm exec vitest run --config docs/reviews/stillstats-244/repro/vitest.config.ts --root .
```

`docs/reviews/stillstats-244/repro/toggletip-description.test.ts`:

````ts
// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, test } from 'vitest'
import { Toggletip } from '../../../../apps/web/src/Toggletip.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('Toggletip dialog accessible description (stillstats#244)', () => {
  test('the open dialog describes itself with its note paragraphs through aria-describedby', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    try {
      const texts = [
        'YouTube converts revenue at its daily exchange rate. Your final amount is in AdSense.',
        "YouTube ties $23.09 of this channel's revenue to no video or format.",
      ]
      await act(async () => {
        root.render(createElement(Toggletip, { note: { name: 'About this revenue', texts } }))
      })
      const button = host.querySelector<HTMLButtonElement>(
        'button[aria-label="About this revenue"]',
      )
      if (!button) throw new Error('No toggletip button rendered')
      await act(async () => button.click())

      const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
      expect(dialog).not.toBeNull()
      const describedBy = dialog?.getAttribute('aria-describedby') ?? ''
      const resolved = describedBy
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => document.getElementById(id)?.textContent)
      expect(resolved).toEqual(texts)
    } finally {
      await act(async () => root.unmount())
      host.remove()
    }
  })
})
````

`docs/reviews/stillstats-244/repro/vitest.config.ts`:

````ts
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const webModules = fileURLToPath(new URL('../../../../apps/web/node_modules', import.meta.url))

export default defineConfig({
  ...base,
  resolve: {
    ...base.resolve,
    alias: {
      '@': fileURLToPath(new URL('../../../../apps/web/src', import.meta.url)),
      react: `${webModules}/react`,
      'react-dom': `${webModules}/react-dom`,
    },
  },
  test: { ...base.test, include: ['docs/reviews/stillstats-244/repro/*.test.ts'] },
})
````
