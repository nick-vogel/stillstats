import { expect, test } from 'vitest'
import { createProductApi } from '../../../../apps/extension/src/product-api.ts'

test('readFlag treats a JSON array in flags as unread (undefined) rather than a valid false', async () => {
  const api = createProductApi({
    origin: 'https://stillstats.com',
    fetch: (async () => Response.json({ flags: [] })) as typeof fetch,
    now: () => 0,
  })

  expect(await api.readFlag('release_more_page_pills')).toBeUndefined()
})
