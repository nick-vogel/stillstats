// Repro for stillstats#384 adversarial finding 3:
// `apps/web/src/components/ui/popup-layer.ts` extracted the positioner Tailwind classes
// (`isolate`, `z-0`, `z-2`) out of `tooltip.tsx`, `popover.tsx`, and `dropdown-menu.tsx` into bare
// object string literals and was omitted from `apps/web/test/web.test.ts`'s per-component ADR 0014
// rule 3 check, so `classNamesIn()` reads zero classes from it.
//
// Run from the repository root:
//   node docs/reviews/stillstats-384/repro/popup-layer-built-css-classes.ts
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { classNamesIn } from '../../../../apps/web/test/built-css.ts'

const popupLayerSource = readFileSync(
  fileURLToPath(new URL('../../../../apps/web/src/components/ui/popup-layer.ts', import.meta.url)),
  'utf8',
)
const webTestSource = readFileSync(
  fileURLToPath(new URL('../../../../apps/web/test/web.test.ts', import.meta.url)),
  'utf8',
)

const extracted = classNamesIn(popupLayerSource)
const missingClasses = ['isolate', 'z-0', 'z-2'].filter((name) => !extracted.includes(name))
const listedInWebTest = webTestSource.includes("'popup-layer.ts'")

console.log(JSON.stringify({ extracted, missingClasses, listedInWebTest }))

if (missingClasses.length > 0 || !listedInWebTest) {
  console.error(
    `FAIL: popup-layer.ts is outside the built-CSS class audit (missingClasses=${JSON.stringify(missingClasses)}, listedInWebTest=${listedInWebTest})`,
  )
  process.exitCode = 1
}
