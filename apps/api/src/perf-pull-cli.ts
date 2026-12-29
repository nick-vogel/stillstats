/**
 * The timing pull (stillstats#393), run by hand for the speed baseline (`docs/performance/baseline.md`).
 * It reads one window of production timing from OpenPanel, GlitchTip and the API's admin route, and
 * writes each source to its own file in a new folder, with a manifest of what each source held. It
 * stores no credential and no host: it reads them from the environment and sends each only to its
 * own source.
 *
 * To run it:
 *
 * 1. Sign in at https://stillstats.com as an admin (an id in the API's admin allowlist), and copy the
 *    request's whole `Cookie` header from the browser's network panel.
 * 2. In the shell, set `STILLSTATS_SESSION_COOKIE` to that header. No env file holds a cookie.
 * 3. From the repository root, run `pnpm perf:pull --from 2026-12-11 --to 2026-12-28`. The root
 *    script runs the pull through the env wrapper (`scripts/with-env.mjs`), which sets
 *    `OPENPANEL_API_URL`, `OPENPANEL_READ_CLIENT_ID`, `OPENPANEL_READ_CLIENT_SECRET`,
 *    `OPENPANEL_PROJECT_ID`, `GLITCHTIP_API_URL` and `GLITCHTIP_API_TOKEN` from
 *    `creator-analytics/local.env` in the secrets repo.
 * 4. It writes to `~/.cache/stillstats/perf/<from>--<to>/` unless `--out` names another folder, and
 *    refuses a folder that already holds a pull. A day bound is midnight UTC, and `--to` is left
 *    out of the window. The admin route keeps 30 days, so a window that starts earlier holds no
 *    request timings before then.
 * 5. It exits 1 when OpenPanel's export still lacks rows after every paging, naming how many, so a
 *    short window is never read as whole.
 *
 * A `storedHistory` entry in a request's `reads` can run beside the gateway's reads, so leave it out
 * of any sum of their Google or database time. Its own time is `elapsedMs`.
 */
import { outRefusalOf, perfPull, perfPullSettingsOf, writePerfPull } from './perf-pull.ts'

const parsed = perfPullSettingsOf(process.argv.slice(2), process.env, new Date())
if (!parsed.ok) {
  console.error(parsed.usage)
  process.exit(1)
}
const { settings } = parsed
const refusal = outRefusalOf(settings.out)
if (refusal) {
  console.error(refusal)
  process.exit(1)
}
try {
  const { pull, missing } = await perfPull(settings, { log: (line) => console.log(line) })
  await writePerfPull(settings.out, pull)
  console.log(`Wrote the pull to ${settings.out}`)
  if (missing > 0) {
    console.error(
      `OpenPanel's export still lacks ${missing} rows after every paging: the window is short.`,
    )
    process.exit(1)
  }
} catch (error) {
  console.error((error as Error).message)
  process.exit(1)
}
