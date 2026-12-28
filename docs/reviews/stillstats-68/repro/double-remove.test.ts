// @vitest-environment happy-dom
// Limits: the fake holds two removal quotes and refuses the first while the second is open.
import { act } from 'react'
import { expect, test, vi } from 'vitest'
import { alertOf, buttonNamed, click, entitlementsOf, render, setAppHooks } from '@/app-test-kit.ts'
import { confirmRemovalText } from '@/block-removal.ts'
import { fakeChannel, installFakeApi, settle } from '@/fake-api.ts'
import { removeBlockText } from '@/subscribe.ts'

vi.mock('@/analytics.ts', () => ({ track: vi.fn() }))
setAppHooks()

test('a later removal chooser clears the refusal of an earlier removal preview', async () => {
  const api = installFakeApi()
  api.entitlements = entitlementsOf(
    { blocks: 2, slotsInUse: 1, canManage: true, canAddBlock: true, canRemoveBlock: true },
    { channelId: fakeChannel.id, tier: 'paid' },
  )
  const { container } = await render('settings')
  const first = api.hold('GET /api/me/block-removal')
  const second = api.hold('GET /api/me/block-removal')
  await click(buttonNamed(container, removeBlockText))
  await click(buttonNamed(container, removeBlockText))
  await settle()
  await act(async () => first.fail({ status: 409, body: { refusal: 'removal_pending' } }))
  await settle()
  expect(alertOf(container)).not.toBeNull()

  await act(async () => second.release())
  await settle()

  expect(buttonNamed(container, confirmRemovalText)).toBeTruthy()
  expect(alertOf(container)).toBeNull()
})
