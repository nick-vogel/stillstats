import baseConfig from '../../../../vitest.config.ts'

export default {
  ...baseConfig,
  test: {
    ...baseConfig.test,
    include: ['docs/reviews/stillstats-804/repro/attach-race.test.ts'],
  },
}
