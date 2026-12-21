/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The self-hosted OpenPanel API, provisioned in #21. Unset, the web app sends no event. */
  readonly VITE_OPENPANEL_API_URL?: string
  /** The GlitchTip project's DSN for the web app, read at build time (#18). Unset, the web app reports no error. */
  readonly VITE_GLITCHTIP_DSN?: string
  /**
   * The IFrame Player API script's URL. Only the browser walk's build sets it, to its fake player
   * served from 'self'; unset, it is YouTube's https://www.youtube.com/iframe_api.
   */
  readonly VITE_YOUTUBE_IFRAME_API_URL?: string
}

/**
 * Every highlight in the build, newest release first, from apps/web/highlights-plugin.ts. Only the
 * lazy WhatsNew.tsx imports it, so its titles and descriptions stay out of the initial JavaScript.
 */
declare module 'virtual:highlights' {
  const highlights: readonly import('./whats-new.ts').BuiltHighlight[]
  export default highlights
}

/**
 * The newest highlight's release and day, or null with none, from apps/web/highlights-plugin.ts:
 * what App.tsx reads for the banner and the saved marker.
 */
declare module 'virtual:newest-highlight' {
  const newest: import('./whats-new.ts').NewestHighlight | null
  export default newest
}

/** The site's header and footer, from apps/web/site-shell-plugin.ts (stillstats#240). */
declare module 'virtual:site-shell' {
  const shell: import('@creator-analytics/site/shell').SiteShell
  export default shell
}
