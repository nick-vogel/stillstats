import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, test } from 'vitest'
import { Toolbar } from '../../../../packages/thumbnail-preview/src/toolbar.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('finding 1: unmounting a focused Video length input on mode switch leaves typingLength stuck true', () => {
  test('returning to landscape with an unfocused invalid length shows the refusal hint and aria-invalid', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    const baseProps = {
      mode: 'landscape' as 'landscape' | 'shorts',
      modeWasDetected: false,
      onModeChange: () => {},
      preview: 'color' as const,
      onPreviewChange: () => {},
      conversion: 'luminance' as const,
      onConversionChange: () => {},
      newBadge: 'show' as const,
      onNewBadgeChange: () => {},
      videoLength: 'soon',
      onVideoLengthChange: () => {},
      inFocusMode: false,
      onEnterFocus: () => {},
      onExitFocus: () => {},
      surface: 'light' as const,
      onSurfaceChange: () => {},
    }

    try {
      act(() => {
        root.render(<Toolbar {...baseProps} />)
      })
      const firstInput = host.querySelector<HTMLInputElement>('input.t-seg__input')
      expect(firstInput).not.toBeNull()
      expect(firstInput?.getAttribute('aria-invalid')).toBe('true')

      act(() => {
        firstInput?.focus()
      })
      expect(firstInput?.getAttribute('aria-invalid')).toBeNull()

      act(() => {
        root.render(<Toolbar {...baseProps} mode="shorts" modeWasDetected={true} />)
      })
      expect(host.querySelector('input.t-seg__input')).toBeNull()

      act(() => {
        root.render(<Toolbar {...baseProps} mode="landscape" modeWasDetected={false} />)
      })
      const remountedInput = host.querySelector<HTMLInputElement>('input.t-seg__input')
      expect(remountedInput).not.toBeNull()
      expect(document.activeElement).not.toBe(remountedInput)
      expect(remountedInput?.getAttribute('aria-invalid')).toBe('true')
      expect(remountedInput?.getAttribute('aria-describedby')).toBeTruthy()
      expect(host.querySelector('.t-hint')?.textContent).toContain('not a time')
    } finally {
      act(() => {
        root.unmount()
      })
      host.remove()
    }
  })
})
