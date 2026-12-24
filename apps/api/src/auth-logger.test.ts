// Limits: the fake Google server stands in for Google's discovery document only; no sign-in runs
// here, so nothing of Google's own answers is observed. Nick signing in on the deployed product
// covers sign-in itself.

import { test } from '@creator-analytics/database/testing'
import { startFakeGoogle } from '@creator-analytics/fake-google'
import { createLogger } from '@creator-analytics/reporter'
import { sql } from 'drizzle-orm'
import { afterEach, describe, expect, onTestFinished, vi } from 'vitest'
import { createTestAuth } from '../test/start-api.ts'

afterEach(() => {
  vi.restoreAllMocks()
})

describe("Better Auth's log", () => {
  // Better Auth logs a failed sign-in or session query with the raw error (link-account.mjs and
  // api/routes/session.mjs in better-auth 1.7.29), and drizzle-orm's error holds the query's
  // parameters: a creator's email and name at sign-in, the session token at a session read.
  test("a failed query's parameters reach neither the console nor the API's log", async ({
    web,
  }) => {
    const google = await startFakeGoogle()
    onTestFinished(() => google.close())
    const lines: string[] = []
    const auth = await createTestAuth(
      web,
      google,
      undefined,
      createLogger((_level, line) => lines.push(line)),
    )
    const printed: unknown[][] = []
    for (const level of ['error', 'warn', 'log', 'info'] as const) {
      vi.spyOn(console, level).mockImplementation((...args) => {
        printed.push(args)
      })
    }
    const email = 'signer-logged@example.com'
    const sessionToken = 'Q2xv7dWw3k9TzS1bYp0mRf8aHn4uLc6E'
    // A real query Postgres refuses after it was sent with the creator's values.
    const failure = await web
      .asAnonymous((scope) =>
        scope.sql.execute(sql`select ${email}::text, ${sessionToken}::text, 1 / 0`),
      )
      .catch((error: unknown) => error)
    expect(String(failure)).toContain(sessionToken)

    const { logger } = await auth.$context
    // The two calls Better Auth makes on a failed session read (api/routes/session.mjs).
    logger.error('INTERNAL_SERVER_ERROR', failure)
    logger.error(failure as never)

    const written = [...lines, ...printed.map((args) => args.map(String).join(' '))].join('\n')
    expect(written).not.toContain(email)
    expect(written).not.toContain(sessionToken)
    // Both calls are still logged, each with the statement that failed.
    expect(lines).toHaveLength(2)
    for (const line of lines) expect(line).toContain('Failed query: select')
  })
})
