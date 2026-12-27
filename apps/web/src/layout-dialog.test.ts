// @vitest-environment happy-dom
// Limits: these tests render the layout dialog alone in happy-dom, opened and closed by its `open`
// prop. A browser's modal keeps a press off the layout dialog while the name dialog is over it, so
// this close stands for one App makes. `app-cards-and-layouts.test.ts` opens it from the shell and
// applies, renames and deletes layouts.

import { act, createElement, createRef } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test } from 'vitest'
import { settle } from './fake-api.ts'
import { LayoutDialog } from './LayoutDialog.tsx'
import { layoutItemText, renameLayoutLabelOf, renameLayoutTitle } from './layout-dialog.ts'
import { PreferencesContext } from './preferences.ts'

test('a layout dialog closed over an open rename opens again with no rename', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  async function show(open: boolean) {
    await act(async () =>
      root.render(
        createElement(
          PreferencesContext,
          { value: { saved: {}, save: () => {}, settled: async () => {} } },
          createElement(LayoutDialog, {
            open,
            onOpenChange: () => {},
            returnFocus: createRef<HTMLElement>(),
            savedLayouts: [
              {
                id: '00000000-0000-4000-9000-000000000001',
                name: 'Weekly check',
                layout: { version: 1, cards: [], audience: true, retention: true },
              },
            ],
            onApply: () => {},
            onRename: async () => 'done' as const,
            onDelete: async () => true,
            onEdit: null,
            firstRun: false,
            replaces: true,
          }),
        ),
      ),
    )
    await settle()
  }
  const titles = () =>
    [...document.querySelectorAll('[role="dialog"] [data-slot="dialog-title"]')].map(
      ({ textContent }) => textContent,
    )
  try {
    await show(true)
    const rename = document.querySelector<HTMLButtonElement>(
      `[aria-label="${renameLayoutLabelOf('Weekly check')}"]`,
    )
    if (!rename) throw new Error('No Rename button')
    await act(async () => rename.click())
    await settle()
    expect(titles()).toEqual([layoutItemText, renameLayoutTitle])

    await show(false)
    await show(true)

    expect(titles()).toEqual([layoutItemText])
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})
