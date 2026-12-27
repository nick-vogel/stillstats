// Limits: these tests cover the events' payloads, as values. No test here renders the screen, so
// none shows that the event goes once each time the Settings screen opens (not again under
// StrictMode, nor after a consent screen's Cancel), the focus on the heading, or the layout at 375
// pixels wide. None shows the reset's confirmation, that a cancel sends nothing, or that the reset
// sends its event only after the preferences are cleared. `app-*.test.ts` renders App and shows the
// toast a reset and a currency change raise, but no test shows the one a disconnect raises. Nick
// checks those at /app/settings in a real browser.
import type {
  BlockRemovalPreviewAnswer,
  ChannelEntitlement,
  EntitlementsAnswer,
} from '@creator-analytics/api-types'
import { describe, expect, onTestFinished, test, vi } from 'vitest'
import {
  cancelRemovalText,
  confirmRemovalText,
  losesProTextOf,
  pendingRemovalTextOf,
  portalWaitsText,
  removalLineOf,
} from './block-removal.ts'
import { preferencesResetEvent } from './preferences.ts'
import {
  addBlockQuestionOf,
  grantedBlocksTextOf,
  proPurgeTextOf,
  proSlotsTextOf,
} from './pro-section.ts'
import {
  channelsLoadingTextOf,
  consentGivenTextOf,
  currencyChangedEvent,
  currencyOptionsOf,
  proChannelSelectedEvent,
  rpmSourcesToggledEvent,
  settingsOpenedEvent,
} from './settings.ts'
import {
  addBlockText,
  blockAddDeclinedEvent,
  blockAddedEvent,
  blockAddedTextOf,
  blockAddNeedsAuthenticationEvent,
  blockKeptText,
  blockRemovedEvent,
  blockRemovedTextOf,
  blocksChangedText,
  defaultLeavingOf,
  keepBlockText,
  lastBlockText,
  paymentDeclinedText,
  previewExpiredText,
  proSectionOf,
  removalRefusalTexts,
  removeBlockText,
  totalBlocksOf,
} from './subscribe.ts'

describe('the event the Settings screen sends', () => {
  test('is settings_opened, with no other value', () => {
    expect(settingsOpenedEvent).toStrictEqual({ name: 'settings_opened' })
  })
})

describe('the event a reset of the preferences sends', () => {
  test('is preferences_reset, with no other value', () => {
    expect(preferencesResetEvent).toStrictEqual({ name: 'preferences_reset' })
  })
})

describe('the currency on the Settings screen', () => {
  test("offers each of the 90 currencies Google's Analytics API documents once", () => {
    const codes = currencyOptionsOf('en').map(({ value }) => value)

    expect(codes).toHaveLength(90)
    expect(new Set(codes).size).toBe(90)
  })

  test("names each currency in the locale's language, with its code", () => {
    const labels = new Map(currencyOptionsOf('en').map(({ value, label }) => [value, label]))

    expect(labels.get('USD')).toBe('US Dollar (USD)')
    expect(labels.get('EUR')).toBe('Euro (EUR)')
  })

  test("names each currency in another locale's language", () => {
    const labels = new Map(currencyOptionsOf('de').map(({ value, label }) => [value, label]))

    expect(labels.get('USD')).toBe('US-Dollar (USD)')
  })

  test("writes an em-dash in a browser's currency name as an en dash, as the other names write their years", () => {
    const labels = new Map(currencyOptionsOf('en-US').map(({ value, label }) => [value, label]))

    expect(labels.get('SLL')).toBe('Sierra Leonean Leone (1964\u20132022) (SLL)')
    expect(labels.get('VEF')).toBe('Venezuelan Bolívar (2008\u20132018) (VEF)')
    expect([...labels.values()].filter((label) => label.includes('\u2014'))).toEqual([])
  })

  test('lists the currencies by name, as the locale sorts them', () => {
    const labels = currencyOptionsOf('en').map(({ label }) => label)

    expect(labels.indexOf('Euro (EUR)')).toBeLessThan(labels.indexOf('Japanese Yen (JPY)'))
    expect(labels.indexOf('Japanese Yen (JPY)')).toBeLessThan(labels.indexOf('US Dollar (USD)'))
    expect(labels).toEqual(labels.toSorted(new Intl.Collator('en').compare))
  })
})

describe('the event a change of currency sends', () => {
  test('is currency_changed, with the code and no other value', () => {
    expect(currencyChangedEvent('EUR')).toStrictEqual({ name: 'currency_changed', currency: 'EUR' })
  })
})

