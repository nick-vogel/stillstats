const RealDate = Date
let current = new RealDate('2026-12-27T13:00:00.000Z').getTime()

function nextMs() {
  const stack = new Error().stack ?? ''
  if (stack.includes('packages/database/src/scopes.ts')) {
    current -= 10
  }
  return current
}

class StepBackDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(nextMs())
    else super(...args)
  }

  static now() {
    return nextMs()
  }
}

globalThis.Date = StepBackDate
