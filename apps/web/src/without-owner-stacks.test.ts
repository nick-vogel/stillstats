import { createElement } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

const stackOf = () => (createElement('p') as { _debugStack?: Error })._debugStack

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

// React names no such setting, so an upgrade can undo this and leave the tests slower with no sign.
// One test, since the import changes React for the rest of the file.
it('has React give every element the one stack it uses past its own limit, unless told not to', async () => {
  vi.stubEnv('REACT_OWNER_STACKS', '1')
  await import('./without-owner-stacks.ts')
  expect(stackOf()).toBeInstanceOf(Error)
  expect(stackOf()).not.toBe(stackOf())

  vi.stubEnv('REACT_OWNER_STACKS', '')
  vi.resetModules()
  await import('./without-owner-stacks.ts')
  expect(stackOf()).toBeInstanceOf(Error)
  expect(stackOf()).toBe(stackOf())
})
