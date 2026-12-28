// Limits: these tests stand in for Google with a scripted playlistItems.list, so they cannot show
// whether Google's real uploads playlist ever repeats a page token, how far its `totalResults` is
// from the items it answers, or what a call really costs. Nick reading his own channel on the
// deployed product shows a whole list, and the log line of a read that failed here shows a repeat.

import type { youtube_v3 } from '@googleapis/youtube'
import { describe, expect, test } from 'vitest'
import type { GoogleCalls } from '../read-definition.ts'
import { uploads } from './uploads.ts'

interface Page {
  /** Each row's video ID. An empty one is a row Google answered no video ID for. */
  ids: string[]
  /** The first row's `snippet.position`, each later row one further. Unset, Google answered none. */
  from?: number
  next?: string
  /** `pageInfo.totalResults`. Unset, Google answered none. */
  total?: number
}

/** Answers the page a token names. `asked` counts the pages asked for before this one. */
type Playlist = (token: string | undefined, asked: number) => Page

// More than any list here costs, so a read that never ends stops here, as `never ended`.
const unitsGiven = 900

const ids = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from) }, (_, i) => `video-${from + i}`)

/** The first `total` uploads in pages of 50, each token its page's offset, as Google ends a list. */
const wholeList =
  (total: number): Playlist =>
  (token) => {
    const from = Number(token ?? 0)
    const to = Math.min(total, from + 50)
    return { ids: ids(from, to), from, total, ...(to < total ? { next: String(to) } : {}) }
  }

/** As `wholeList` of what it answers, then an empty page that names itself for ever. */
const thenAnEmptyLoop =
  (answered: number, total: number | undefined): Playlist =>
  (token) => {
    if (token === 'end') return { ids: [], next: 'end', ...(total === undefined ? {} : { total }) }
    const { ids: page, from = 0, next = 'end' } = wholeList(answered)(token, 0)
    return { ids: page, from, next, ...(total === undefined ? {} : { total }) }
  }

/** The pages in order, each naming a new token, and the last page again for every later one. */
const pagesInOrder =
  (...pages: Page[]): Playlist =>
  (_, asked) => {
    const page = pages[Math.min(asked, pages.length - 1)] as Page
    return asked < pages.length - 1 ? { next: `token-${asked + 1}`, ...page } : page
  }

async function read(playlist: Playlist) {
  let units = 0
  let pages = 0
  let ranOut = false
  const api = {
    channels: {
      list: async () => ({
        data: { items: [{ contentDetails: { relatedPlaylists: { uploads: 'uploads' } } }] },
      }),
    },
    playlistItems: {
      list: async ({ pageToken }: { pageToken?: string }) => {
        const { ids: page, from, next, total } = playlist(pageToken, pages)
        pages += 1
        return {
          data: {
            items: page.map((videoId, i) => ({
              snippet: {
                title: `page ${pages}, item ${i}`,
                ...(from === undefined ? {} : { position: from + i }),
              },
              contentDetails: { videoId },
            })),
            nextPageToken: next,
            ...(total === undefined ? {} : { pageInfo: { totalResults: total } }),
          },
        }
      },
    },
    videos: {
      list: async ({ id }: { id: string[] }) => ({
        data: { items: id.map((video) => ({ id: video, status: { privacyStatus: 'public' } })) },
      }),
    },
  } as unknown as youtube_v3.Youtube
  const google = {
    async data<T>(cost: number, call: (api: youtube_v3.Youtube) => Promise<T>) {
      ranOut ||= units + cost > unitsGiven
      if (ranOut) throw new Error('the test gave no more units')
      units += cost
      return call(api)
    },
  } as GoogleCalls
  const listed = await uploads.fetch(google, {}).then(
    (value) => value.uploads,
    () => (ranOut ? ('never ended' as const) : ('failed' as const)),
  )
  return { listed, units, pages }
}

function videoIdsOf(listed: Awaited<ReturnType<typeof read>>['listed']) {
  return typeof listed === 'string' ? listed : listed.map(({ videoId }) => videoId)
}

