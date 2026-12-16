// Limits: these tests check the fake Google server against the wire rules it takes from Google's
// documentation, so they cannot prove Google answers the same: its consent screen, the scope
// strings it grants, the row order and numbers of its reports, which reports it serves, or a
// change on Google's side. Nick signing in and reading his own channel on the deployed product
// covers those. Nor can they show the Reporting API's real rate limit, its window, or whether a
// real 429 carries a Retry-After, which `limitReportDownloads` and `limitReportLists` model from
// Google Cloud's quota documentation: Nick's staging check of #1043 covers those.
import { createHash } from 'node:crypto'
import { createRemoteJWKSet, decodeJwt, jwtVerify } from 'jose'
import { describe, expect, onTestFinished, test } from 'vitest'
import { type FakeGoogle, startFakeGoogle } from './index.ts'

const creator = { sub: '104729', email: 'creator@example.com', name: 'A Creator' }
const redirectUri = 'http://localhost/callback'
const youtube = 'https://www.googleapis.com/auth/youtube.readonly'
const analytics = 'https://www.googleapis.com/auth/yt-analytics.readonly'
const monetary = 'https://www.googleapis.com/auth/yt-analytics-monetary.readonly'

async function signedInGoogle(): Promise<FakeGoogle> {
  const google = await startFakeGoogle()
  onTestFinished(() => google.close())
  google.signInAs(creator)
  return google
}

async function grant(
  google: FakeGoogle,
  query: Record<string, string>,
  verifier?: string,
): Promise<{ access_token: string; scope: string; refresh_token?: string; id_token?: string }> {
  const authorization = new URL('/o/oauth2/v2/auth', google.origin)
  authorization.search = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    ...query,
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
      ...(verifier ? { code_verifier: verifier } : {}),
    }),
  })
  expect(exchange.status).toBe(200)
  return (await exchange.json()) as {
    access_token: string
    scope: string
    refresh_token?: string
    id_token?: string
  }
}

async function riscConfiguration(google: FakeGoogle) {
  const response = await fetch(google.riscConfigurationUrl)
  return (await response.json()) as { issuer: string; jwks_uri: string }
}

describe('fake Google OAuth, OIDC, and RISC wire conformance', () => {
  test('authorization code grant issues access, refresh, and verifiable ID tokens; revocation invalidates access', async () => {
    const google = await signedInGoogle()
    const verifier = 'a-plain-code-verifier-that-is-at-least-forty-three-characters'
    const token = await grant(
      google,
      { access_type: 'offline', code_challenge: verifier, code_challenge_method: 'plain' },
      verifier,
    )

    expect(token.refresh_token).toEqual(expect.any(String))
    const discovery = (await (await fetch(google.discoveryUrl)).json()) as { jwks_uri: string }
    const { payload } = await jwtVerify(
      token.id_token ?? '',
      createRemoteJWKSet(new URL(discovery.jwks_uri)),
      { issuer: google.origin, audience: google.clientId },
    )
    expect(payload.sub).toBe(creator.sub)
    const info = await fetch(new URL('/v1/userinfo', google.origin), {
      headers: { authorization: `Bearer ${token.access_token}` },
    })
    expect(await info.json()).toEqual({
      sub: creator.sub,
      email: creator.email,
      email_verified: true,
      name: creator.name,
    })

    const refreshed = await fetch(new URL('/token', google.origin), {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: token.refresh_token ?? '',
        client_id: google.clientId,
        client_secret: google.clientSecret,
      }),
    })
    expect(refreshed.status).toBe(200)

    const revoked = await fetch(new URL('/revoke', google.origin), {
      method: 'POST',
      body: new URLSearchParams({ token: token.access_token }),
    })
    expect(revoked.status).toBe(200)
    expect(
      (
        await fetch(new URL('/v1/userinfo', google.origin), {
          headers: { authorization: `Bearer ${token.access_token}` },
        })
      ).status,
    ).toBe(401)
  })

  test('incremental scopes and unchecked scopes mirror Google consent rules', async () => {
    const google = await signedInGoogle()
    google.grantedEarlier([youtube])
    google.uncheckScopes([monetary])

    const { scope } = await grant(google, {
      scope: `${analytics} ${monetary}`,
      include_granted_scopes: 'true',
    })

    expect(scope.split(' ').sort()).toEqual([analytics, youtube].sort())
  })

  test('RISC security events verify against published JWKS and reject forgeries', async () => {
    const google = await signedInGoogle()
    const { issuer, jwks_uri } = await riscConfiguration(google)
    const jwks = createRemoteJWKSet(new URL(jwks_uri))

    const valid = await google.securityEventToken({ type: 'tokens-revoked', sub: creator.sub })
    const { payload } = await jwtVerify(valid, jwks, { issuer, audience: google.clientId })
    expect(payload.events).toEqual({
      'https://schemas.openid.net/secevent/oauth/event-type/tokens-revoked': {
        subject: { subject_type: 'iss-sub', iss: issuer, sub: creator.sub },
      },
    })

    const { refresh_token = '' } = await grant(google, { access_type: 'offline' })
    const sha512 = (value: string | Buffer) => createHash('sha512').update(value).digest()
    const hashed = await google.securityEventToken({
      type: 'token-revoked',
      refreshToken: refresh_token,
      identifier: 'hash_base64_sha512_sha512',
    })
    expect(
      (decodeJwt(hashed).events as Record<string, { subject: unknown }>)[
        'https://schemas.openid.net/secevent/oauth/event-type/token-revoked'
      ]?.subject,
    ).toEqual({
      subject_type: 'oauth_token',
      token_type: 'refresh_token',
      token_identifier_alg: 'hash_base64_sha512_sha512',
      token: sha512(sha512(refresh_token)).toString('base64'),
    })

    for (const forgery of [
      { signing: 'foreign-key' as const },
      { signing: 'unknown-key-id' as const },
      { signing: 'unsigned' as const },
      { issuer: 'https://attacker.example/' },
      { audience: 'another-client.apps.googleusercontent.com' },
    ]) {
      const bad = await google.securityEventToken(
        { type: 'tokens-revoked', sub: creator.sub },
        forgery,
      )
      await expect(jwtVerify(bad, jwks, { issuer, audience: google.clientId })).rejects.toThrow()
    }
  })
})