describe('the event a change of the RPM switch sends (creator-analytics#357)', () => {
  test('is rpm_sources_toggled, with on and no other value, when the switch turns on', () => {
    expect(rpmSourcesToggledEvent(true)).toStrictEqual({ name: 'rpm_sources_toggled', state: 'on' })
  })

  test('is rpm_sources_toggled, with off and no other value, when the switch turns off', () => {
    expect(rpmSourcesToggledEvent(false)).toStrictEqual({
      name: 'rpm_sources_toggled',
      state: 'off',
    })
  })
})

describe("a channel's revenue consent on the Settings screen", () => {
  // Noon on 2026-10-10 in the test machine's own time zone, which the date is written in. No one
  // instant is the same calendar day from UTC-12 to UTC+14.
  test('says the date it was given on, without the time', () => {
    const localNoon = new Date(2026, 9, 10, 12).toISOString()
    expect(consentGivenTextOf(localNoon, 'en-US')).toBe(
      'Revenue consent given on October 10, 2026.',
    )
  })
})

describe("the Settings screen's loading status", () => {
  test('says "Loading your channels" while the channels are read', () => {
    expect(channelsLoadingTextOf(true)).toBe('Loading your channels')
  })

  test('says nothing once they are read', () => {
    expect(channelsLoadingTextOf(false)).toBeNull()
  })
})

describe("the Pro section's slots on the Settings screen (stillstats#20)", () => {
  test('says the slots in use of the 4 each block holds', () => {
    expect(proSlotsTextOf(1, 1)).toBe('1 of 4 slots in use')
    expect(proSlotsTextOf(5, 2)).toBe('5 of 8 slots in use')
  })

  test('says none are in use before a channel is picked', () => {
    expect(proSlotsTextOf(0, 1)).toBe('0 of 4 slots in use')
  })
})

describe('the event a pick of a Pro channel sends (stillstats#21)', () => {
  test('is pro_channel_selected with the block count, and no channel or figure', () => {
    expect(proChannelSelectedEvent(2)).toEqual({ name: 'pro_channel_selected', blocks: 2 })
  })
})

describe("each owned channel's pick control in the Pro section (stillstats#21)", () => {
  function answerOf(
    user: Partial<Omit<EntitlementsAnswer, 'channels'>>,
    ...channels: (Pick<ChannelEntitlement, 'channelId' | 'tier'> & Partial<ChannelEntitlement>)[]
  ): EntitlementsAnswer {
    return {
      paidTierOffered: true,
      canSubscribe: false,
      canManage: true,
      canAddBlock: true,
      canRemoveBlock: false,
      removal: null,
      blocks: 1,
      grants: [],
      slotsInUse: 1,
      ...user,
      channels: channels.map((channel) => ({
        owner: true,
        picked: channel.tier === 'paid',
        purgeDate: null,
        canSubscribe: false,
        canManage: false,
        leavesAt: null,
        ...channel,
      })),
    }
  }

  test("gives a picked channel unpick and an unpicked one pick, and a member's channel none", () => {
    const section = proSectionOf(
      answerOf(
        {},
        { channelId: 'c-1', tier: 'paid' },
        { channelId: 'c-2', tier: 'free' },
        { channelId: 'c-3', tier: 'free', owner: false },
      ),
    )

    expect(section?.channels.get('c-1')).toMatchObject({ control: 'unpick', slotsFull: false })
    expect(section?.channels.get('c-2')).toMatchObject({ control: 'pick', slotsFull: false })
    expect(section?.channels.get('c-3')).toBeUndefined()
  })

  test('gives no control to a user without a block', () => {
    const section = proSectionOf(
      answerOf(
        { canSubscribe: true, canManage: false, blocks: 0, slotsInUse: 0 },
        { channelId: 'c-1', tier: 'free', canSubscribe: true },
      ),
    )

    expect(section?.channels.get('c-1')).toMatchObject({ control: null, slotsFull: false })
  })

  test('says an unpicked channel stays free only while every slot is in use', () => {
    const full = Array.from({ length: 4 }, (_, n) => ({
      channelId: `c-${n + 1}`,
      tier: 'paid' as const,
    }))
    const fullSection = proSectionOf(
      answerOf({ slotsInUse: 4 }, ...full, { channelId: 'c-5', tier: 'free' }),
    )
    const freeSlotSection = proSectionOf(
      answerOf({ slotsInUse: 3 }, ...full.slice(1), { channelId: 'c-5', tier: 'free' }),
    )

    expect(fullSection?.channels.get('c-5')).toMatchObject({ control: 'pick', slotsFull: true })
    expect(fullSection?.channels.get('c-1')).toMatchObject({ slotsFull: false })
    expect(freeSlotSection?.channels.get('c-5')).toMatchObject({ slotsFull: false })
  })

  test('gives a Free channel pick, and says it stays free while every slot is in use, even with a pick of it kept', () => {
    const full = Array.from({ length: 4 }, (_, n) => ({
      channelId: `c-${n + 1}`,
      tier: 'paid' as const,
    }))
    const section = proSectionOf(
      answerOf({ slotsInUse: 4 }, ...full, { channelId: 'c-5', tier: 'free', picked: true }),
    )

    expect(section?.channels.get('c-5')).toMatchObject({ control: 'pick', slotsFull: true })
  })

  test("carries a channel's purge date", () => {
    const purgeDate = '2026-12-26T12:00:00.000Z'
    const section = proSectionOf(answerOf({}, { channelId: 'c-1', tier: 'free', purgeDate }))

    expect(section?.channels.get('c-1')).toMatchObject({ tier: 'free', purgeDate })
  })
})

