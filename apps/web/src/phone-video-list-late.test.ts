// @vitest-environment happy-dom
// Limits: the phone list suspends on a promise the test holds, standing in for its chunk on a slow
// connection, in happy-dom with a fake API. No real download is delayed here.

import { act, createElement, use } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { pickerApi, type RenderedApp, renderApp, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let arrived: Promise<void>
let arrive: () => void
vi.mock(import('./PhoneVideoList.tsx'), async (original) => {
  const { PhoneVideoList } = await original()
  return {
    PhoneVideoList: (props) => {
      use(arrived)
      return createElement(PhoneVideoList, props)
    },
  }
})

let rendered: RenderedApp | null = null

function setViewport(size: { width: number; height: number }): void {
  const happyWindow = window as unknown as {
    happyDOM?: { setViewport: (next: { width: number; height: number }) => void }
  }
  happyWindow.happyDOM?.setViewport(size)
}

beforeEach(() => {
  arrived = new Promise((resolve) => {
    arrive = resolve
  })
})

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
  vi.restoreAllMocks()
  localStorage.clear()
})

function selectNamed(name: string): HTMLSelectElement | undefined {
  return [
    ...(rendered?.container.querySelectorAll<HTMLSelectElement>('.video-list select') ?? []),
  ].find((select) => select.labels?.[0]?.textContent?.trim().startsWith(name))
}

/** The table with a sort heading focused, narrowed below 40rem while the phone rows are out. */
async function narrowWithSortFocused(): Promise<void> {
  const api = pickerApi({ lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' })
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_controls: true },
  }
  setViewport({ width: 720, height: 450 })
  rendered = await renderApp('?window=last28&sort=-engagedViews')
  await act(async () => setViewport({ width: 721, height: 450 }))
  const heading = rendered.container.querySelector<HTMLButtonElement>(
    'th[aria-sort="descending"] button.sortable-heading',
  )
  if (!heading) throw new Error('No sorted heading')
  await act(async () => heading.focus())
  await act(async () => setViewport({ width: 375, height: 812 }))
  await settle()
  expect(rendered.container.querySelector('.video-list table')).toBeNull()
  expect(selectNamed('Sort by')).toBeUndefined()
}

async function phoneRowsArrive(): Promise<void> {
  await act(async () => arrive())
  await vi.waitFor(async () => {
    await settle()
    expect(selectNamed('Sort by')).toBeDefined()
  })
}

describe('sort focus while the phone rows are still loading (stillstats#620)', () => {
  test('focus the creator moved to another control stays there when the rows arrive', async () => {
    await narrowWithSortFocused()
    const pageSize = selectNamed('Videos per page')
    if (!pageSize) throw new Error('No page size select')
    await act(async () => pageSize.focus())

    await phoneRowsArrive()

    expect(document.activeElement).toBe(pageSize)
  })

  test('with no other control focused, Sort by takes the focus of the heading that left', async () => {
    await narrowWithSortFocused()

    await phoneRowsArrive()

    expect(document.activeElement).toBe(selectNamed('Sort by'))
  })
})
