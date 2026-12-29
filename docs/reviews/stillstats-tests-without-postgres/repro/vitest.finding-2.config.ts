import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

const startApiPath = fileURLToPath(
  new URL('../../../../apps/api/test/start-api.ts', import.meta.url),
)

export default defineConfig({
  ...base,
  plugins: [
    ...(base.plugins ?? []),
    {
      name: 'repro-unlisted-start-api',
      enforce: 'pre',
      transform(_code, id) {
        if (id.endsWith('packages/api-types/src/days.test.ts')) {
          return `
import { test } from 'vitest'
import { startApi } from ${JSON.stringify(startApiPath)}

test('unlisted suite file calls startApi without harness', async () => {
  await startApi({} as never)
})
`
        }
      },
    },
  ],
})