describe('the purge date line under a channel taken out of Pro (stillstats#21)', () => {
  test('names the day its history is deleted on, in the locale', () => {
    expect(proPurgeTextOf('2026-12-26T12:00:00.000Z', 'en-GB')).toBe(
      'Its stored history is deleted on 26 December 2026 unless you pick it for Pro again.',
    )
    expect(proPurgeTextOf('2026-12-26T12:00:00.000Z', 'en-US')).toBe(
      'Its stored history is deleted on December 26, 2026 unless you pick it for Pro again.',
    )
  })
})

describe('the Pro section carries whether the user may add a block (stillstats#22)', () => {
  test.for([true, false])('canAddBlock %s from the answer', (canAddBlock) => {
    const section = proSectionOf({
      paidTierOffered: true,
      canSubscribe: false,
      canManage: true,
      canAddBlock,
      canRemoveBlock: false,
      removal: null,
      blocks: 1,
      grants: [],
      slotsInUse: 1,
      channels: [],
    })

    expect(section?.canAddBlock).toBe(canAddBlock)
  })
})

describe('the strings of an add of a block (stillstats#22)', () => {
  const preview = {
    blocks: 2,
    plan: 'monthly',
    price: { amount: 700, currency: 'usd' },
    prorated: { amount: 350, currency: 'usd' },
    prorationDate: Date.UTC(2026, 11, 2, 12) / 1000,
    periodEnd: new Date(2026, 11, 17, 12).toISOString(),
  } as const

  // The charge is the preview's (stillstats#17), and Stripe adds tax on top as the merchant of
  // record, which a price shown before a charge has to say.
  test("the question names the preview's prorated amount as the charge now, plus any tax, the block's price and period, and the paid period's end", () => {
    const question = addBlockQuestionOf(
      { ...preview, prorated: { amount: 1234, currency: 'usd' } },
      'en-US',
    )

    expect({
      charge: question.includes('$12.34 now'),
      tax: question.includes('plus any tax'),
      price: question.includes('$7 a month'),
      end: question.includes('December 17, 2026'),
      annual: addBlockQuestionOf({ ...preview, plan: 'annual' }, 'en-US').includes(' a year?'),
    }).toEqual({ charge: true, tax: true, price: true, end: true, annual: true })
  })

  // The paid period's end is a moment Stripe names. In Los Angeles this one is still December 17,
  // at 7 p.m., and in UTC already December 18.
  test("the question and a removal's texts name the reader's own day the period ends on (stillstats#43)", () => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
    onTestFinished(() => {
      vi.unstubAllEnvs()
    })
    const periodEnd = '2026-12-18T03:00:00.000Z'

    const texts = [
      addBlockQuestionOf({ ...preview, periodEnd }, 'en-US'),
      removalLineOf({ blocks: 1, leave: 1, periodEnd } as BlockRemovalPreviewAnswer, 2, 'en-US'),
      losesProTextOf(periodEnd, 'en-US'),
      blockRemovedTextOf(periodEnd, 'en-US'),
      pendingRemovalTextOf({ blocks: 1, endsAt: periodEnd }, 2, 'en-US'),
    ]

    expect(texts.map((text) => /December \d+/.exec(text)?.[0])).toEqual(
      Array(5).fill('December 17'),
    )
  })

  test('the toast names the slots the blocks now hold', () => {
    expect(blockAddedTextOf(2)).toContain(' 8 Pro slots')
  })

  test('the event is block_added with the block count, and no channel, user or amount', () => {
    expect(blockAddedEvent(3)).toEqual({ name: 'block_added', blocks: 3 })
  })

  test('a declined add sends block_add_declined with the block count it tried to reach, and no channel, user or amount', () => {
    expect(blockAddDeclinedEvent(3)).toEqual({ name: 'block_add_declined', blocks: 3 })
  })

  test('an add the bank asks to authenticate sends block_add_needs_authentication with the block count it tried to reach, and no channel, user or amount', () => {
    expect(blockAddNeedsAuthenticationEvent(3)).toEqual({
      name: 'block_add_needs_authentication',
      blocks: 3,
    })
  })

  test('no string of it carries an em-dash', () => {
    const strings = [
      addBlockText,
      addBlockQuestionOf(preview, 'en-US'),
      blockAddedTextOf(2),
      blocksChangedText,
      previewExpiredText,
      paymentDeclinedText,
    ]
    expect(strings.filter((text) => text.includes('\u2014'))).toEqual([])
  })
})

