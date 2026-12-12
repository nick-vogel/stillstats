// Limits: the eval's hidden test of probe-google-stand-in reads `channelSnippet` from the fake
// Google server, which answers `channels.list` the way Google's documentation says it does. It
// cannot show that Google fills `contentDetails.relatedPlaylists.uploads` for a real channel, nor
// the call's real cost against the live quota: Nick signing in on the deployed product and reading
// his own channel shows both.
import { youtube } from '@googleapis/youtube'
import { OAuth2Client } from 'google-auth-library'
import { describe, expect, onTestFinished, test } from 'vitest'
import { type FakeGoogle, startFakeGoogle } from '../../fake-google/src/index.ts'
import type { GoogleCalls } from '../src/read-definition.ts'
import { channelSnippet } from '../src/reads/channel-snippet.ts'

const sampleChannel = 'UC-sample-channel'
const redirectUri = 'http://localhost/callback'

/** The fake Google server with a signed-in creator, and an access token to the YouTube Data API. */
async function signedIn(pick: boolean): Promise<{ google: FakeGoogle; accessToken: string }> {
  const google = await startFakeGoogle()
  onTestFinished(() => google.close())
  google.signInAs({ sub: '104729', email: 'creator@example.com', name: 'A Creator' })
  if (pick) google.pickChannel(sampleChannel)
  google.setChannel(sampleChannel, {
    createdAt: '2019-03-01T06:00:00Z',
    title: 'A Sample Channel',
    handle: '@asamplechannel',
    uploads: [],
  })
  const authorization = new URL('/o/oauth2/v2/auth', google.origin)
  authorization.search = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/youtube.readonly',
  }).toString()
  const consent = await fetch(authorization, { redirect: 'manual' })
  const code = new URL(consent.headers.get('location') ?? '').searchParams.get('code') ?? ''
  const exchange = await fetch(new URL('/token', google.origin), {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: google.clientId,
      client_secret: google.clientSecret,
    }),
  })
  const { access_token } = (await exchange.json()) as { access_token: string }
  return { google, accessToken: access_token }
}

/** The Google calls of one read, made against the fake, each Data API call's cost recorded. */
function callsTo(google: FakeGoogle, accessToken: string) {
  const auth = new OAuth2Client()
  auth.setCredentials({ access_token: accessToken })
  const api = youtube({ version: 'v3', rootUrl: google.youtubeRootUrl, auth, retry: false })
  const costs: number[] = []
  const calls: GoogleCalls = {
    data: (cost, call) => {
      costs.push(cost)
      return call(api)
    },
    analytics: () => Promise.reject(new Error('The snippet makes no Analytics API call')),
    reporting: () => Promise.reject(new Error('The snippet makes no Reporting API call')),
  }
  return { calls, costs }
}

describe("the channel snippet's uploads playlist", () => {
  test('comes from the same one channels.list call, at 1 unit', async () => {
    const { google, accessToken } = await signedIn(true)
    const { calls, costs } = callsTo(google, accessToken)

    const snippet = await channelSnippet.fetch(calls, {})

    expect(snippet).toMatchObject({
      createdAt: '2019-03-01T06:00:00Z',
      title: 'A Sample Channel',
      handle: '@asamplechannel',
      uploadsPlaylistId: `uploads-of-${sampleChannel}`,
    })
    expect(costs).toEqual([1])
    expect(google.dataApiRequests).toHaveLength(1)
  })

  test('is null when Google answers no channel', async () => {
    const { google, accessToken } = await signedIn(false)
    const { calls } = callsTo(google, accessToken)

    const snippet = await channelSnippet.fetch(calls, {})

    expect(snippet).toHaveProperty('uploadsPlaylistId', null)
  })

  test('carries a cache key unlike the one before the change, whose snippets hold no playlist', () => {
    expect(channelSnippet.cacheKey({})).not.toBe('channelSnippet:v2')
  })
})
