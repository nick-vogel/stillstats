// @vitest-environment happy-dom
// Limits: Settings in happy-dom with the app's fake API. The browser walk checks layout.
// The fake controls reply ordering and cannot show live payment events.
import { expect, test, vi } from 'vitest'
import {
  alertOf,
  buttonNamed,
  buttonsNamed,
  click,
  entitlementsOf,
  render,
  setAppHooks,
} from '../../../../apps/web/src/app-test-kit.ts'
import { confirmRemovalText } from '../../../../apps/web/src/block-removal.ts'
import {
  fakeChannel,
  fakePeriodEnd,
  installFakeApi,
  settle,
} from '../../../../apps/web/src/fake-api.ts'
import { pickChannelText, unpickChannelText } from '../../../../apps/web/src/pro-section.ts'
import { addBlockText, keepBlockText, removeBlockText } from '../../../../apps/web/src/subscribe.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))
setAppHooks()

const refresh = 'GET /api/me/entitlements'
async function settings(grants: { blocks: number; endsAt: null }[] = []) {
  const api = installFakeApi()
  api.channels = [fakeChannel]
  api.entitlements = entitlementsOf(
    { blocks: 2, slotsInUse: 1, grants, canManage: true, canAddBlock: true, canRemoveBlock: true },
    { channelId: fakeChannel.id, tier: 'paid', canManage: true },
  )
  const { container } = await render('settings')
  const press = async (name: string) => {
    await click(buttonNamed(container, name))
    await settle()
  }
  return { api, container, press }
}

test('a late refresh after a refused preview cannot undo a newer unpick on screen', async () => {
  const { api, container, press } = await settings()
  api.entitlements = {
    ...api.entitlements,
    canAddBlock: false,
    canRemoveBlock: false,
    removal: { blocks: 1, endsAt: fakePeriodEnd },
  }
  const beforeUnpick = api.hold(refresh, { answerAt: 'request' })
  await press(addBlockText)
  await press(unpickChannelText)
  expect(buttonsNamed(container, pickChannelText)).toHaveLength(1)
  beforeUnpick.release()
  await settle()
  expect(api.entitlements.slotsInUse).toBe(0)
  expect(api.entitlements.channels[0]?.tier).toBe('free')
  expect(buttonsNamed(container, keepBlockText)).toHaveLength(1)
  expect(buttonsNamed(container, pickChannelText)).toHaveLength(1)
})

test.each(['preview', 'confirm'])(
  'a failed refresh of the last paid block cannot tell a Pro grant holder cancellation stops Pro at %s',
  async (step) => {
    const { api, container, press } = await settings([{ blocks: 1, endsAt: null }])
    if (step === 'confirm') await press(removeBlockText)
    api.entitlements = { ...api.entitlements, blocks: 1, canRemoveBlock: false }
    api.failNext(refresh)
    await press(step === 'preview' ? removeBlockText : confirmRemovalText)
    expect(api.entitlements.grants).toHaveLength(1)
    expect(alertOf(container)).toBeTruthy()
    expect(alertOf(container)).not.toMatch(/to stop Pro,/i)
  },
)

test('an unrecorded schedule with a failed refresh cannot be fixed with Keep', async () => {
  const { api, container, press } = await settings()
  api.failNext('GET /api/me/block-preview', { status: 409, body: { refusal: 'removal_pending' } })
  api.failNext(refresh)
  await press(addBlockText)
  expect(buttonsNamed(container, keepBlockText)).toHaveLength(0)
  expect(alertOf(container)).toBeTruthy()
  expect(alertOf(container)).not.toMatch(/keep it first/i)
})

test('a removal already kept before the refresh needs no support request', async () => {
  const { api, container, press } = await settings()
  const original = api.entitlements
  api.entitlements = {
    ...original,
    canAddBlock: false,
    canRemoveBlock: false,
    removal: { blocks: 1, endsAt: fakePeriodEnd },
  }
  const refused = api.hold('GET /api/me/block-preview', { answerAt: 'request' })
  await press(addBlockText)
  const kept = await fetch('/api/me/block-removal', { method: 'DELETE' })
  expect(kept.status).toBe(200)
  expect(api.entitlements.removal).toBeNull()
  refused.release()
  await settle()
  const message = alertOf(container)
  const retry = await fetch('/api/me/block-preview')
  expect(retry.status).toBe(200)
  expect((await retry.json()).blocks).toBe(3)
  expect(message).toBeTruthy()
  expect(message).not.toMatch(/still open at Stripe/i)
})

test('a failed refresh cannot turn an unpaid subscription into an invitation to resubscribe', async () => {
  const { api, container, press } = await settings()
  api.entitlements = entitlementsOf(
    { canManage: true },
    { channelId: fakeChannel.id, tier: 'free' },
  )
  api.failNext(refresh)
  await press(addBlockText)
  expect(api.entitlements.canSubscribe).toBe(false)
  expect(alertOf(container)).toBeTruthy()
  expect(alertOf(container)).not.toMatch(/subscription has ended|subscribe again/i)
})
