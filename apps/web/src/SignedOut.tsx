import shell from 'virtual:site-shell'
import { startSiteNav } from '@creator-analytics/site/site-nav'
import { useEffect } from 'react'
import { track } from './analytics.ts'
import { signedOutConsent } from './consent.ts'

/**
 * The signed-out screen under its heading: the message after "Delete me", which signs the user out,
 * then the sign-in button, the Terms line and what Stillstats reads.
 */
export function SignedOut({ notice, onSignIn }: { notice: string | null; onSignIn: () => void }) {
  return (
    <>
      {notice && (
        <p role="status" className="status-notice">
          {notice}
        </p>
      )}
      <button className="button" type="button" onClick={onSignIn}>
        Sign in with Google
      </button>
      <p className="notice">
        By signing in, you agree to the <a href="/terms">Terms</a> and the{' '}
        <a href="/privacy">Privacy Policy</a>.
      </p>
      <section className="consent" aria-labelledby="signed-out-consent-heading">
        <h2 id="signed-out-consent-heading">{signedOutConsent.heading}</h2>
        {signedOutConsent.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        <p>{signedOutConsent.closing}</p>
      </section>
    </>
  )
}

/**
 * The site's header, as every site page carries it, from the site's own partial (stillstats#240).
 * A bare sign-in page with no way home reads as phishing to Safe Browsing, which flagged
 * stillstats.com as deceptive while the signed-out screen had none. Its navigation runs the site's
 * own script, and a click on one of its links sends `site_nav_clicked`, as it does on the site.
 */
export function SiteHeader() {
  useEffect(() => startSiteNav(document, (link) => track({ name: 'site_nav_clicked', link })), [])
  return (
    <div
      className="site-shell"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: the build's own markup, the site's header partial expanded at build time from the repository (apps/web/site-shell-plugin.ts), never anything a visitor sent.
      dangerouslySetInnerHTML={{ __html: shell.header }}
    />
  )
}

/** The site's footer, as every site page carries it, from the site's own partial (stillstats#240). */
export function SiteFooter() {
  return (
    <div
      className="site-shell"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: the build's own markup, the site's footer partial expanded at build time from the repository (apps/web/site-shell-plugin.ts), never anything a visitor sent.
      dangerouslySetInnerHTML={{ __html: shell.footer }}
    />
  )
}
