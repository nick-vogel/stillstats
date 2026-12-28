// Limits: these tests stand in for Google with a scripted playlistItems.list, so they cannot show
// whether Google's real uploads playlist ever repeats a page token, how far its `totalResults` is
// from the items it answers, or what a call really costs. Nick reading his own channel on the
// deployed product shows a whole list, and the log line of a read that failed here shows a repeat.

import type { youtube_v3 } from '@googleapis/youtube'
import { describe, expect, test } from 'vitest'
import type { GoogleCalls } from '../read-definition.ts'
import { uploads } from './uploads.ts'

interface Page {
  ids: string[]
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
    return { ids: ids(from, to), total, ...(to < total ? { next: String(to) } : {}) }
  }

/** As `wholeList` of what it answers, then an empty page that names itself for ever. */
const thenAnEmptyLoop =
  (answered: number, total: number | undefined): Playlist =>
  (token) => {
    if (token === 'end') return { ids: [], next: 'end', ...(total === undefined ? {} : { total }) }
    const { ids: page, next = 'end' } = wholeList(answered)(token, 0)
    return { ids: page, next, ...(total === undefined ? {} : { total }) }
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
        const { ids: page, next, total } = playlist(pageToken, pages)
        pages += 1
        return {
          data: {
            items: page.map((videoId, i) => ({
              snippet: { title: `page ${pages}, item ${i}` },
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

  test('a video the playlist answers twice counts as two rows of totalResults, and its first item is listed', async () => {
    const page = [...ids(0, 45), ...ids(0, 5)]
    const twice = pagesInOrder(
      { ids: page, total: 60 },
      { ids: ids(45, 55), total: 60, next: 'end' },
      { ids: [], total: 60, next: 'end' },
    )
    const { listed } = await read(twice)

    expect(videoIdsOf(listed)).toEqual(ids(0, 55))
    expect(listed[0]).toMatchObject({ title: 'page 1, item 0' })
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
})

describe('the uploads read asks for no more pages than totalResults fills, and 5 more', () => {
  /** One new upload a page for ever, each page naming a new token. */
  const trickle =
    (total: (asked: number) => number | undefined): Playlist =>
    (_, asked) => {
      const answered = total(asked)
      return {
        ids: ids(asked, asked + 1),
        next: `token-${asked}`,
        ...(answered === undefined ? {} : { total: answered }),
      }
    }

  test.each<[string, (asked: number) => number | undefined, number]>([
    ['152 uploads fill 4 pages', () => 152, 9],
    ['a total that grows counts at its largest', (asked) => (asked < 3 ? 152 : 252), 11],
    ['a total that falls does too', (asked) => (asked < 3 ? 252 : 152), 11],
    ['a page that leaves the total out keeps it', (asked) => (asked < 3 ? 152 : undefined), 9],
  ])('%s', async (_, total, pages) => {
    expect(await outcomeOf(trickle(total))).toMatchObject({ listed: 'failed', pages })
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
