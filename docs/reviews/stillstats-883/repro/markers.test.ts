// Limits: the fake Google server controls reporting days and outages. Only opening the deployed
// page at a reporting boundary can show real Google timing. This DOM shows markers, not geometry.

import { afterEach, expect, vi } from 'vitest'
import { seedChannel, signIn } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { act } from '../../../../apps/web/node_modules/react/index.js'
import { installFakeApi, renderApp, settle } from '../../../../apps/web/src/fake-api.ts'
import type { ChannelSummaryAnswer } from '../../../../packages/api-types/src/channel-summary.ts'
import { test } from '../../../../packages/database/test/harness.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

test.for(['rollover', 'failure', 'success'])(
  'late markers on a cold last7 open: %s',
  async (scenario, { web, clock }) => {
    clock.set(new Date('2026-10-08T06:59:59Z'))
    const api = await startApi(web)
    const browser = await signIn(api, {
      sub: '9510883',
      email: 'edge@example.com',
      name: 'Sample Creator',
    })
    const channel = 'UC-example-marker'
    api.google.pickChannel(channel)
    api.google.setChannel(channel, {
      createdAt: '2019-03-01T06:00:00Z',
      totals: { engagedViews: 1200, views: 3400, estimatedMinutesWatched: 4500 },
      uploads: [
        {
          videoId: 'v-edge',
          title: 'First day',
          publishedAt: '2026-09-27T18:00:00Z',
        },
      ],
    })
    api.google.setLastProcessedDay('2026-10-03')
    const channelId = await seedChannel(api, browser, channel)
    if (scenario === 'failure') api.google.dropDataApi('/youtube/v3/videos')
    const network = globalThis.fetch
    installFakeApi({ chartChoice: ['engagedViews'] })
    const other = globalThis.fetch
    const requests: string[] = []
    const answers: ChannelSummaryAnswer[] = []
    const send = async (query: string) => {
      requests.push(query)
      const response = await browser.fetch(`/api/channels/${channelId}/summary${query}`)
      const body = (await response.clone().json()) as ChannelSummaryAnswer
      answers.push(body)
      if (requests.length === 1) {
        await api.gateway.refreshesSettled()
        if (scenario === 'rollover') clock.advance(2000)
      }
      return response
    }
    // Share the first response across the two development mounts. Deliver it only after
    // the background job settles, as on a slow connection or a delayed first render.
    let initial: Promise<Response> | undefined
    let followUp: Promise<Response> | undefined
    const first = Promise.withResolvers<void>()
    const second = Promise.withResolvers<void>()
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      if (typeof input !== 'string' || !input.startsWith('/')) return network(input, init)
      const url = new URL(input, 'http://localhost')
      if (!url.pathname.endsWith('/summary')) return other(input, init)
      if (url.searchParams.get('uploads') === 'when-cached') {
        initial ??= send(url.search)
        await first.promise
        return (await initial).clone()
      }
      followUp = send(url.search)
      await second.promise
      return followUp
    })
    const app = await renderApp('?window=last7')
    try {
      await initial
      expect(answers[0]?.daily[0]?.day).toBe('2026-09-27')
      expect(answers[0]?.uploadsPending).toBe(true)
      await act(async () => first.resolve())
      await settle()
      await followUp
      await act(async () => second.resolve())
      await vi.waitFor(
        async () => {
          await settle()
          expect(answers).toHaveLength(2)
          expect(app.container.querySelector('.metric-chart .chart')).toBeTruthy()
          expect(app.container.querySelector('.placeholder-upload-markers')).toBeNull()
        },
        { timeout: 3000 },
      )
      const playlists = api.google.dataApiRequests.filter((r) =>
        r.pathname.endsWith('/playlistItems'),
      )
      const markerCount = app.container.querySelectorAll(
        'fieldset.upload-markers .upload-marker',
      ).length
      expect(requests).toHaveLength(2)
      expect(
        app.container.querySelector('[data-card-type="engagedViews"] .card')?.textContent,
      ).toContain('1,200')
      expect(playlists).toHaveLength(1)
      expect(markerCount).toBe(scenario === 'failure' ? 0 : 1)
    } finally {
      app.unmount()
    }
  },
)
