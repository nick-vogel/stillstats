// @vitest-environment happy-dom
// Limits: the fake controls response order and account changes. The live check needs two Settings
// tabs and a delayed entitlements response. This checks the rendered controls and alerts only.
import { act } from 'react'
import { expect, test, vi } from 'vitest'
import {
  alertOf,
  buttonNamed,
  buttonsNamed,
  click,
  entitlementsOf,
  render,
  setAppHooks,
  toastText,
} from '@/app-test-kit.ts'
import { keepBeforeAddText, lastBlockText, subscriptionEndedText } from '@/block-refusals.ts'
import { fakeChannel, fakePeriodEnd, installFakeApi, settle } from '@/fake-api.ts'
import { pickChannelText, unpickChannelText } from '@/pro-section.ts'
import {
  addBlockText,
  blockKeptText,
  keepBlockText,
  manageSubscriptionText,
  removeBlockText,
} from '@/subscribe.ts'

vi.mock('@/analytics.ts', () => ({ track: vi.fn() }))
setAppHooks()

async function owner() {
  const api = installFakeApi()
  api.entitlements = entitlementsOf(
    {
      canManage: true,
      canAddBlock: true,
      canRemoveBlock: true,
      blocks: 2,
      slotsInUse: 1,
      grants: [{ blocks: 1, endsAt: null }],
    },
    { channelId: fakeChannel.id, tier: 'paid' },
  )
  const { container } = await render('settings')
  const press = async (name: string) => {
    await click(buttonNamed(container, name))
    await settle()
  }
  return { api, container, press }
}

test('a late refusal read cannot hide a subsequent paid add', async () => {
  const { api, container, press } = await owner()
  api.entitlements = { ...api.entitlements, blocks: 1, canRemoveBlock: false }
  const first = api.hold('GET /api/me/entitlements', { answerAt: 'request' })
  await press(removeBlockText)
  await press(addBlockText)
  expect(api.entitlements.blocks).toBe(2)
  expect(container.textContent?.match(/1 of \d+ slots in use/)?.[0]).toBe('1 of 12 slots in use')
  await act(async () => first.release())
  await settle()
  expect(api.entitlements.blocks).toBe(2)
  expect(container.textContent?.match(/1 of \d+ slots in use/)?.[0]).toBe('1 of 12 slots in use')
  expect(alertOf(container)).toBeNull()
})

test('a late refusal read cannot put an unpicked channel back on screen as Pro', async () => {
  const { api, container, press } = await owner()
  api.entitlements = { ...api.entitlements, blocks: 1, canRemoveBlock: false }
  const first = api.hold('GET /api/me/entitlements', { answerAt: 'request' })
  await press(removeBlockText)
  await press(unpickChannelText)
  expect(buttonsNamed(container, pickChannelText)).toHaveLength(1)
  await act(async () => first.release())
  await settle()
  expect(api.entitlements.slotsInUse).toBe(0)
  expect(buttonsNamed(container, pickChannelText)).toHaveLength(1)
})

test('keeping the block resolves the pending removal alert from an add', async () => {
  const { api, container, press } = await owner()
  api.entitlements = {
    ...api.entitlements,
    canAddBlock: false,
    canRemoveBlock: false,
    removal: { blocks: 1, endsAt: fakePeriodEnd },
  }
  await press(addBlockText)
  expect(alertOf(container)).toBeTruthy()
  await press(keepBlockText)
  expect(toastText()).toBe(blockKeptText)
  expect(buttonsNamed(container, addBlockText)).toHaveLength(1)
  expect(alertOf(container)).toBeNull()
})

test('a failed refresh of a schedule known only to Stripe cannot promise a Keep action', async () => {
  const { api, container, press } = await owner()
  api.failNext('GET /api/me/block-preview', { status: 409, body: { refusal: 'removal_pending' } })
  api.failNext('GET /api/me/entitlements')
  await press(addBlockText)
  expect(buttonsNamed(container, keepBlockText)).toHaveLength(0)
  expect(alertOf(container)).toBeTruthy()
  expect(alertOf(container)).not.toBe(keepBeforeAddText)
})

test('a failed refresh cannot turn a granted account into paid-only cancellation advice', async () => {
  const { api, container, press } = await owner()
  api.entitlements = { ...api.entitlements, blocks: 1, canRemoveBlock: false }
  api.failNext('GET /api/me/entitlements')
  await press(removeBlockText)
  expect(container.textContent).toContain('1 block granted')
  expect(alertOf(container)).toBeTruthy()
  expect(alertOf(container)).not.toBe(lastBlockText)
})

test.each([true, false])(
  'an unpaid subscription gets accurate advice (refresh fails %s)',
  async (fails) => {
    const { api, container, press } = await owner()
    api.entitlements = {
      ...api.entitlements,
      blocks: 0,
      canAddBlock: false,
      canRemoveBlock: false,
    }
    if (fails) api.failNext('GET /api/me/entitlements')
    await press(addBlockText)
    expect(buttonsNamed(container, manageSubscriptionText)).toHaveLength(1)
    expect(alertOf(container)).toBeTruthy()
    expect(alertOf(container)).not.toBe(subscriptionEndedText)
    expect(alertOf(container)).not.toContain('not_subscribed')
  },
)
