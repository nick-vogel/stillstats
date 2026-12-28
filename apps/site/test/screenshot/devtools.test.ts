// The DevTools client against a socket that stands in for Chrome's.
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Duplex } from 'node:stream'
import { expect, onTestFinished, test } from 'vitest'
import { answerInBackground, connect } from './devtools.ts'

/** A WebSocket server that answers nothing, its address, and the socket of each connection. */
async function silentBrowser(): Promise<{ url: string; sockets: Duplex[] }> {
  const sockets: Duplex[] = []
  const server = createServer()
  server.on('upgrade', (request, socket) => {
    // RFC 6455, section 4.2.2: the key with this fixed value after it, hashed.
    const accept = createHash('sha1')
      .update(`${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64')
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    )
    sockets.push(socket)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  onTestFinished(() => {
    for (const socket of sockets) socket.destroy()
    server.close()
  })
  return { url: `ws://127.0.0.1:${(server.address() as AddressInfo).port}`, sockets }
}

test('a call Chrome has not answered fails when Chrome dies, and so does every call after it', async () => {
  const { url, sockets } = await silentBrowser()
  const browser = await connect(url)
  const waiting = browser.send('Runtime.evaluate')

  for (const socket of sockets) socket.destroy()

  await expect(waiting).rejects.toThrow('The DevTools connection to Chrome closed')
  await expect(browser.send('Page.enable')).rejects.toThrow(
    'The DevTools connection to Chrome closed',
  )
})

// The first two are Chrome's own words, read from Chrome with a request answered twice and one
// answered after Fetch.disable.
test('an answer to a request that is gone fails nothing, and any other refusal is reported', async () => {
  const failed: string[] = []
  for (const message of [
    '{"code":-32602,"message":"Invalid InterceptionId."}',
    '{"code":-32000,"message":"Fetch domain is not enabled"}',
    '{"code":-32602,"message":"Invalid http status code or phrase"}',
  ]) {
    answerInBackground(Promise.reject(new Error(message)), (error) => failed.push(error.message))
  }
  await new Promise((resolve) => setImmediate(resolve))

  expect(failed).toEqual(['{"code":-32602,"message":"Invalid http status code or phrase"}'])
})
