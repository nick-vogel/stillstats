import { act } from 'react'
import { expect, vi } from 'vitest'
import { pickerApi, type RenderedApp, settle } from '../../../../apps/web/src/fake-api.ts'

export const state: { rendered: RenderedApp | null } = { rendered: null }

export function setViewport(size: { width: number; height: number }): void {
  const happyWindow = window as unknown as {
    happyDOM?: { setViewport: (next: { width: number; height: number }) => void }
  }
  happyWindow.happyDOM?.setViewport(size)
}

export function phoneApi() {
  const api = pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' })
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_controls: true },
  }
  api.pageCount = 3
  api.entitlements = {
    ...api.entitlements,
    channels: api.channels.map((channel) => ({
      channelId: channel.id,
      tier: 'paid',
      owner: true,
      picked: true,
      purgeDate: null,
      canSubscribe: false,
      canManage: true,
      leavesAt: null,
    })),
  }
  api.listHistory = { firstDay: '2026-01-01', newestDay: '2026-12-12' }
  api.videos = api.videos.map((video, index) => ({
    ...video,
    impressions: 10_000 + index * 2_500,
    ctr: 0.045 + index * 0.005,
  }))
  return api
}

export function videoListSection(): HTMLElement {
  const section = state.rendered?.container.querySelector<HTMLElement>('section.video-list')
  if (!section) throw new Error('No .video-list section rendered')
  return section
}

export function required<T extends HTMLElement = HTMLButtonElement>(
  root: ParentNode,
  selector: string,
): T {
  const found = root.querySelector<T>(selector)
  if (!found) throw new Error(`Missing ${selector}`)
  return found
}

export async function click(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.click()
  })
  await settle()
}

export async function waitForPhoneHeading(): Promise<void> {
  await vi.waitFor(
    async () => {
      await settle()
      expect(videoListSection().querySelector('button[aria-label="Filters"]')).not.toBeNull()
      expect(videoListSection().querySelector('.video-list-phone-row')).not.toBeNull()
    },
    { timeout: 5000, interval: 20 },
  )
}

export async function openSheet(name: 'Filters' | 'Columns'): Promise<HTMLElement> {
  await click(required(videoListSection(), `button[aria-label="${name}"]`))
  await vi.waitFor(async () => {
    await settle()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })
  return required<HTMLElement>(document, '[role="dialog"]')
}

export async function typeInto(input: HTMLInputElement, value: string, enter = false) {
  await act(async () => {
    input.focus()
    input.value = value
    input.dispatchEvent(new Event('input', { bubbles: true }))
    if (enter) input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })
  await settle()
}

/**
 * A tap on `button`, as a phone delivers it: while a modal sheet is open, its backdrop takes the
 * tap, so the button behind it never gets it. happy-dom's `click()` skips that backdrop.
 */
export async function tapUnlessModal(button: HTMLElement | undefined): Promise<void> {
  if (document.querySelector('[role="dialog"][aria-modal="true"], [role="dialog"][data-open]'))
    return
  await act(async () => button?.click())
}

/** The names of the dialogs open now, in document order. */
export function openDialogNames(): (string | null | undefined)[] {
  return [...document.querySelectorAll('[role="dialog"]')].map(
    (dialog) => document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')?.textContent,
  )
}
