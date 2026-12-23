// @vitest-environment happy-dom
// Limits: App in happy-dom against the fake API; nothing here observes a real network drop.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'
import { appliedCopyOf } from '../../../../packages/api-types/src/index.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null
afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
})
async function render(address = '') {
  rendered = await renderApp(address)
  return rendered
}
async function click(element: Element) {
  await act(async () => (element as HTMLElement).click())
  await settle()
}
function button(root: ParentNode, name: string): HTMLElement {
  const found = [...root.querySelectorAll<HTMLElement>('button')].find(
    (b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name,
  )
  if (!found) throw new Error(`No button ${name}`)
  return found
}
describe('stillstats#638 adversarial', () => {
  test('A: a reset whose reply is lost and whose read fails warns, and says nothing contradicting it', async () => {
    vi.stubGlobal('confirm', () => true)
    const api = installFakeApi({ layout: appliedCopyOf('revenue_only') })
    const { container } = await render('settings')
    const send = fetch
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await send(input, init)
      if (String(input) === '/api/me/preferences' && init?.method === 'DELETE') {
        response.json = async () => {
          throw new TypeError('connection closed')
        }
        api.failNext('GET /api/me/preferences')
      }
      return response
    })
    await click(button(container, 'Reset preferences'))
    const alert = container.querySelector('p[role="alert"]')?.textContent
    const toast =
      document.querySelector('[role="region"][aria-label="Notifications"] [role="status"]')
        ?.textContent ?? null
    expect(alert).toBeTruthy()
    expect(toast).not.toBe('Your preferences are reset.')
  })
})
