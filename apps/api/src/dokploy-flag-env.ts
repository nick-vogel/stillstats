/**
 * The flag step of a deploy: it writes one environment's `FLAG_` vars to the API application in
 * Dokploy, before the deploy webhook restarts it, and keeps every other var of the application.
 *
 * It calls Dokploy's API (https://docs.dokploy.com/docs/api, read 2026-12-03): `GET
 * /api/application.one` reads the application, and `POST /api/application.saveEnvironment` writes
 * its env, with the key in the `x-api-key` header. A write takes the env, the build args, the build
 * secrets and `createEnvFile` together, so the step sends back the three it does not change as it
 * read them. A write restarts nothing: the deploy webhook after it does.
 *
 * The application's answer holds every secret it has, in plain text. Nothing here prints or keeps
 * it: an error names the procedure and the status only, and the step returns the names of the
 * `FLAG_` vars it changed.
 */

import { withFlagEnv } from './flag-values.ts'

export interface DokployApplication {
  /** Dokploy's origin, such as `https://dokploy.example.com`. */
  url: string
  apiKey: string
  applicationId: string
}

interface EnvFields {
  env: string | null
  buildArgs: string | null
  buildSecrets: string | null
  createEnvFile: boolean
}

async function call(procedure: string, url: URL, init: RequestInit): Promise<Response> {
  let response: Response
  try {
    // A redirect is a sign-in page in front of Dokploy, never the API: it fails, unfollowed.
    response = await fetch(url, { ...init, redirect: 'manual' })
  } catch {
    throw new Error(`Dokploy's ${procedure} could not be reached`)
  }
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error(`Dokploy's ${procedure} answered HTTP ${response.status}`)
  }
  return response
}

const nullableString = (value: unknown): value is string | null =>
  value === null || typeof value === 'string'

function envFieldsOf(answer: unknown): EnvFields {
  const record = (typeof answer === 'object' && answer !== null ? answer : {}) as Record<
    string,
    unknown
  >
  const { env, buildArgs, buildSecrets, createEnvFile } = record
  if (
    !nullableString(env) ||
    !nullableString(buildArgs) ||
    !nullableString(buildSecrets) ||
    typeof createEnvFile !== 'boolean'
  )
    throw new Error(
      "Dokploy's application.one answered without env, buildArgs, buildSecrets and createEnvFile, so the step cannot write the env back whole",
    )
  return { env, buildArgs, buildSecrets, createEnvFile }
}

/**
 * Makes the application's `FLAG_` vars equal to `flagEnv`, and returns the names it added, changed
 * or removed. With nothing to change, it writes nothing.
 */
export async function applyFlagEnv(
  application: DokployApplication,
  flagEnv: Readonly<Record<string, string>>,
): Promise<string[]> {
  const api = `${application.url.replace(/\/+$/, '')}/api`
  const headers = { 'x-api-key': application.apiKey, accept: 'application/json' }

  const readUrl = new URL(`${api}/application.one`)
  readUrl.searchParams.set('applicationId', application.applicationId)
  const read = await call('application.one', readUrl, { headers })
  let answer: unknown
  try {
    answer = await read.json()
  } catch {
    throw new Error("Dokploy's application.one answered a body that is not JSON")
  }
  const fields = envFieldsOf(answer)

  const { text, changed } = withFlagEnv(fields.env ?? '', flagEnv)
  if (changed.length === 0) return changed

  const write = await call(
    'application.saveEnvironment',
    new URL(`${api}/application.saveEnvironment`),
    {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ applicationId: application.applicationId, ...fields, env: text }),
    },
  )
  await write.body?.cancel()
  return changed
}
