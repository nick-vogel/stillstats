// Limits: a seeded channel with fake Google exercises local validation only. Nick reading a
// connected channel on the deployed product checks live Google responses and quota.
import { expect } from 'vitest'
import { connectedCreator } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { test } from '../../../../packages/database/test/harness.ts'

test('two repeated parameters give the same first error as two invalid values in either order', async ({
  web,
}) => {
  const api = await startApi(web)
  const { browser, channelId } = await connectedCreator(
    api,
    { sub: '87301', email: 'sample@example.com', name: 'Sample' },
    'UC-sample',
    [],
  )
  const responses = []
  for (const query of [
    'sort=unknown&withoutRevenue=bad',
    'withoutRevenue=bad&sort=unknown',
    'sort=views&sort=-publishedAt&withoutRevenue=true&withoutRevenue=false',
    'withoutRevenue=true&withoutRevenue=false&sort=views&sort=-publishedAt',
  ]) {
    const response = await browser.fetch(`/api/channels/${channelId}/videos?${query}`)
    responses.push([response.status, await response.json()])
  }
  expect(responses).toEqual(Array.from({ length: 4 }, () => [400, { error: 'invalid_query' }]))
})
