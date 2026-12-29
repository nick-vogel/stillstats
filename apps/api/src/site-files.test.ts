// Limits: startApi stands in for Google with packages/fake-google, which these tests never ask for
// anything, and they cannot observe what Cloudflare adds to an answer or keeps of it. The human
// step is Nick reading the response headers of the deployed site.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from '@creator-analytics/database/testing'
import { afterAll, beforeAll, describe, expect } from 'vitest'
import { startApi } from '../test/start-api.ts'

const notFoundHtml = '<!doctype html><title>not found</title>'
let siteRoot = ''

beforeAll(async () => {
  siteRoot = await mkdtemp(join(tmpdir(), 'stillstats-site-files-'))
  for (const folder of ['assets', 'releases']) await mkdir(join(siteRoot, folder))
  for (const [file, text] of [
    ['index.html', '<!doctype html><title>home</title>'],
    ['privacy.html', '<!doctype html><title>privacy</title>'],
    ['releases/index.html', '<!doctype html><title>releases</title>'],
    ['404.html', notFoundHtml],
    ['assets/main-abc123.css', 'body{}'],
    ['app-screenshot.webp', 'webp'],
    ['og-image.png', 'png'],
    ['favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'],
    ['robots.txt', 'User-agent: *'],
  ] as const) {
    await writeFile(join(siteRoot, file), text)
  }
})

afterAll(() => rm(siteRoot, { recursive: true, force: true }))

// stillstats#860: a page kept from before a deploy names files the server no longer has.
describe("the site's cache rules", () => {
  test('a file under /assets/ is immutable, and a missing one answers the 404 page with no-store', async ({
    web,
  }) => {
    const { origin } = await startApi(web, { siteRoot })

    const served = await fetch(`${origin}/assets/main-abc123.css`)
    expect(served.status).toBe(200)
    expect(served.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')

    for (const path of ['/assets/main-old999.css', '/assets/', '/assets/old.html']) {
      const missing = await fetch(`${origin}${path}`)
      expect({
        path,
        status: missing.status,
        cacheControl: missing.headers.get('cache-control'),
        body: await missing.text(),
      }).toEqual({ path, status: 404, cacheControl: 'no-store', body: notFoundHtml })
    }
  })

  test('a page and the 404 page are checked again on each visit', async ({ web }) => {
    const { origin } = await startApi(web, { siteRoot })

    for (const [path, status] of [
      ['/', 200],
      ['/privacy', 200],
      ['/releases/', 200],
      ['/no-such-page', 404],
      ['/privacy.html', 404],
      ['/index', 404],
      ['/404', 404],
    ] as const) {
      const response = await fetch(`${origin}${path}`)
      expect({
        path,
        status: response.status,
        cacheControl: response.headers.get('cache-control'),
      }).toEqual({ path, status, cacheControl: 'no-cache' })
    }
  })

  test('a file with no hash in its name gets no cache rule', async ({ web }) => {
    const { origin } = await startApi(web, { siteRoot })

    for (const path of ['/app-screenshot.webp', '/og-image.png', '/favicon.svg', '/robots.txt']) {
      const response = await fetch(`${origin}${path}`)
      expect({
        path,
        status: response.status,
        cacheControl: response.headers.get('cache-control'),
      }).toEqual({ path, status: 200, cacheControl: null })
    }
  })
})
