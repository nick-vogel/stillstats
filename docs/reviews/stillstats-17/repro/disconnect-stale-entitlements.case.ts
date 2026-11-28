// @vitest-environment happy-dom
// Pre-PR review 4 of stillstats#17, finding 1: disconnecting a channel in Settings
// (`apps/web/src/App.tsx:620-635`) re-reads `/api/channels` only, never `/api/me/entitlements`,
// and never closes an open block-removal chooser (`removalPreview`).
// Not a test file where it stands. Copy it into apps/web/src/ as a .test.ts, then run from the
// repo root:
//   cp docs/reviews/stillstats-17/repro/disconnect-stale-entitlements.case.ts apps/web/src/disconnect-stale-entitlements.test.ts
//   pnpm exec vitest run apps/web/src/disconnect-stale-entitlements.test.ts
// Red at HEAD 38a1cddd: `App` makes 0 new `GET /api/me/entitlements` requests after the
// disconnect, and `.block-removal` stays open showing the raw channel ID `c1`. Delete the copy
// afterwards; the remediation writes its own test in apps/web/src/app.test.ts.
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

let rendered: RenderedApp | null = null

beforeEach(() => {
  vi.stubGlobal('confirm', () => true)
})

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
})

async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click())
  await settle()
}

function buttonNamed(container: HTMLElement, name: string): HTMLButtonElement {
  const button = [...container.querySelectorAll('button')].find((each) => each.textContent === name)
  if (!button) throw new Error(`No button named ${name}`)
  return button
}

describe('review stillstats-17 round 4 #1: disconnect in Settings refreshes entitlements and closes the removal chooser', () => {
  test('disconnecting a Pro channel re-reads entitlements and closes an open block-removal chooser', async () => {
    const api = installFakeApi()
    const ids = ['c1', 'c2', 'c3', 'c4', 'c5']
    api.channels = ids.map((id, index) => ({
      id,
      youtubeChannelId: `UC${id}`,
      title: `Channel ${index + 1}`,
      handle: `@ch${index + 1}`,
      revenueConsentedAt: null,
    }))
    api.entitlements = {
      paidTierOffered: true,
      canSubscribe: false,
      canManage: true,
      canAddBlock: true,
      canRemoveBlock: true,
      removal: null,
      blocks: 2,
      grants: [],
      slotsInUse: 5,
      channels: ids.map((channelId) => ({
        channelId,
        tier: 'paid' as const,
        owner: true,
        picked: true,
        purgeDate: null,
        canSubscribe: false,
        canManage: true,
        leavesAt: null,
      })),
    }

    rendered = await renderApp('settings')
    const { container } = rendered
    await click(buttonNamed(container, 'Remove a block'))
    expect(container.querySelector('.block-removal')).not.toBeNull()
    const readsBefore = api.requests.filter(({ path }) => path === '/api/me/entitlements').length

    await click(buttonNamed(container, 'Disconnect'))

    const readsAfter = api.requests.filter(({ path }) => path === '/api/me/entitlements').length
    expect(readsAfter).toBeGreaterThan(readsBefore)
    expect(container.querySelector('.block-removal')).toBeNull()
  })
})
