import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: [
      'docs/reviews/stillstats-761/repro/signed-in-playlist-detour.test.ts',
      'docs/reviews/stillstats-761/repro/signed-in-playlist-hidden-container.test.ts',
    ],
    globalSetup: [],
  },
})
