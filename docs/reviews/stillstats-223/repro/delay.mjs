import { afterAll, afterEach, beforeEach, expect } from 'vitest'

// A second fetch stub catches any request after the test restores its globals.
const fetchBeforeSuite = globalThis.fetch
const outside = []
globalThis.fetch = async (url, init) => {
  outside.push([String(url), JSON.parse(init.body).payload.name])
  return Response.json({ deviceId: 'test', sessionId: 'test' })
}

const schedule = globalThis.setTimeout
let count = 0
beforeEach(() => {
  // Give the first client's 50 ms history debounce time to run inside the second test.
  if (++count !== 2) return
  globalThis.setTimeout = (callback, delay, ...args) =>
    schedule(callback, delay === 0 ? 90 : delay, ...args)
})

afterEach(async () => {
  globalThis.setTimeout = schedule
  await new Promise((resolve) => schedule(resolve, 90))
  expect(outside.splice(0)).toEqual([])
})

afterAll(() => {
  globalThis.fetch = fetchBeforeSuite
})
