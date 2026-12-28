import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { accountRowLabelOf, versionLineOf } from './account-menu.ts'
import { settingsName } from './settings-name.ts'

describe("the sidebar's account row's name (creator-analytics#590)", () => {
  test('is Settings, then the email it shows', () => {
    expect(accountRowLabelOf('nick@example.com')).toBe(`${settingsName}, nick@example.com`)
  })
})

describe("the account menu's version line", () => {
  const production: ClientSettingsAnswer = {
    environment: 'production',
    version: '2026.11.9',
    commit: 'abc1234',
    releasePath: '/releases/2026.11.9',
    openPanelClientId: null,
    flags: {},
  }

  test('on production, shows the version alone, linked to its release page', () => {
    expect(versionLineOf(production)).toEqual({
      text: 'Version 2026.11.9',
      href: '/releases/2026.11.9',
    })
  })
})
