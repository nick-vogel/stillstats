import base from '../../../../vitest.config.ts'

export default {
  ...base,
  test: { ...base.test, include: ['docs/reviews/stillstats-645/repro/late-payment.test.ts'] },
}
