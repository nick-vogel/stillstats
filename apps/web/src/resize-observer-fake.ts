/** The fake `ResizeObserver` a hold is given: the observers it makes, and a resize run by hand. */
export function fakeResizeObserver<Target>() {
  const observers: { onResize: () => void; targets: Target[]; connected: boolean }[] = []
  class Observer {
    private readonly observer: (typeof observers)[number]
    constructor(onResize: () => void) {
      this.observer = { onResize, targets: [], connected: true }
      observers.push(this.observer)
    }
    observe(target: Target) {
      this.observer.connected = true
      this.observer.targets.push(target)
    }
    disconnect() {
      this.observer.connected = false
      this.observer.targets = []
    }
  }
  const resize = () => {
    for (const observer of observers.filter(({ connected }) => connected)) observer.onResize()
  }
  return { observers, Observer, resize }
}
