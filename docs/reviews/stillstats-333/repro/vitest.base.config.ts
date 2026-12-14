// The same repro tests, with apps/web/src/Placeholder.tsx as it stood at the merge-base
// (be9c0b1a, "Merge pull request #345"), read through `git show`, so a test that fails on the
// branch head and passes here is a behaviour the branch introduced. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-333/repro/vitest.base.config.ts --root .
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import head from './vitest.config.ts'

const base = 'be9c0b1ac0670f471ca399a64e842e9b9384e57b'
const placeholder = fileURLToPath(
  new URL('../../../../apps/web/src/Placeholder.tsx', import.meta.url),
)

export default defineConfig({
  ...head,
  plugins: [
    ...(head.plugins ?? []),
    {
      name: 'placeholder-at-merge-base',
      enforce: 'pre',
      load(id) {
        if (id.split('?')[0] !== placeholder) return null
        return execFileSync('git', ['show', `${base}:apps/web/src/Placeholder.tsx`], {
          encoding: 'utf8',
        })
      },
    },
  ],
})
