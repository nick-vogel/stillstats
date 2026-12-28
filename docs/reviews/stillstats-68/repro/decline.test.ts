// @vitest-environment happy-dom
// Limits: the fake holds a removal quote and a refresh while the app handles a declined add.
import { act } from 'react'
import { expect, test, vi } from 'vitest'
import { alertOf, buttonNamed, click, entitlementsOf, render, setAppHooks } from '@/app-test-kit.ts'
import { paymentDeclinedText } from '@/block-refusals.ts'
import { confirmRemovalText } from '@/block-removal.ts'
import { fakeChannel, installFakeApi, settle } from '@/fake-api.ts'
import { addBlockText, removeBlockText } from '@/subscribe.ts'

vi.mock('@/analytics.ts', () => ({ track: vi.fn() }))
setAppHooks()

test.each(['before', 'after'])(
  'a removal preview arriving %s the refresh preserves a later add decline',
  async (order) => {
    const api = installFakeApi()
    api.entitlements = entitlementsOf(
      { blocks: 2, slotsInUse: 1, canManage: true, canAddBlock: true, canRemoveBlock: true },
      { channelId: fakeChannel.id, tier: 'paid' },
    )
    const { container } = await render('settings')
    vi.stubGlobal('confirm', () => true)
    const preview = api.hold('GET /api/me/block-removal', { answerAt: 'request' })
    await click(buttonNamed(container, removeBlockText))
    await settle()
    const refresh = api.hold('GET /api/me/entitlements')
    api.failNext('POST /api/me/blocks', { status: 402, body: { refusal: 'payment_declined' } })
    const add = buttonNamed(container, addBlockText)
    expect(add.disabled).toBe(false)
    await click(add)
    await settle()
    expect(api.requests.at(-1)?.path).toBe('/api/me/entitlements')
    const finishRefresh = async () => {
      await act(async () => refresh.release())
      await settle()
    }
    if (order === 'after') {
      await finishRefresh()
      expect(alertOf(container)).toBe(paymentDeclinedText)
    }
    await act(async () => preview.release())
    await settle()
    if (order === 'before') await finishRefresh()
    expect(buttonNamed(container, confirmRemovalText)).toBeTruthy()
    expect(alertOf(container)).toBe(paymentDeclinedText)
  },
)