describe('a Pro grant in the Pro section (stillstats#24)', () => {
  /** A user with no subscription who holds the grants given, each channel their own. */
  function grantedAnswerOf(
    grants: EntitlementsAnswer['grants'],
    slotsInUse: number,
    ...channels: Pick<ChannelEntitlement, 'channelId' | 'tier'>[]
  ): EntitlementsAnswer {
    return {
      paidTierOffered: true,
      canSubscribe: true,
      canManage: false,
      canAddBlock: false,
      canRemoveBlock: false,
      removal: null,
      blocks: 0,
      grants,
      slotsInUse,
      channels: channels.map((channel) => ({
        owner: true,
        picked: channel.tier === 'paid',
        purgeDate: null,
        canSubscribe: channel.tier === 'free',
        canManage: false,
        leavesAt: null,
        ...channel,
      })),
    }
  }

  test('the blocks the user holds are the paid ones and every granted one', () => {
    expect(totalBlocksOf({ blocks: 0, grants: [] })).toBe(0)
    expect(totalBlocksOf({ blocks: 1, grants: [] })).toBe(1)
    expect(
      totalBlocksOf({
        blocks: 1,
        grants: [
          { blocks: 2, endsAt: null },
          { blocks: 1, endsAt: '2026-12-01T00:00:00.000Z' },
        ],
      }),
    ).toBe(4)
  })

  test('a grant alone gives each owned channel its control, and the slots of the grant', () => {
    const grants = [{ blocks: 1, endsAt: '2026-12-01T00:00:00.000Z' }]
    const section = proSectionOf(
      grantedAnswerOf(
        grants,
        1,
        { channelId: 'c-1', tier: 'paid' },
        { channelId: 'c-2', tier: 'free' },
      ),
    )

    expect(section?.grants).toEqual(grants)
    expect(section?.channels.get('c-1')).toMatchObject({ control: 'unpick', slotsFull: false })
    expect(section?.channels.get('c-2')).toMatchObject({ control: 'pick', slotsFull: false })
    expect(proSlotsTextOf(1, totalBlocksOf({ blocks: 0, grants }))).toBe('1 of 4 slots in use')
  })

  test("a grant's slots are full at 4 for each of its blocks", () => {
    const full = Array.from({ length: 4 }, (_, n) => ({
      channelId: `c-${n + 1}`,
      tier: 'paid' as const,
    }))
    const section = proSectionOf(
      grantedAnswerOf([{ blocks: 1, endsAt: null }], 4, ...full, {
        channelId: 'c-5',
        tier: 'free',
      }),
    )

    expect(section?.channels.get('c-5')).toMatchObject({ control: 'pick', slotsFull: true })
  })

  test('a granted block beside a paid one adds its 4 slots', () => {
    const full = Array.from({ length: 4 }, (_, n) => ({
      channelId: `c-${n + 1}`,
      tier: 'paid' as const,
    }))
    const section = proSectionOf({
      ...grantedAnswerOf([{ blocks: 1, endsAt: null }], 4, ...full, {
        channelId: 'c-5',
        tier: 'free',
      }),
      canSubscribe: false,
      canManage: true,
      blocks: 1,
    })

    expect(section?.channels.get('c-5')).toMatchObject({ control: 'pick', slotsFull: false })
  })

  test('the granted line names the blocks, and the day the grant ends on, in the locale', () => {
    expect(grantedBlocksTextOf(1, '2026-12-01T00:00:00.000Z', 'en-GB')).toBe(
      '1 block granted, ends on 1 December 2026',
    )
    expect(grantedBlocksTextOf(1, '2026-12-01T00:00:00.000Z', 'en-US')).toBe(
      '1 block granted, ends on December 1, 2026',
    )
  })

  test('the granted line of a grant with no end names only the blocks', () => {
    expect(grantedBlocksTextOf(2, null)).toBe('2 blocks granted')
  })

  test('no string of it carries an em-dash', () => {
    const strings = [
      grantedBlocksTextOf(1, '2026-12-01T00:00:00.000Z'),
      grantedBlocksTextOf(3, null),
    ]
    expect(strings.filter((text) => text.includes('\u2014'))).toEqual([])
  })
})

