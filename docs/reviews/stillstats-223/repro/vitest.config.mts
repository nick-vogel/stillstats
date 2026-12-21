import base from '../../../../vitest.config.ts'

export default {
  ...base,
  test: {
    ...base.test,
    globalSetup: [],
    setupFiles: ['docs/reviews/stillstats-223/repro/delay.mjs'],
    include: ['apps/site/src/analytics-request.test.ts'],
  },
}
