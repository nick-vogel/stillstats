// Test only: a lazy chunk held back until `release`, as a slow download holds the real one. No
// production file imports it. A test file makes its gate in an awaited `vi.hoisted`, so the
// `vi.mock` factories can read it, and resets it before each test.

export function chunkGateOf() {
  let pending = true
  let release = () => {}
  let blocker = Promise.resolve()
  const gate = {
    isPending: () => pending,
    promise: () => blocker,
    reset() {
      pending = true
      blocker = new Promise<void>((resolve) => {
        release = resolve
      })
    },
    release() {
      pending = false
      release()
    },
  }
  gate.reset()
  return gate
}