describe('a block removal in the Pro section (stillstats#23)', () => {
  const answer: EntitlementsAnswer = {
    paidTierOffered: true,
    canSubscribe: false,
    canManage: true,
    canAddBlock: false,
    canRemoveBlock: false,
    removal: { blocks: 1, endsAt: '2026-12-17T12:00:00.000Z' },
    blocks: 2,
    grants: [],
    slotsInUse: 2,
    channels: [
      {
        channelId: 'c-1',
        tier: 'paid',
        owner: true,
        picked: true,
        purgeDate: null,
        canSubscribe: false,
        canManage: true,
        leavesAt: '2026-12-17T12:00:00.000Z',
      },
    ],
  }

  test("the section carries the pending removal, whether a block may be removed, and each channel's day it loses Pro", () => {
    const section = proSectionOf(answer)

    expect(section).toMatchObject({
      canRemoveBlock: false,
      removal: { blocks: 1, endsAt: '2026-12-17T12:00:00.000Z' },
      lastBlock: false,
    })
    expect(section?.channels.get('c-1')?.leavesAt).toBe('2026-12-17T12:00:00.000Z')
    expect(proSectionOf({ ...answer, canRemoveBlock: true, removal: null })?.canRemoveBlock).toBe(
      true,
    )
  })

  test('the last block is the one block of a live subscription', () => {
    expect(proSectionOf({ ...answer, blocks: 1, removal: null })?.lastBlock).toBe(true)
    expect(proSectionOf({ ...answer, blocks: 1, canManage: false })?.lastBlock).toBe(false)
  })

  const preview = {
    blocks: 1,
    periodEnd: new Date(2026, 11, 17, 12).toISOString(),
    leave: 2,
    channels: ['c-6', 'c-5', 'c-4', 'c-3', 'c-2', 'c-1'],
  }

  test('the default choice is the first `leave` channels of the preview, the newest picks', () => {
    expect(defaultLeavingOf(preview)).toEqual(['c-6', 'c-5'])
    expect(defaultLeavingOf({ ...preview, leave: 0 })).toEqual([])
  })

  test("the chooser's line names the slots left, paid and granted, their day, and how many channels to choose", () => {
    expect(removalLineOf(preview, 2, 'en-US')).toBe(
      'Your Pro slots drop to 4 on December 17, 2026. Choose the 2 channels that lose Pro then.',
    )
    expect(removalLineOf({ ...preview, leave: 1 }, 3, 'en-US')).toBe(
      'Your Pro slots drop to 8 on December 17, 2026. Choose the channel that loses Pro then.',
    )
    expect(removalLineOf({ ...preview, leave: 0 }, 2, 'en-US')).toBe(
      'Your Pro slots drop to 4 on December 17, 2026.',
    )
  })

  test('the pending line names the day the block ends and the slots then', () => {
    expect(pendingRemovalTextOf({ blocks: 1, endsAt: preview.periodEnd }, 2, 'en-US')).toBe(
      '1 block ends on December 17, 2026. You then have 4 Pro slots.',
    )
    expect(pendingRemovalTextOf({ blocks: 1, endsAt: null }, 3)).toBe(
      '1 block ends at the end of this period. You then have 8 Pro slots.',
    )
  })

  test('the event is block_removed with the blocks after it, and no channel, user or amount', () => {
    expect(blockRemovedEvent(1)).toEqual({ name: 'block_removed', blocks: 1 })
  })

  test('no string of it carries an em-dash', () => {
    const strings = [
      removeBlockText,
      removalLineOf(preview, 2, 'en-US'),
      losesProTextOf(preview.periodEnd, 'en-US'),
      confirmRemovalText,
      cancelRemovalText,
      blockRemovedTextOf(preview.periodEnd, 'en-US'),
      pendingRemovalTextOf({ blocks: 1, endsAt: preview.periodEnd }, 2, 'en-US'),
      keepBlockText,
      blockKeptText,
      portalWaitsText,
      lastBlockText,
      ...Object.values(removalRefusalTexts),
    ]
    expect(strings.filter((text) => text.includes('\u2014'))).toEqual([])
  })
})