/** The read's outcome with its uploads as a count. */
async function outcomeOf(playlist: Playlist) {
  const { listed, units, pages } = await read(playlist)
  return { listed: typeof listed === 'string' ? listed : listed.length, units, pages }
}

describe('the uploads read ends when Google repeats a page token', () => {
  test.each([
    [152, 9, 4],
    [4000, 161, 80],
    [20_000, 801, 400],
  ])('a channel of %i uploads costs %i units', async (total, units, pages) => {
    expect(await outcomeOf(wholeList(total))).toEqual({ listed: total, units, pages })
  })

  test('an empty page that names a token already asked for ends a whole list, in order', async () => {
    const { listed, units, pages } = await read(thenAnEmptyLoop(152, 152))

    expect({ units, pages }).toEqual({ units: 10, pages: 5 })
    expect(videoIdsOf(listed)).toEqual(ids(0, 152))
  })

  test.each([
    ['2 rows fewer than totalResults is a whole list', 150, 152, 150],
    ['3 rows fewer is a short one', 149, 152, 'failed'],
    ['no row at all of 2 is a short one', 0, 2, 'failed'],
    ['no row of an empty playlist is a whole one', 0, 0, 0],
    ['a list with no totalResults cannot be told from a short one', 152, undefined, 'failed'],
  ])('at the empty page, %s', async (_, answered, total, listed) => {
    expect(await outcomeOf(thenAnEmptyLoop(answered, total))).toMatchObject({ listed })
  })

  // 62 is the most that 60 rows can be a whole list of, so each of these counts every row or fails.
  test.each([
    ['with positions', { from: 0 }, { from: 50 }],
    ['with none', {}, {}],
  ])(
    'a video one page answers twice counts as two rows of totalResults, %s, and its first item is listed',
    async (_, first, second) => {
      const twice = pagesInOrder(
        { ids: [...ids(0, 45), ...ids(0, 5)], ...first, total: 62 },
        { ids: ids(45, 55), ...second, total: 62, next: 'end' },
        { ids: [], total: 62, next: 'end' },
      )
      const { listed } = await read(twice)

      expect(videoIdsOf(listed)).toEqual(ids(0, 55))
      expect(listed[0]).toMatchObject({ title: 'page 1, item 0' })
    },
  )

  test.each([
    ['at a new position is one more row', { from: 0 }, { from: 50 }, 57],
    ['with no position could be the same row, and is no more', {}, {}, 'failed'],
  ])('a video answered again on a later page %s', async (_, first, second, listed) => {
    const twice = pagesInOrder(
      { ids: ids(0, 50), ...first, total: 62 },
      { ids: [...ids(0, 3), ...ids(50, 57)], ...second, total: 62, next: 'end' },
      { ids: [], total: 62, next: 'end' },
    )

    expect(await outcomeOf(twice)).toMatchObject({ listed })
  })

  // Rows 0 to 59 in two pages that share 40, so counting a shared row twice makes 100 of the 63.
  test.each([
    ['on both pages', { from: 0 }, { from: 10 }],
    ['on neither page', {}, {}],
    ['on the first page only', { from: 0 }, {}],
    ['on the second page only', {}, { from: 10 }],
  ])(
    'rows answered again beside new ones count once, with positions %s',
    async (_, first, second) => {
      const overlapping = pagesInOrder(
        { ids: ids(0, 50), ...first, total: 63 },
        { ids: ids(10, 60), ...second, total: 63, next: 'end' },
        { ids: [], total: 63, next: 'end' },
      )

      expect(await outcomeOf(overlapping)).toMatchObject({ listed: 'failed', pages: 3 })
    },
  )

  test('a row with no video ID is no row of a whole list', async () => {
    const unnamed = pagesInOrder(
      { ids: [...ids(0, 47), '', '', ''], from: 0, total: 50, next: 'end' },
      { ids: [], total: 50, next: 'end' },
    )

    expect(await outcomeOf(unnamed)).toMatchObject({ listed: 'failed' })
  })

  test('a token that repeats on a page with items fails the read, at the page that names it', async () => {
    expect(await outcomeOf(() => ({ ids: ids(0, 50), total: 152, next: 'again' }))).toMatchObject({
      listed: 'failed',
      pages: 2,
    })
  })

  test('it fails the read on the last page of items too, though every row has come', async () => {
    const lastNamesItself: Playlist = (token, asked) => ({
      next: '150',
      ...wholeList(152)(token, asked),
    })

    expect(await outcomeOf(lastNamesItself)).toMatchObject({ listed: 'failed', pages: 4 })
  })

  test('pages that only repeat uploads never make a short list pass for a whole one', async () => {
    const again = { ids: ids(0, 50), total: 152 }

    expect(
      await outcomeOf(
        pagesInOrder(again, again, again, again, { ids: [], total: 152, next: 'token-4' }),
      ),
    ).toMatchObject({ listed: 'failed', pages: 5 })
  })

  test('4 pages in a row with no new upload and new tokens do not stop the read', async () => {
    const again = { ids: ids(0, 50), total: 152 }
    const playlist = pagesInOrder(
      again,
      again,
      { ids: [], total: 152 },
      again,
      again,
      { ids: ids(50, 100), total: 152 },
      { ids: ids(100, 152), total: 152 },
    )

    expect(await outcomeOf(playlist)).toEqual({ listed: 152, units: 12, pages: 7 })
  })

  test('5 pages in a row with no new upload fail the read', async () => {
    const sameUploads: Playlist = (_, asked) => ({
      ids: ids(0, 50),
      total: 5000,
      next: `token-${asked}`,
    })

    expect(await outcomeOf(sameUploads)).toMatchObject({ listed: 'failed', pages: 6 })
  })

  test.each([
    ['names no next page', { ids: ids(0, 50), total: 152 }],
    ['is empty and repeats its token, with every row in', { ids: [], total: 50, next: 'token-5' }],
  ])('the 5th page in a row with no new upload fails the read when it %s', async (_, fifth) => {
    const again = { ids: ids(0, 50), from: 0, total: fifth.total }

    expect(await outcomeOf(pagesInOrder(again, again, again, again, again, fifth))).toMatchObject({
      listed: 'failed',
      pages: 6,
    })
  })

  test.each([
    ['names no next page', { ids: ids(0, 50), total: 50 }],
    ['is empty and repeats its token', { ids: [], total: 50, next: 'token-4' }],
  ])('the 4th page in a row with no new upload ends a whole list when it %s', async (_, fourth) => {
    const again = { ids: ids(0, 50), from: 0, total: 50 }

    expect(await outcomeOf(pagesInOrder(again, again, again, again, fourth))).toMatchObject({
      listed: 50,
      pages: 5,
    })
  })
})

describe('totalResults only decides whether a repeated token ends a whole list', () => {
  test('a total far below the real size stops no list that keeps answering new uploads', async () => {
    const undertold: Playlist = (token, asked) => ({ ...wholeList(4000)(token, asked), total: 100 })

    expect(await outcomeOf(undertold)).toEqual({ listed: 4000, units: 161, pages: 80 })
  })

  test('with no totalResults on any page, a list that ends is answered whole', async () => {
    const untold: Playlist = (token, asked) => {
      const { total: _, ...page } = wholeList(1000)(token, asked)
      return page
    }

    expect(await outcomeOf(untold)).toEqual({ listed: 1000, units: 41, pages: 20 })
  })

  test('a total that falls while the list is read leaves the end to the larger one', async () => {
    const falling: Playlist = (token, asked) => ({
      ...thenAnEmptyLoop(100, 152)(token, asked),
      total: asked === 0 ? 152 : 100,
    })

    expect(await outcomeOf(falling)).toMatchObject({ listed: 'failed' })
  })
})
