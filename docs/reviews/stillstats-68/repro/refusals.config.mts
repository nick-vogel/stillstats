import { fileURLToPath } from 'node:url'
import config from '../../../../vitest.config.ts'

const react = fileURLToPath(new URL('../../../../apps/web/node_modules/react', import.meta.url))

export default {
  ...config,
  resolve: { ...config.resolve, alias: { ...config.resolve?.alias, react } },
  test: {
    ...config.test,
    include: ['docs/reviews/stillstats-68/repro/refusals.test.ts'],
    globalSetup: [],
    fsModuleCache: false,
  },
}
