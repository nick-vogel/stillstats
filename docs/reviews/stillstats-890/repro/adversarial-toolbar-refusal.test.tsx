// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, test } from 'vitest'
import { ThumbnailTool } from '../../../../packages/thumbnail-preview/src/thumbnail-tool.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement | null = null
let root: ReturnType<typeof createRoot> | null = null

function mountTool() {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => {
    root?.render(<ThumbnailTool onEvent={() => {}} />)
  })
  return host
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

afterEach(() => {
  if (root) {
    act(() => {
      root?.unmount()
    })
    root = null
  }
  host?.remove()
  host = null
})

describe('Video length refusal state (adversarial repros)', () => {
  test('re-focusing an already-refused input keeps aria-invalid, aria-describedby, and the hint until edited', () => {
    const container = mountTool()
    const input = container.querySelector<HTMLInputElement>('input.t-seg__input')
    if (!input) throw new Error('Video length input missing')

    act(() => {
      input.focus()
      setInputValue(input, 'soon')
    })
    act(() => {
      input.blur()
    })

    const hintId = input.getAttribute('aria-describedby')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(hintId).toBeTruthy()
    expect(hintId ? document.getElementById(hintId)?.textContent : null).toContain('not a time')

    act(() => {
      input.focus()
    })

    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe(hintId)
    expect(hintId ? document.getElementById(hintId) : null).not.toBeNull()
  })

  test('portrait auto-detect unmounting a focused Video length input does not suppress refusal on return to Landscape', () => {
    const origImage = globalThis.Image
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    const probes: Array<{
      onload?: () => void
      naturalWidth: number
      naturalHeight: number
      src: string
    }> = []

    ;(globalThis as unknown as { Image: unknown }).Image = class FakeImage {
      naturalWidth = 1080
      naturalHeight = 1920
      onload?: () => void
      src = ''
      constructor() {
        probes.push(this)
      }
    }
    URL.createObjectURL = () => 'blob:repro-portrait'
    URL.revokeObjectURL = () => {}

    try {
      const container = mountTool()

      const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]')
      if (!fileInput) throw new Error('File input missing')
      const file = new File([new Uint8Array([137, 80, 78, 71])], 'short.png', { type: 'image/png' })
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })
      act(() => {
        fileInput.dispatchEvent(new Event('change', { bubbles: true }))
      })
      expect(probes.length).toBe(1)

      const lengthInput = container.querySelector<HTMLInputElement>('input.t-seg__input')
      if (!lengthInput) throw new Error('Video length input missing')
      act(() => {
        lengthInput.focus()
        setInputValue(lengthInput, 'soon')
      })

      act(() => {
        probes[0]?.onload?.()
      })
      expect(container.querySelector('input.t-seg__input')).toBeNull()

      const landscapeButton = [...container.querySelectorAll('button')].find(
        (button) => button.textContent === 'Landscape',
      )
      if (!landscapeButton) throw new Error('Landscape button missing')
      act(() => {
        landscapeButton.click()
      })

      const remounted = container.querySelector<HTMLInputElement>('input.t-seg__input')
      if (!remounted) throw new Error('Remounted Video length input missing')
      expect(remounted.value).toBe('soon')
      expect(document.activeElement).not.toBe(remounted)

      const hintId = remounted.getAttribute('aria-describedby')
      expect(remounted.getAttribute('aria-invalid')).toBe('true')
      expect(hintId).toBeTruthy()
      expect(hintId ? document.getElementById(hintId)?.textContent : null).toContain('not a time')
    } finally {
      ;(globalThis as unknown as { Image: unknown }).Image = origImage
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
    }
  })
})
