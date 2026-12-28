import type { ChannelEntitlement, EntitlementsAnswer } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import {
  canReturnToProOf,
  canUpgradeOf,
  channelPaidOf,
  historyReadableOf,
  upgradeOfferedFor,
} from './can-upgrade.ts'

/** A free channel the user owns, not picked for a slot, with no purge date. */
const ownedFree: ChannelEntitlement = {
  channelId: 'c-1',
  tier: 'free',
  owner: true,
  picked: false,
  purgeDate: null,
  canSubscribe: true,
  canManage: false,
  leavesAt: null,
}

/** The user may subscribe: Pro offered, a channel of their own, and no live subscription. */
const free: EntitlementsAnswer = {
  paidTierOffered: true,
  canSubscribe: true,
  canManage: false,
  canAddBlock: false,
  canRemoveBlock: false,
  removal: null,
  cancelsAt: null,
  blocks: 0,
  grants: [],
  slotsInUse: 0,
  channels: [ownedFree],
}

/** The user's live subscription of one block, its slot taken by the paid channel. */
const subscribed: EntitlementsAnswer = {
  paidTierOffered: true,
  canSubscribe: false,
  canManage: true,
  canAddBlock: true,
  canRemoveBlock: false,
  removal: null,
  cancelsAt: null,
  blocks: 1,
  grants: [],
  slotsInUse: 1,
  channels: [{ ...ownedFree, tier: 'paid', picked: true, canSubscribe: false, canManage: true }],
}

describe('whether the user may subscribe the channel on view', () => {
  test('not before the entitlements answer lands', () => {
    expect(canUpgradeOf(null, 'c-1')).toBe(false)
  })

  test('not with Pro not offered, so nobody sees a tier they cannot buy', () => {
    expect(canUpgradeOf({ ...free, paidTierOffered: false }, 'c-1')).toBe(false)
  })

  test('not for a paid channel', () => {
    expect(canUpgradeOf(subscribed, 'c-1')).toBe(false)
  })

  test('not for a channel the answer does not name, or with no channel on view', () => {
    expect(canUpgradeOf(free, 'c-2')).toBe(false)
    expect(canUpgradeOf(free, null)).toBe(false)
  })

  test('the owner of a free channel may, and another member may not', () => {
    const member: EntitlementsAnswer = {
      ...free,
      channels: [{ ...ownedFree, owner: false, canSubscribe: false }],
    }

    expect(canUpgradeOf(free, 'c-1')).toBe(true)
    expect(canUpgradeOf(member, 'c-1')).toBe(false)
  })
})

describe('whether Settings puts the channel on view back on Pro (stillstats#834)', () => {
  /** The user's live subscription, the channel out of its block. */
  const unpicked: EntitlementsAnswer = {
    ...subscribed,
    slotsInUse: 0,
    channels: [{ ...ownedFree, canSubscribe: false }],
  }

  test.each([
    ['an owner who may subscribe', free, 'c-1', true],
    ['an owner whose subscription is live', unpicked, 'c-1', true],
    [
      'another member',
      { ...unpicked, channels: [{ ...ownedFree, owner: false, canSubscribe: false }] },
      'c-1',
      false,
    ],
    ['a channel on Pro', subscribed, 'c-1', false],
    ['Pro not offered', { ...unpicked, paidTierOffered: false }, 'c-1', false],
    ['a channel the answer does not name', unpicked, 'c-2', false],
    ['a page with no entitlements yet', null, 'c-1', false],
  ])('%s', (_case, entitlements, channelId, returns) => {
    expect(canReturnToProOf(entitlements, channelId)).toBe(returns)
  })
})

describe('whether the channel on view is offered a purchase', () => {
  const granted = (slotsInUse: number): EntitlementsAnswer => ({
    ...free,
    grants: [{ blocks: 1, endsAt: null }],
    slotsInUse,
  })

  test('not while a granted slot is free, which takes the channel for nothing (stillstats#72)', () => {
    expect(upgradeOfferedFor(granted(3), 'c-1')).toBe(false)
    expect(canUpgradeOf(granted(3), 'c-1')).toBe(true)
  })

  test('with every granted slot in use, or no grant, as the user may subscribe', () => {
    expect(upgradeOfferedFor(granted(4), 'c-1')).toBe(true)
    expect(upgradeOfferedFor(free, 'c-1')).toBe(true)
    expect(upgradeOfferedFor(subscribed, 'c-1')).toBe(false)
    expect(upgradeOfferedFor(null, 'c-1')).toBe(false)
  })
})

describe('whether the channel on view is paid', () => {
  test('only for a channel the answer names as paid', () => {
    expect(channelPaidOf(subscribed, 'c-1')).toBe(true)
    expect(channelPaidOf(free, 'c-1')).toBe(false)
  })

  test('not before the entitlements answer lands, for a channel it does not name, or with no channel on view', () => {
    expect(channelPaidOf(null, 'c-1')).toBe(false)
    expect(channelPaidOf(subscribed, 'c-2')).toBe(false)
    expect(channelPaidOf(subscribed, null)).toBe(false)
  })
})

describe("whether the channel's stored history may be read (stillstats#364)", () => {
  /** The user's entitlements with their one channel's own fields changed. */
  const withChannel = (changes: Partial<ChannelEntitlement>): EntitlementsAnswer => ({
    ...free,
    channels: [{ ...ownedFree, ...changes }],
  })

  test.each([
    ['a paid channel', withChannel({ tier: 'paid' }), 'c-1', true],
    ['an ended channel before its purge', withChannel({ purgeDate: '2027-01-20' }), 'c-1', true],
    ['a free channel', withChannel({}), 'c-1', false],
    ['a channel the answer does not name', withChannel({ tier: 'paid' }), 'c-2', false],
    ['a page with no entitlements yet', null, 'c-1', null],
    ['a page with no channel yet', withChannel({ tier: 'paid' }), null, null],
  ])('%s', (_case, entitlements, channelId, readable) => {
    expect(historyReadableOf(entitlements, channelId)).toBe(readable)
  })
})
