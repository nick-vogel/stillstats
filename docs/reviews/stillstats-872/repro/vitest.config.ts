import base from '../../../../vitest.config.ts'

export default {
  ...base,
  test: {
    ...base.test,
    include: ['docs/reviews/stillstats-872/repro/studio-card-reads.test.ts'],
    maxWorkers: 1,
    // An agent's run hides what a passing test prints, and the printed numbers are the result.
    reporters: ['default'],
    silent: false,
  },
}
