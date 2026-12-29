// @vitest-environment happy-dom
import type { AdminGrant } from '@creator-analytics/api-types'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { AdminGrants } from '../../../../apps/web/src/AdminGrants.tsx'
import { routeOf } from '../../../../apps/web/src/route.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const roots: Root[] = []

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount())
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function settle(): Promise<void> {
  for (let i = 0; i < 8; i++) {
    await act(async () => {
      await Promise.resolve()
    })
  }
}

describe('AdminGrants 404 follow-up GET race with a concurrent removal', () => {
  test('a slower 404 follow-up read does not restore a grant removed by a newer DELETE', async () => {
    vi.stubGlobal('confirm', () => true)
    const first: AdminGrant = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'first@example.com',
      blocks: 1,
      endsAt: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      paidBlocks: 0,
      grantedBlocks: 1,
    }
    const second: AdminGrant = {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'second@example.com',
      blocks: 1,
      endsAt: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      paidBlocks: 0,
      grantedBlocks: 1,
    }

    let resolveFollowUpGet: ((response: Response) => void) | undefined
    const followUpGet = new Promise<Response>((resolve) => {
      resolveFollowUpGet = resolve
    })

    let getCount = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        const method = init?.method ?? 'GET'
        if (url === '/api/admin/grants' && method === 'GET') {
          getCount += 1
          if (getCount === 1) {
            return new Response(JSON.stringify({ grants: [first, second] }), { status: 200 })
          }
          return followUpGet
        }
        if (url === `/api/admin/grants/${first.id}` && method === 'DELETE') {
          return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })
        }
        if (url === `/api/admin/grants/${second.id}` && method === 'DELETE') {
          return new Response(JSON.stringify({ grants: [] }), { status: 200 })
        }
        return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })
      }),
    )

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    roots.push(root)
    await act(async () => {
      root.render(
        createElement(AdminGrants, { route: routeOf('/app/admin/grants'), navigate: () => {} }),
      )
    })
    await settle()
    expect(container.querySelectorAll('.admin-grants-grant')).toHaveLength(2)

    const buttons = [...container.querySelectorAll('button')].filter(
      (button) => button.textContent === 'Remove',
    )
    const [removeFirst, removeSecond] = buttons
    if (!removeFirst || !removeSecond) throw new Error('Expected two Remove buttons')

    await act(async () => {
      removeFirst.click()
    })
    await settle()
    await act(async () => {
      removeSecond.click()
    })
    await settle()
    expect(container.querySelectorAll('.admin-grants-grant')).toHaveLength(0)

    resolveFollowUpGet?.(new Response(JSON.stringify({ grants: [second] }), { status: 200 }))
    await settle()

    expect(container.querySelectorAll('.admin-grants-grant')).toHaveLength(0)
  })
})
