import base from '../../../../vitest.config.ts'

export default {
  ...base,
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-868/repro/history-reads.test.ts'],
  },
}
