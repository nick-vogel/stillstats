// @vitest-environment happy-dom
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  click,
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'
import { addBlockText } from '../../../../apps/web/src/subscribe.ts'

describe('repro: Settings shows raw removal_pending code when block preview refuses for an unrecorded schedule (stillstats#68)', () => {
  let rendered: RenderedApp | null = null

  afterEach(() => {
    rendered?.unmount()
    rendered = null
    vi.restoreAllMocks()
  })

  test('clicking Add a block when GET /api/me/block-preview answers 409 removal_pending shows a readable message, not the raw code', async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel]
    api.entitlements = {
      paidTierOffered: true,
      canSubscribe: false,
      canManage: true,
      canAddBlock: true,
      canRemoveBlock: true,
      removal: null,
      blocks: 2,
      grants: [],
      slotsInUse: 1,
      channels: [
        {
          channelId: fakeChannel.id,
          tier: 'paid',
          owner: true,
          picked: true,
          purgeDate: null,
          canSubscribe: false,
          canManage: true,
          leavesAt: null,
        },
      ],
    }
    api.failNext('GET /api/me/block-preview', { status: 409, body: { refusal: 'removal_pending' } })

    rendered = await renderApp('settings')
    const button = [...rendered.container.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === addBlockText,
    )
    expect(button).toBeDefined()
    await click(button!)
    await settle()

    const alertText = rendered.container.querySelector('[role="alert"]')?.textContent ?? null
    expect(alertText).not.toBeNull()
    expect(alertText).not.toContain('removal_pending')
  })
})
