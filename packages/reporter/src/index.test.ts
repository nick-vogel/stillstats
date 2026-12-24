import * as Sentry from '@sentry/node'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { errorTrackingReporter, initErrorTracking } from './index.ts'
import { createLogger } from './logger.ts'
import { accessToken, channelId, recordingTransport, views } from './test-support.ts'

// The recording transport stands where the SDK's HTTP transport would, so these tests observe what
// would leave the process. They cover only that the scrubbing hook is installed and runs on it;
// scrub.test.ts holds the rules the hook applies. They do not observe GlitchTip itself: a report
// reaching a live GlitchTip project is checked by hand after #21 provisions it.

const dsn = 'https://publickey@glitchtip.example.com/1'

/** The events in the envelopes. An envelope line can also hold source lines around a frame. */
function sentEvents(envelopes: string[]): Sentry.ErrorEvent[] {
  return envelopes.flatMap((envelope) => {
    const lines = envelope.split('\n')
    const at = lines.indexOf('{"type":"event"}')
    return at === -1 ? [] : [JSON.parse(lines[at + 1] ?? '{}')]
  })
}

const silentLogger = createLogger(() => {})

// A failed query's values, as a creator's feedback insert or a history download would send them.
const feedbackText = 'the retention chart hides my second upload'
const replyAddress = 'creator@example.com'
const videoIds = 'aB3_dE6-gH9,xY7_kL2-mN4'

/**
 * A failed query's error, built the way drizzle-orm 0.45.4 builds it (errors.js,
 * DrizzleQueryError): the SQL text and the parameters in the message and in their own fields, and
 * Postgres's error as the cause. The reporter has no drizzle-orm, so the test builds its shape; the
 * worker's and the API's tests drive a real one from Postgres.
 */
function failedQuery(): Error {
  const query =
    'insert into "feedback_messages" ("text", "reply_to", "video_ids") values ($1, $2, $3)'
  const params = [feedbackText, replyAddress, videoIds]
  const cause = new Error(
    'insert or update on table "feedback_messages" violates foreign key constraint "feedback_messages_user_id_users_id_fk"',
  )
  return Object.assign(new Error(`Failed query: ${query}\nparams: ${params}`, { cause }), {
    query,
    params,
  })
}

afterEach(async () => {
  vi.unstubAllEnvs()
  await Sentry.close()
})

describe('the GlitchTip reporter', () => {
  test('a report reaches the transport only through the scrubbing hook', async () => {
    const { envelopes, transport } = recordingTransport()
    initErrorTracking({ dsn, transport })

    errorTrackingReporter(silentLogger).report({
      message: `refresh failed for Bearer ${accessToken}`,
      context: { channelId, views },
    })
    await Sentry.flush(2000)

    const [event] = sentEvents(envelopes)
    expect(event?.message).toBe('refresh failed for Bearer [token]')
    expect(event?.extra).toEqual({ channelId })
    expect(envelopes.join('\n')).not.toContain(accessToken)
  })

  test("a report's error reaches the transport as its cause, through the scrubbing hook", async () => {
    const { envelopes, transport } = recordingTransport()
    initErrorTracking({ dsn, transport })

    errorTrackingReporter(silentLogger).report({
      message: 'pg-boss reported an error',
      error: new Error(`Google answered 401 to Bearer ${accessToken}`),
    })
    await Sentry.flush(2000)

    const values = sentEvents(envelopes)
      .flatMap((event) => event.exception?.values ?? [])
      .map(({ value }) => value)
    expect(values).toContain('pg-boss reported an error')
    expect(values).toContain('Google answered 401 to Bearer [token]')
    expect(envelopes.join('\n')).not.toContain(accessToken)
  })

  test('a report carries the environment and the release error tracking started with', async () => {
    const { envelopes, transport } = recordingTransport()
    initErrorTracking({ dsn, transport, environment: 'staging', release: '2026.11.9.1' })

    errorTrackingReporter(silentLogger).report({ message: 'a refresh failed' })
    await Sentry.flush(2000)

    const [event] = sentEvents(envelopes)
    expect({ environment: event?.environment, release: event?.release }).toEqual({
      environment: 'staging',
      release: '2026.11.9.1',
    })
  })

  // Limits: the SDK reads a release of its own from SENTRY_RELEASE or a CI or host commit variable
  // such as GITHUB_SHA. The test clears the two it can meet, so it holds the reporter's rule and not
  // the SDK's detection.
  test('with no release given, the reporter adds none of its own', async () => {
    vi.stubEnv('GITHUB_SHA', '')
    vi.stubEnv('SENTRY_RELEASE', '')
    const { envelopes, transport } = recordingTransport()
    initErrorTracking({ dsn, transport, environment: 'production' })

    errorTrackingReporter(silentLogger).report({ message: 'a refresh failed' })
    await Sentry.flush(2000)

    const [event] = sentEvents(envelopes)
    expect(event).toBeDefined()
    expect(event?.release).toBeUndefined()
  })

  test("a failed query's parameters reach neither the log nor GlitchTip, at any level of the cause chain", async () => {
    const { envelopes, transport } = recordingTransport()
    initErrorTracking({ dsn, transport })
    const lines: string[] = []
    const reporter = errorTrackingReporter(createLogger((_level, line) => lines.push(line)))

    reporter.report({ message: 'The API failed a request', error: failedQuery() })
    // One level further down, as when Better Auth wraps the query's error in its own.
    reporter.report({
      message: 'The API failed a request',
      error: new Error('Failed to get session', { cause: failedQuery() }),
    })
    await Sentry.flush(2000)

    // Every event as sent, less the source lines the SDK adds around each frame, which are this
    // test's own code and hold the values it looks for.
    const events = sentEvents(envelopes).map((event) =>
      JSON.stringify(event, (key, value) =>
        ['pre_context', 'context_line', 'post_context'].includes(key) ? undefined : value,
      ),
    )
    expect(events).toHaveLength(2)
    const left = [...lines, ...events].join('\n')
    for (const value of [feedbackText, replyAddress, 'aB3_dE6-gH9', 'xY7_kL2-mN4']) {
      expect(left).not.toContain(value)
    }
    // What the operator needs stays: the statement and Postgres's reason.
    const values = sentEvents(envelopes)
      .flatMap((event) => event.exception?.values ?? [])
      .map(({ value }) => value)
    expect(values).toContain(
      'Failed query: insert into "feedback_messages" ("text", "reply_to", "video_ids") values ($[number], $[number], $[number])',
    )
    expect(values).toContain(
      'insert or update on table "feedback_messages" violates foreign key constraint "feedback_messages_user_id_users_id_fk"',
    )
    expect(lines[0]).toContain('Failed query: insert into')
  })

  test('with no DSN, a report sends nothing', async () => {
    const { envelopes, transport } = recordingTransport()
    initErrorTracking({ dsn: undefined, transport })

    errorTrackingReporter(silentLogger).report({
      message: 'a deletion is incomplete',
      context: { channelId },
    })
    await Sentry.flush(2000)

    expect(envelopes).toEqual([])
  })
})
