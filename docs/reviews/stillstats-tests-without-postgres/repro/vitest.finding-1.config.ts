import { defineConfig } from 'vitest/config'
import base from '../../../../vitest.config.ts'

export default defineConfig({
  ...base,
  plugins: [
    ...(base.plugins ?? []),
    {
      name: 'repro-unlisted-db-harness',
      enforce: 'pre',
      transform(_code, id) {
        if (id.endsWith('packages/token-vault/src/encryption.test.ts')) {
          return `
import { expect } from 'vitest'
import { databaseUrls, test } from '@creator-analytics/database/testing'

test('unlisted suite file uses database harness', async ({ web }) => {
  expect(databaseUrls().app).toContain('creator_analytics_test_worker_')
  expect(web).toBeDefined()
})
`
        }
      },
    },
  ],
})