describe('fake YouTube Data, Analytics, and Reporting wire conformance', () => {
  test('Data API channels.list, playlistItems.list, and videos.list match Google wire shapes and scope enforcement', async () => {
    const google = await signedInGoogle()
    google.pickChannel('UC-wire')
    google.setChannel('UC-wire', {
      createdAt: '2020-01-15T00:00:00Z',
      subscriberCount: 4200,
      uploads: [
        {
          videoId: 'vid00000001',
          title: 'First upload',
          publishedAt: '2026-10-01T12:00:00Z',
          duration: 'PT5M12S',
          privacyStatus: 'unlisted',
        },
      ],
    })

    const noYoutube = await grant(google, { scope: 'openid email' })
    expect(
      (
        await fetch(new URL('/youtube/v3/channels?part=id&mine=true', google.origin), {
          headers: { authorization: `Bearer ${noYoutube.access_token}` },
        })
      ).status,
    ).toBe(403)

    const { access_token } = await grant(google, { scope: youtube })
    const headers = { authorization: `Bearer ${access_token}` }

    const ch = (await (
      await fetch(
        new URL(
          '/youtube/v3/channels?part=id,snippet,contentDetails,statistics&mine=true',
          google.origin,
        ),
        { headers },
      )
    ).json()) as {
      items: Array<{
        id: string
        snippet: { publishedAt: string }
        contentDetails: { relatedPlaylists: { uploads: string } }
        statistics: { subscriberCount: string }
      }>
    }
    expect(ch.items[0]).toMatchObject({
      id: 'UC-wire',
      snippet: { publishedAt: '2020-01-15T00:00:00Z' },
      statistics: { subscriberCount: '4200' },
    })

    const uploadsPlaylist = ch.items[0]?.contentDetails.relatedPlaylists.uploads ?? ''
    const items = (await (
      await fetch(
        new URL(
          `/youtube/v3/playlistItems?part=snippet&playlistId=${uploadsPlaylist}&maxResults=50`,
          google.origin,
        ),
        { headers },
      )
    ).json()) as { items: Array<{ snippet: { resourceId: { videoId: string } } }> }
    expect(items.items.map((item) => item.snippet.resourceId.videoId)).toEqual(['vid00000001'])

    const videos = (await (
      await fetch(
        new URL('/youtube/v3/videos?part=id,status,contentDetails&id=vid00000001', google.origin),
        { headers },
      )
    ).json()) as {
      items: Array<{
        id: string
        status: { privacyStatus: string }
        contentDetails: { duration: string }
      }>
    }
    expect(videos.items).toEqual([
      {
        kind: 'youtube#video',
        id: 'vid00000001',
        status: { privacyStatus: 'unlisted' },
        contentDetails: { duration: 'PT5M12S' },
      },
    ])
  })

  test('Analytics API answers channel, video, and revenue reports and rejects unsupported queries with 400', async () => {
    const google = await signedInGoogle()
    google.pickChannel('UC-ana')
    google.setChannel('UC-ana', {
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [
        {
          videoId: 'vid00000001',
          title: 'Upload',
          publishedAt: '2026-10-01T12:00:00Z',
          metrics: {
            engagedViews: 100,
            views: 150,
            averageViewPercentage: 45,
            subscribersGained: 4,
            estimatedMinutesWatched: 80,
          },
        },
      ],
    })
    google.setRevenue('UC-ana', {
      estimatedRevenue: 12.5,
      estimatedAdRevenue: 10,
      estimatedRedPartnerRevenue: 2.5,
    })

    const { access_token } = await grant(google, { scope: `${analytics} ${monetary}` })
    const headers = { authorization: `Bearer ${access_token}` }

    const videoReport = await fetch(
      new URL(
        '/v2/reports?ids=channel%3D%3DMINE&startDate=2019-12-31&endDate=2026-10-10&dimensions=video&filters=video%3D%3Dvid00000001&metrics=engagedViews,views,averageViewPercentage,subscribersGained,estimatedMinutesWatched',
        google.origin,
      ),
      { headers },
    )
    expect(videoReport.status).toBe(200)
    expect(((await videoReport.json()) as { rows: unknown[] }).rows).toEqual([
      ['vid00000001', 100, 150, 45, 4, 80],
    ])

    const revenueReport = await fetch(
      new URL(
        '/v2/reports?ids=channel%3D%3DMINE&startDate=2026-10-01&endDate=2026-10-10&metrics=estimatedRevenue,estimatedAdRevenue,estimatedRedPartnerRevenue&currency=USD',
        google.origin,
      ),
      { headers },
    )
    expect(revenueReport.status).toBe(200)
    expect(((await revenueReport.json()) as { rows: unknown[] }).rows).toEqual([[12.5, 10, 2.5]])

    const badCurrency = await fetch(
      new URL(
        '/v2/reports?ids=channel%3D%3DMINE&startDate=2026-10-01&endDate=2026-10-10&metrics=estimatedRevenue&currency=usd',
        google.origin,
      ),
      { headers },
    )
    expect(badCurrency.status).toBe(400)

    const unsupportedQueries = [
      {
        dimensions: 'video',
        metrics: 'engagedViews,views,averageViewPercentage,subscribersGained',
      },
      { dimensions: 'video', filters: 'video==vid00000001', metrics: 'views,estimatedRevenue' },
      { dimensions: 'day', filters: 'video==vid00000001', metrics: 'averageViewPercentage' },
      {
        dimensions: 'elapsedVideoTimeRatio',
        filters: 'video==v1,v2',
        metrics: 'audienceWatchRatio,relativeRetentionPerformance',
      },
      { dimensions: 'insightTrafficSourceType', filters: 'video==vid00000001', metrics: 'views' },
      { dimensions: 'country', filters: 'video==vid00000001', metrics: 'views' },
      {
        dimensions: 'video',
        filters: `video==${Array.from({ length: 501 }, (_, i) => `v${i}`).join(',')}`,
        metrics: 'views',
      },
    ]
    const unsupported = await Promise.all(
      unsupportedQueries.map((query) => reportStatus(google, access_token, query)),
    )
    expect(unsupported).toEqual([400, 400, 400, 400, 400, 400, 400])
  })

  test('Reporting API lists jobs, filters reports by createdAfter/60-day TTL, serves CSV, and enforces download rate limits', async () => {
    const google = await signedInGoogle()
    google.pickChannel('UC-rep')
    google.setReportingJob('UC-rep', {
      id: 'reach-job',
      reportTypeId: 'channel_reach_combined_a1',
      name: 'Stillstats reach',
      createTime: '2026-10-01T00:00:00Z',
    })
    google.setNow(new Date('2026-11-17T12:00:00Z'))
    // Older than 60 days — dropped from listing.
    google.addReachReport('UC-rep', {
      day: '2026-09-16',
      createTime: '2026-09-17T11:00:00Z',
      rows: [{ videoId: 'v0', trafficSourceType: 5, impressions: 10, ctr: 0.05 }],
    })
    const first = google.addReachReport('UC-rep', {
      day: '2026-11-01',
      createTime: '2026-11-02T10:00:00Z',
      rows: [{ videoId: 'v1', trafficSourceType: 5, impressions: 100, ctr: 0.05 }],
    })
    const second = google.addReachReport('UC-rep', {
      day: '2026-11-02',
      createTime: '2026-11-03T10:00:00Z',
      rows: [],
    })

    const { access_token } = await grant(google, { scope: analytics })
    const headers = { authorization: `Bearer ${access_token}` }

    const listed = (await (
      await fetch(new URL('/v1/jobs/reach-job/reports', google.origin), { headers })
    ).json()) as {
      reports: Array<{ id: string; startTime: string; endTime: string; downloadUrl: string }>
    }
    expect(listed.reports.map((r) => r.id)).toEqual([first, second])
    expect(listed.reports[0]).toMatchObject({
      startTime: '2026-11-01T07:00:00.000Z',
      endTime: '2026-11-02T08:00:00.000Z',
    })

    const newer = (await (
      await fetch(
        new URL('/v1/jobs/reach-job/reports?createdAfter=2026-11-02T10:00:00Z', google.origin),
        { headers },
      )
    ).json()) as { reports: Array<{ id: string }> }
    expect(newer.reports.map((r) => r.id)).toEqual([second])

    google.limitReportDownloads(1, { retryAfter: '60' })
    const downloadUrl = listed.reports[0]?.downloadUrl ?? ''
    const ok = await fetch(downloadUrl, { headers })
    expect(ok.status).toBe(200)
    expect(await ok.text()).toContain('v1')

    const limited = await fetch(downloadUrl, { headers })
    expect(limited.status).toBe(429)
    expect(limited.headers.get('retry-after')).toBe('60')
  })

  const revenueSources = 'estimatedRevenue,estimatedAdRevenue,estimatedRedPartnerRevenue'
  const reportRange = { ids: 'channel==MINE', startDate: '2019-02-28', endDate: '2026-10-07' }

  async function reportStatus(
    google: FakeGoogle,
    token: string,
    query: Record<string, string>,
  ): Promise<number> {
    const url = new URL('/v2/reports', google.origin)
    url.search = new URLSearchParams({ ...reportRange, ...query }).toString()
    return (await fetch(url, { headers: { authorization: `Bearer ${token}` } })).status
  }

  test('the channel revenue reports require the monetary scope (403 without it)', async () => {
    const google = await signedInGoogle()
    google.pickChannel('UC-rev')
    google.setChannel('UC-rev', { createdAt: '2019-03-01T06:00:00Z', uploads: [] })
    google.setRevenue('UC-rev', { estimatedRevenue: 1 })
    const { access_token } = await grant(google, { scope: `${youtube} ${analytics}` })

    const statuses = await Promise.all(
      [
        { metrics: revenueSources },
        { dimensions: 'day', metrics: revenueSources },
        { dimensions: 'creatorContentType', metrics: 'estimatedRevenue' },
      ].map((query) => reportStatus(google, access_token, query)),
    )

    expect(statuses).toEqual([403, 403, 403])
  })

  test('the video revenue reports require the monetary scope and return 403 outside the YouTube Partner Program', async () => {
    const queries = [
      { dimensions: 'video', filters: 'video==v1,v2', metrics: revenueSources },
      { dimensions: 'video,day', filters: 'video==v1,v2', metrics: revenueSources },
      { dimensions: 'day', filters: 'video==v1', metrics: revenueSources },
      { filters: 'video==v1', metrics: revenueSources },
      {
        dimensions: 'day',
        filters: 'video==v1',
        metrics: 'engagedViews,views,estimatedMinutesWatched,estimatedRevenue',
      },
    ]

    const withoutScope = await signedInGoogle()
    withoutScope.pickChannel('UC-rev-vid')
    withoutScope.setChannel('UC-rev-vid', {
      createdAt: '2019-03-01T06:00:00Z',
      uploads: [{ videoId: 'v1', title: 'V1', publishedAt: '2026-10-01T00:00:00Z' }],
    })
    const noScopeToken = (await grant(withoutScope, { scope: `${youtube} ${analytics}` }))
      .access_token

    const outside = await signedInGoogle()
    outside.pickChannel('UC-rev-ypp')
    outside.setChannel('UC-rev-ypp', {
      createdAt: '2019-03-01T06:00:00Z',
      uploads: [{ videoId: 'v1', title: 'V1', publishedAt: '2026-10-01T00:00:00Z' }],
    })
    outside.setPartnerProgram('UC-rev-ypp', false)
    const yppToken = (await grant(outside, { scope: `${youtube} ${analytics} ${monetary}` }))
      .access_token

    const statuses = await Promise.all([
      Promise.all(queries.map((query) => reportStatus(withoutScope, noScopeToken, query))),
      Promise.all(queries.map((query) => reportStatus(outside, yppToken, query))),
    ])

    expect(statuses).toEqual([
      [403, 403, 403, 403, 403],
      [403, 403, 403, 403, 403],
    ])
  })

  test('Analytics API reports require an analytics scope (403 without it)', async () => {
    const google = await signedInGoogle()
    google.pickChannel('UC-no-ana')
    google.setChannel('UC-no-ana', { createdAt: '2019-03-01T06:00:00Z', uploads: [] })
    const { access_token } = await grant(google, { scope: youtube })

    expect(await reportStatus(google, access_token, { metrics: 'engagedViews,views' })).toBe(403)
  })
})
