// Limits: the home save has no Shorts. Moving a saved search shelf into its grid tests the
// feed's routing only. Check the actual home shelf and layout signed in on Chrome and Firefox.
export default {
  plugins: [
    {
      name: 'shelf-review',
      enforce: 'pre',
      transform(source, file) {
        if (!file.endsWith('/surfaces/feed.test.ts')) return
        return (
          source +
          `
test('review home shelf routes an owned Short through the same flag as search', async () => {
  const shelf = savedYouTubeElement('search', 'grid-shelf-view-model:has(ytm-shorts-lockup-view-model)')
  const [own, other] = shelf.querySelectorAll('ytm-shorts-lockup-view-model')
  homeGrid().append(shelf)
  await showPage({ uploads: mine([...homeMine, shortId(own)]), morePagePills: true })
  expect(pilledIds(homeTiles())).toHaveLength(homeMine.length)
  expect(pillHostsIn(other)).toHaveLength(0)
  expect(uploadsReads()).toHaveLength(1)
  expect(pillHostsIn(own)).toHaveLength(1)
})

test('review expired on cannot authorize a new search after off', async () => {
  load('search')
  const tile = searchList().querySelector('ytm-shorts-lockup-view-model')
  const { keptFlag } = await import('../kept-flag.ts')
  const { memoryFlagKeep } = await import('../testing.ts')
  let enabled = true
  const answers = []
  const morePagePills = keptFlag({
    keep: memoryFlagKeep(),
    now: Date.now,
    readFlag: async () => {
      answers.push(enabled)
      return enabled
    },
  })
  await showPage({ uploads: mine([shortId(tile)]), morePagePills })
  expect(pillHostsIn(tile)).toHaveLength(1)
  enabled = false
  await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000)
  load('search', '/results?search_query=example')
  navigated(location.href)
  const newTile = searchList().querySelector('ytm-shorts-lockup-view-model')
  await vi.advanceTimersByTimeAsync(passEveryMs)
  expect(answers).toEqual([true, false])
  const firstPassPills = pillHostsIn(newTile).length
  console.log('First pass after off', { firstPassPills, shown: events().length })
  await vi.advanceTimersByTimeAsync(passEveryMs)
  expect(pillHostsIn(newTile)).toHaveLength(0)
  expect({ firstPassPills, shown: events().length }).toEqual({ firstPassPills: 0, shown: 1 })
})

test('review idle search tab records when it picks up a disabled flag', async () => {
  load('search')
  const tile = searchList().querySelector('ytm-shorts-lockup-view-model')
  let enabled = true
  let asks = 0
  await showPage({
    uploads: mine([shortId(tile)]),
    morePagePills: () => { asks += 1; return enabled },
  })
  expect(pillHostsIn(tile)).toHaveLength(1)
  enabled = false
  await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000)
  console.log('After two quiet hours', { asks, pills: pillHostsIn(tile).length })
  await youtubeChanges()
  console.log('After a page mutation', { asks, pills: pillHostsIn(tile).length })
  expect(pillHostsIn(tile)).toHaveLength(0)
})
`
        )
      },
    },
  ],
  test: { include: ['apps/extension/src/surfaces/feed.test.ts'] },
}
