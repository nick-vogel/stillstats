import { createElement } from 'react'
import { expect, it } from 'vitest'
import './without-owner-stacks.ts'

// React names no such setting, so an upgrade can undo this and leave the tests slower with no sign.
it('has React give every element the one stack it uses past its own limit', () => {
  const stackOf = (element: object) => (element as { _debugStack?: Error })._debugStack
  const first = createElement('p')
  const second = createElement('p')

  expect(stackOf(first)).toBeInstanceOf(Error)
  expect(stackOf(first)).toBe(stackOf(second))
})
