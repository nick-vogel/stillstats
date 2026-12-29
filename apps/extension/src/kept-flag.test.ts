// Limits: the keep here is a fake store in memory, shared between two `keptFlag`s to stand in for a
// background that went idle. These tests cannot show that IndexedDB keeps the answer through an idle
// stop in Chrome's service worker or Firefox's event page; a hand check of the staging build with
// the flag on does, in both browsers.
import { describe, expect, test } from 'vitest'
import { signedInReadKeptMs } from './kept.ts'
import { type FlagKeep, flagKeptMs, keptFlag } from './kept-flag.ts'
import { failureModes, memoryFlagKeep } from './testing.ts'

const start = 1_000_000_000

/** Backgrounds over one keep and one clock, the API answering each request with the next answer. */
function browserWith(...answers: (boolean | undefined | (() => Promise<boolean | undefined>))[]) {
  let at = start
  let requests = 0
  const background = (keep: FlagKeep) =>
    keptFlag({
      keep,
      now: () => at,
      // Not `async`, so an answer that throws before it returns a promise reaches `keptFlag` as one.
      readFlag: () => {
        const answer = answers[requests]
        requests += 1
        return typeof answer === 'function' ? answer() : Promise.resolve(answer)
      },
    })
  return {
    background,
    requests: () => requests,
    advance: (ms: number) => {
      at += ms
    },
  }
}

describe('a flag the background keeps', () => {
  test("the API's answer is the flag's value, on or off", async () => {
    expect(await browserWith(true).background(memoryFlagKeep())()).toBe(true)
    expect(await browserWith(false).background(memoryFlagKeep())()).toBe(false)
  })

  test('one answer serves every ask for an hour, and the first ask after it reads the flag again', async () => {
    const browser = browserWith(true, false)
    const isOn = browser.background(memoryFlagKeep())

    expect(await isOn()).toBe(true)
    browser.advance(flagKeptMs - 1)
    expect(await isOn()).toBe(true)
    expect(browser.requests()).toBe(1)

    browser.advance(1)
    expect(await isOn()).toBe(false)
    expect(browser.requests()).toBe(2)
  })

  test('a background that went idle still serves the answer the one before it kept', async () => {
    const browser = browserWith(true, false)
    const keep = memoryFlagKeep()
    await browser.background(keep)()
    browser.advance(flagKeptMs / 2)

    expect(await browser.background(keep)()).toBe(true)
    expect(browser.requests()).toBe(1)
  })

  test('asks from two tabs while the request is out share it', async () => {
    const browser = browserWith(true, false)
    const isOn = browser.background(memoryFlagKeep())

    expect(await Promise.all([isOn(), isOn()])).toEqual([true, true])
    expect(browser.requests()).toBe(1)
  })

  test("an answer kept at a later time than the clock's now, as after the clock is set back, is read again", async () => {
    const browser = browserWith(true, false)
    const isOn = browser.background(memoryFlagKeep())
    await isOn()
    browser.advance(-1)

    expect(await isOn()).toBe(false)
  })
})

describe('a flag read that fails', () => {
  test("counts as off, also once an hour-old answer said on, and is not asked again until a failed read's keep has passed", async () => {
    const browser = browserWith(true, undefined, true)
    const isOn = browser.background(memoryFlagKeep())
    await isOn()
    browser.advance(flagKeptMs)

    expect(await isOn()).toBe(false)
    browser.advance(signedInReadKeptMs - 1)
    expect(await isOn()).toBe(false)
    expect(browser.requests()).toBe(2)

    browser.advance(1)
    expect(await isOn()).toBe(true)
  })

  test.each(failureModes)('a read that %s counts as off', async (_, readFlag) => {
    expect(await browserWith(readFlag).background(memoryFlagKeep())()).toBe(false)
  })

  test.each(failureModes)(
    'a keep that %s costs no request more while the background runs',
    async (_, fails) => {
      const browser = browserWith(true, false)
      const isOn = browser.background({ read: fails, write: fails })

      expect(await isOn()).toBe(true)
      expect(await isOn()).toBe(true)
      expect(browser.requests()).toBe(1)
    },
  )
})
