// The Chrome DevTools Protocol over Node's own WebSocket, and the two small helpers the browser
// walk and the homepage screenshot both need around it. A module of its own, as browser-walk.ts
// runs on import.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url))

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Runs a command at the repository's root, its output on this terminal. Rejects when it fails. */
export function run(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: repositoryRoot, env, stdio: 'inherit' })
    child.on('error', reject)
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} exited ${code}`)),
    )
  })
}

export type DevToolsEvent = { method: string; params: Record<string, unknown>; sessionId?: string }

/**
 * Connects to the browser's DevTools socket. Once the socket closes, as it does when Chrome dies,
 * every call without an answer and every later call rejects, and `closed` resolves, so a script
 * that waits on Chrome ends with an error.
 */
export async function connect(url: string) {
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const pending = new Map<number, { resolve(value: object): void; reject(error: Error): void }>()
  const listeners: ((event: DevToolsEvent) => void)[] = []
  const closedError = () => new Error('The DevTools connection to Chrome closed')
  const closed = new Promise<void>((resolve) => {
    socket.addEventListener('close', () => {
      for (const { reject } of pending.values()) reject(closedError())
      pending.clear()
      resolve()
    })
  })
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id !== undefined) {
      const call = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
      else call?.resolve(message.result)
      return
    }
    for (const listener of listeners) listener(message)
  })
  return {
    send: (method: string, params: object = {}, sessionId?: string) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        // A closed socket drops what is sent on it without an error.
        if (socket.readyState !== WebSocket.OPEN) {
          reject(closedError())
          return
        }
        nextId += 1
        pending.set(nextId, { resolve, reject })
        socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
      }),
    listen: (listener: (event: DevToolsEvent) => void) => listeners.push(listener),
    closed,
    isOpen: () => socket.readyState === WebSocket.OPEN,
    close: () => socket.close(),
  }
}

/**
 * Lets Chrome answer a call nobody waits for, and hands its error to `failed`. Chrome refuses an
 * answer to a paused request that is gone, as a navigation cancelled it or the step that held it
 * let its requests go: that one needs no answer, so it is no failure.
 */
export function answerInBackground(call: Promise<unknown>, failed: (error: Error) => void): void {
  call.catch((error: Error) => {
    if (!/Invalid InterceptionId|Fetch domain is not enabled/.test(error.message)) failed(error)
  })
}
