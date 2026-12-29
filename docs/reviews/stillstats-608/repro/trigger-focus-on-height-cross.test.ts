// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, test } from 'vitest'
import { ControlsBar } from '../../../../apps/web/src/ControlsBar.tsx'
import { defaultRoute } from '../../../../apps/web/src/route.ts'

function setViewport(size: { width: number; height: number }): void {
  const happyWindow = window as unknown as {
    happyDOM?: { setViewport: (next: { width: number; height: number }) => void }
  }
  happyWindow.happyDOM?.setViewport(size)
}

const bounds = { creationDay: '2024-08-19', lastProcessedDay: '2026-10-13' }

afterEach(() => {
  setViewport({ width: 1024, height: 768 })
  document.body.innerHTML = ''
})

describe('DateRangePicker trigger focus across the 40rem height threshold (stillstats#608)', () => {
  test('the closed date range trigger keeps focus when the viewport crosses 40rem height in either direction', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    setViewport({ width: 1440, height: 900 })
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    try {
      await act(async () => {
        root.render(createElement(ControlsBar, { route: defaultRoute, navigate: () => {}, bounds }))
      })
      const trigger = () =>
        host.querySelector<HTMLButtonElement>('[data-slot="date-range-trigger"]')
      const initial = trigger()
      if (!initial) throw new Error('Expected date range trigger')

      await act(async () => {
        initial.focus()
      })
      expect(document.activeElement).toBe(initial)

      await act(async () => {
        setViewport({ width: 1441, height: 900 })
      })
      await act(async () => {
        setViewport({ width: 720, height: 450 })
      })
      expect(document.activeElement).toBe(trigger())

      await act(async () => {
        setViewport({ width: 1440, height: 900 })
      })
      expect(document.activeElement).toBe(trigger())
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })
})
