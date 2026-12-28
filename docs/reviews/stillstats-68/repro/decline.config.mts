import config from './refusals.config.mts'

export default {
  ...config,
  test: { ...config.test, include: ['docs/reviews/stillstats-68/repro/decline.test.ts'] },
}
