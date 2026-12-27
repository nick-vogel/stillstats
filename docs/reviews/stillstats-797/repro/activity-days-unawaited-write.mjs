import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { recordActivityDay } from '../../../../apps/api/src/activity-days.ts'

const requireFromApi = createRequire(new URL('../../../../apps/api/package.json', import.meta.url))
const { Hono } = await import(pathToFileURL(requireFromApi.resolve('hono')).href)

let settled = false
const database = {
  asUser: async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
    settled = true
  },
}

const app = new Hono()
app.onError((error, c) => c.json({ error: 'internal', message: error.message }, 500))
app.use('*', async (c, next) => {
  c.set('user', { id: 'user-1' })
  await next()
})
app.use('*', recordActivityDay(database))
app.get('/read', () => {
  throw 'non-error-rejection'
})

let settledWhenRejected = false
let caught = false
try {
  await app.request('/read')
} catch {
  caught = true
  settledWhenRejected = settled
}

await new Promise((resolve) => setTimeout(resolve, 80))

console.log(JSON.stringify({ caught, settledWhenRejected, settledAfterWait: settled }))

if (!caught || !settledWhenRejected) {
  console.error('FAIL: recordActivityDay exited before the concurrent database write settled')
  process.exit(1)
}
