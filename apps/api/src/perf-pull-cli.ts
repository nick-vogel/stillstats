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
 */
import {
  holdsAPull,
  perfPullSettingsOf,
  pulledEvents,
  pullOpenPanelEvents,
  pullRequestTimings,
  pullTransactionGroups,
  writePerfPull,
} from './perf-pull.ts'

const parsed = perfPullSettingsOf(process.argv.slice(2), process.env, new Date())
if (!parsed.ok) {
  console.error(parsed.usage)
  process.exit(1)
}
const { settings } = parsed
if (holdsAPull(settings.out)) {
  console.error(
    `${settings.out} already holds a pull; name a new --out, so no pull is written over.`,
  )
  process.exit(1)
}
const window = { from: settings.from, to: settings.to }
const inWindow = (createdAt: string) => {
  const time = new Date(createdAt).getTime()
  return time >= settings.from.getTime() && time < settings.to.getTime()
}
try {
  const glitchTip = await pullTransactionGroups(settings.glitchTip)
  console.log(`GlitchTip: ${glitchTip.length} transaction groups, for all the time it keeps`)
  const requestTimings = await pullRequestTimings(settings, window)
  console.log(`Admin route: ${requestTimings.length} request timings`)
  const openPanel: Record<string, unknown[]> = {}
  const openPanelCounts: Record<string, unknown> = {}
  let missing = 0
  for (const event of pulledEvents) {
    const pulled = await pullOpenPanelEvents(settings.openPanel, event)
    openPanel[event] = pulled.events.filter(({ createdAt }) => inWindow(createdAt))
    openPanelCounts[event] = {
      exportCount: pulled.totalCount,
      pulled: pulled.events.length,
      inWindow: openPanel[event].length,
      paging: pulled.paging,
      missing: pulled.missing,
    }
    missing += pulled.missing
    console.log(
      `OpenPanel ${event}: ${pulled.events.length} of ${pulled.totalCount} pulled (${pulled.paging}), ${openPanel[event].length} in the window`,
    )
  }
  const manifest = {
    from: settings.from.toISOString(),
    to: settings.to.toISOString(),
    pulledAt: new Date().toISOString(),
    target: settings.target,
    openPanel: openPanelCounts,
    glitchTip: { groups: glitchTip.length, covers: 'all the time GlitchTip keeps, not the window' },
    requestTimings: { rows: requestTimings.length },
  }
  await writePerfPull(settings.out, { manifest, openPanel, glitchTip, requestTimings })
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
